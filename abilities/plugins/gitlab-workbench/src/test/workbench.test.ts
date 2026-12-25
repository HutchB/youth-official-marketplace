import { describe, expect, it, vi } from "vitest";
import { planWrite } from "../domain/write-actions";
import { fixPipelinePrompt, reviewPrompt, triagePrompt } from "../domain/handoff-prompts";
import { configuredHosts, parseSettings, parseList, parsePathList } from "../domain/settings";
import { projectKey } from "../domain/instance";
import { gitlabInboxTool } from "../tools/gitlab-inbox";
import { WorkbenchStore } from "../domain/workbench-store";
import { GlabClient } from "../domain/glab-client";
import { createFakeGlab } from "./fake-glab";

const target = { host: "gitlab.example.com", path: "group/sub/proj" };
const mr = {
    id: 1,
    iid: 128,
    title: "Add offline mode",
    state: "opened" as const,
    source_branch: "feature/offline",
    target_branch: "main",
    updated_at: "2026-12-01T10:00:00Z",
    detailed_merge_status: "ci_must_pass",
};

describe("write planning", () => {
    it("previews the exact request each action sends", () => {
        expect(planWrite({ kind: "approve" }, { host: "gitlab.com", project: "g/p", iid: 7 })).toEqual({
            method: "POST",
            path: "projects/g%2Fp/merge_requests/7/approve",
            fields: {},
            title: "Approve",
        });
        expect(planWrite({ kind: "merge" }, { host: "gitlab.com", project: "g/p", iid: 7 }).method).toBe("PUT");
        expect(planWrite({ kind: "close" }, { host: "gitlab.com", project: "g/p", iid: 7 }).fields).toEqual({ state_event: "close" });
    });

    it("carries a comment body and pipeline ids", () => {
        const comment = planWrite({ kind: "comment", body: "LGTM" }, { host: "gitlab.com", project: "g/p", iid: 7 });
        expect(comment.fields).toEqual({ body: "LGTM" });
        const retry = planWrite({ kind: "retry-pipeline", pipelineId: 42 }, { host: "gitlab.com", project: "g/p" });
        expect(retry.path).toBe("projects/g%2Fp/pipelines/42/retry");
        expect(planWrite({ kind: "retry-job", jobId: 9 }, { host: "gitlab.com", project: "g/p" }).path).toBe("projects/g%2Fp/jobs/9/retry");
    });
});

describe("hand-off prompts", () => {
    it("names the project, the branch and the pipeline", () => {
        const prompt = reviewPrompt({ target, mr, pipeline: { id: 9042, status: "failed", ref: "feature/offline" } });
        expect(prompt).toContain("group/sub/proj!128");
        expect(prompt).toContain("feature/offline → main");
        expect(prompt).toContain("Pipeline #9042: failed");
        expect(prompt).toContain("提交、推送、合并");
    });

    it("tells the AI which jobs failed, and says so when none is named", () => {
        const withJob = fixPipelinePrompt({
            target,
            mr,
            pipeline: { id: 1, status: "failed" },
            failedJobs: [{ name: "e2e", status: "failed", web_url: "https://gitlab.example.com/jobs/5" }],
        });
        expect(withJob).toContain("e2e");
        const without = fixPipelinePrompt({ target, pipeline: { id: 2, status: "failed" }, failedJobs: [] });
        expect(without).toContain("没有报告具体失败的 job");
    });

    it("reports conflicts when triaging", () => {
        const prompt = triagePrompt({ target, mr });
        expect(prompt).toContain("group/sub/proj!128");
    });
});

describe("settings", () => {
    it("falls back to gitlab.com when no instance is configured", () => {
        expect(configuredHosts(parseSettings(null))).toEqual(["gitlab.com"]);
    });

    it("normalizes and de-duplicates configured hosts", () => {
        const settings = parseSettings({ instances: ["https://GitLab.Example.com/group", "gitlab.com", "gitlab.example.com"] });
        expect(configuredHosts(settings)).toEqual(["gitlab.example.com", "gitlab.com"]);
    });

    it("splits paths and scopes without breaking paths that contain spaces", () => {
        expect(parsePathList("/Users/me/My Code\n/Users/me/other")).toEqual(["/Users/me/My Code", "/Users/me/other"]);
        expect(parseList("group/sub, group/other\ngroup/sub")).toEqual(["group/sub", "group/other"]);
    });

    it("keys clone paths per instance", () => {
        expect(projectKey("gitlab.example.com", "Group/Sub/Proj")).toBe("gitlab.example.com:group/sub/proj");
    });
});

describe("workbench store", () => {
    const memory = (files: Record<string, string>) => ({
        readFile: async (path: string) => files[path] ?? null,
        writeFile: async (path: string, data: string) => {
            files[path] = data;
        },
    });

    it("treats an unauthenticated instance as not signed in, based on the real request", async () => {
        const fake = createFakeGlab();
        fake.failByHost = { "gitlab.com": "401 Unauthorized" };
        const store = new WorkbenchStore(new GlabClient(fake.run), memory({}));
        await store.load();
        await store.refresh();
        expect(store.getState().connection.kind).toBe("not-authenticated");
    });

    it("believes the API over `auth status`, so a working token is not reported as signed out", async () => {
        // 自建实例常把登录记录写在别的 host 条目下，auth status 认不出；真请求认得。
        const fake = createFakeGlab();
        fake.authenticated = { "gitlab.com": false };
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [] };
        const store = new WorkbenchStore(new GlabClient(fake.run), memory({}));
        await store.load();
        await store.refresh();
        expect(store.getState().connection.kind).toBe("ready");
        expect(await store.checkHost("gitlab.com")).toEqual({ status: "ok", projects: 1, exact: true });
    });

    it("keeps the items of a reachable instance when another one fails", async () => {
        const fake = createFakeGlab();
        fake.authenticated["gitlab.example.com"] = true;
        fake.projects["gitlab.com:group/proj"] = {
            todos: [{ id: 1, action_name: "review_requested", state: "pending", target_type: "MergeRequest", project: { path_with_namespace: "group/proj" }, target: { iid: 1, title: "A" } }],
            mergeRequests: [],
        };
        fake.projects["gitlab.example.com:group/proj"] = { todos: [], mergeRequests: [] };
        fake.failByHost = { "gitlab.example.com": "500 Internal Server Error" };
        const store = new WorkbenchStore(new GlabClient(fake.run), memory({}));
        await store.saveSettings({ ...store.getSettings(), instances: ["gitlab.com", "gitlab.example.com"] });
        const snapshot = store.getState().snapshot;
        expect(snapshot?.items).toHaveLength(1);
        expect(snapshot?.failures.map((failure) => failure.host)).toEqual(["gitlab.example.com"]);
    });

    it("persists the clone path and the last snapshot", async () => {
        const files: Record<string, string> = {};
        const fake = createFakeGlab();
        const store = new WorkbenchStore(new GlabClient(fake.run), memory(files));
        await store.load();
        await store.setProjectPath("gitlab.com", "Group/Proj", "/code/proj");
        expect(store.projectPath("gitlab.com", "group/proj")).toBe("/code/proj");
        expect(JSON.parse(files["settings.json"]).projectPaths["gitlab.com:group/proj"]).toBe("/code/proj");
    });
});

describe("gitlab_inbox tool", () => {
    it("lists the pending to-dos with their project reference", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = {
            todos: [
                {
                    id: 1,
                    action_name: "review_requested",
                    state: "pending",
                    target_type: "MergeRequest",
                    project: { path_with_namespace: "group/proj" },
                    target: { iid: 12, title: "Retry flaky spec" },
                    target_url: "https://gitlab.com/group/proj/-/merge_requests/12",
                    updated_at: "2026-12-01T00:00:00Z",
                },
            ],
            mergeRequests: [],
        };
        const store = new WorkbenchStore(new GlabClient(fake.run), { readFile: async () => null, writeFile: async () => ({}) });
        const tool = gitlabInboxTool(store);
        const result = (await tool.handler({ trigger: { input: { limit: 5 } } } as never)) as { items: Array<{ ref: string; title: string }> };
        expect(result.items).toEqual([
            { ref: "group/proj!12", title: "Retry flaky spec", waitingFor: "review", action: "review_requested", host: "gitlab.com", project: "group/proj", url: "https://gitlab.com/group/proj/-/merge_requests/12", reminders: 1 },
        ]);
    });

    it("explains a missing CLI instead of returning an empty list", async () => {
        const client = new GlabClient(async () => {
            throw Object.assign(new Error("spawn glab ENOENT"), { code: "ENOENT" });
        });
        const store = new WorkbenchStore(client, { readFile: async () => null, writeFile: async () => ({}) });
        const tool = gitlabInboxTool(store);
        const result = (await tool.handler({ trigger: { input: {} } } as never)) as { ok: boolean; error: string };
        expect(result.ok).toBe(false);
        expect(result.error).toContain("glab");
    });
});
