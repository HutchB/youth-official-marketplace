import { describe, expect, it } from "vitest";
import { buildInbox, groupOfAction, inboxCount, sortInbox, toInboxItem } from "../domain/inbox";
import { fetchInboxSources, fetchTodos } from "../domain/inbox-queries";
import { GlabClient } from "../domain/glab-client";
import { pipelineTone, isPipelineActive } from "../domain/gitlab-types";
import type { GitlabTodo } from "../domain/gitlab-types";
import { createFakeGlab } from "./fake-glab";

function todo(overrides: Partial<GitlabTodo> = {}): GitlabTodo {
    return {
        id: 1,
        action_name: "review_requested",
        state: "pending",
        target_type: "MergeRequest",
        project: { path_with_namespace: "group/proj", name: "proj" },
        author: { username: "ana", name: "Ana" },
        target: { iid: 7, title: "Add offline mode", state: "opened", web_url: "https://gitlab.com/group/proj/-/merge_requests/7" },
        target_url: "https://gitlab.com/group/proj/-/merge_requests/7",
        updated_at: "2026-12-01T10:00:00Z",
        ...overrides,
    };
}

describe("action grouping", () => {
    it("maps GitLab's action names onto what the user has to do", () => {
        expect(groupOfAction("review_requested")).toBe("review");
        expect(groupOfAction("approval_required")).toBe("review");
        expect(groupOfAction("assigned")).toBe("assigned");
        expect(groupOfAction("mentioned")).toBe("mentions");
        expect(groupOfAction("build_failed")).toBe("failed");
        // 未知动作不丢，落到 other 而不是被静默过滤。
        expect(groupOfAction("something_new")).toBe("other");
    });
});

describe("toInboxItem", () => {
    it("keeps the instance with the item, because the same path exists on every instance", () => {
        const item = toInboxItem(todo(), "gitlab.example.com")!;
        expect(item.host).toBe("gitlab.example.com");
        expect(item.project).toBe("group/proj");
        expect(item.kind).toBe("mr");
        expect(item.iid).toBe(7);
        expect(item.key).toBe("gitlab.example.com:group/proj:mr:7");
    });

    it("builds the URL from host and path when the API omits target_url", () => {
        const item = toInboxItem(todo({ target_type: "Issue", target_url: undefined, target: { iid: 9, title: "Bug" } }), "gitlab.com")!;
        expect(item.kind).toBe("issue");
        expect(item.url).toBe("https://gitlab.com/group/proj/-/issues/9");
    });

    it("drops a to-do with no project to point at", () => {
        expect(toInboxItem(todo({ project: undefined }), "gitlab.com")).toBeNull();
    });

    it("names an untitled item by its number instead of showing an empty row", () => {
        const item = toInboxItem(todo({ target: { iid: 12 } }), "gitlab.com")!;
        expect(item.title).toBe("#12");
    });
});

describe("buildInbox", () => {
    it("merges the several to-dos one merge request produces into a single row", () => {
        const items = buildInbox(
            [
                todo({ id: 1, action_name: "mentioned", updated_at: "2026-12-01T10:00:00Z" }),
                todo({ id: 2, action_name: "review_requested", updated_at: "2026-12-02T10:00:00Z" }),
                todo({ id: 3, action_name: "assigned", updated_at: "2026-11-30T10:00:00Z" }),
            ],
            "gitlab.com",
        );
        expect(items).toHaveLength(1);
        expect(items[0]!.reminders).toBe(3);
        // 分组取最该做的那件：评审请求压过指派与提及。
        expect(items[0]!.group).toBe("review");
        expect(items[0]!.since).toBe("2026-12-02T10:00:00Z");
        expect(inboxCount(items)).toBe(3);
    });

    it("orders by what unblocks other people first, then by time", () => {
        const items = buildInbox(
            [
                todo({ id: 1, action_name: "mentioned", target: { iid: 1, title: "A" } }),
                todo({ id: 2, action_name: "assigned", target: { iid: 2, title: "B" }, updated_at: "2026-12-05T00:00:00Z" }),
                todo({ id: 3, action_name: "review_requested", target: { iid: 3, title: "C" }, updated_at: "2026-12-03T00:00:00Z" }),
            ],
            "gitlab.com",
        );
        expect(items.map((item) => item.title)).toEqual(["C", "B", "A"]);
    });

    it("sorts the same group newest first", () => {
        const items = sortInbox(
            buildInbox(
                [
                    todo({ id: 1, target: { iid: 1, title: "older" }, updated_at: "2026-12-01T00:00:00Z" }),
                    todo({ id: 2, target: { iid: 2, title: "newer" }, updated_at: "2026-12-04T00:00:00Z" }),
                ],
                "gitlab.com",
            ),
        );
        expect(items.map((item) => item.title)).toEqual(["newer", "older"]);
    });

    it("keeps two instances' identical paths apart", () => {
        const items = buildInbox([todo({ id: 1 }), todo({ id: 2 })], "gitlab.com").concat(buildInbox([todo({ id: 1 })], "gitlab.example.com"));
        expect(items).toHaveLength(2);
        expect(new Set(items.map((item) => item.key)).size).toBe(2);
    });
});

describe("fetching todos", () => {
    const twoProjects = (fake: ReturnType<typeof createFakeGlab>) => {
        fake.projects["gitlab.com:group/proj"] = { todos: [todo({ id: 1 })], mergeRequests: [] };
        fake.projects["gitlab.com:group/other"] = {
            todos: [todo({ id: 2, project: { path_with_namespace: "group/other" }, target: { iid: 3, title: "Other" } })],
            mergeRequests: [],
        };
    };

    it("asks for pending to-dos and keeps the instance", async () => {
        const fake = createFakeGlab();
        twoProjects(fake);
        const client = new GlabClient(fake.run);
        const todos = await fetchTodos(client, "gitlab.com");
        expect(todos).toHaveLength(2);
        const call = fake.calls.at(-1)!;
        expect(call.args[1]).toBe("todos");
        expect(call.args.join(" ")).toContain("-f state=pending");
    });

    it("fans out over instances and reports a failing one instead of hiding it", async () => {
        const fake = createFakeGlab();
        twoProjects(fake);
        fake.failByHost = { "gitlab.example.com": "401 Unauthorized" };
        const client = new GlabClient(fake.run);
        const { sources, failures } = await fetchInboxSources(client, ["gitlab.com", "gitlab.example.com"]);
        expect(sources.map((source) => source.host)).toEqual(["gitlab.com"]);
        expect(failures.map((failure) => failure.host)).toEqual(["gitlab.example.com"]);
        // 失败的那个实例不该把整个收件箱打空：另一个实例的结果照回。
        expect(sources[0]!.todos).toHaveLength(2);
    });
});

describe("pipeline status", () => {
    it("does not paint a manual-only pipeline green", () => {
        expect(pipelineTone("success")).toBe("ok");
        expect(pipelineTone("failed")).toBe("failed");
        expect(pipelineTone("running")).toBe("running");
        expect(pipelineTone("manual")).toBe("neutral");
        expect(pipelineTone("skipped")).toBe("neutral");
        expect(pipelineTone(null)).toBe("neutral");
    });

    it("only polls a pipeline that can still change", () => {
        expect(isPipelineActive("running")).toBe(true);
        expect(isPipelineActive("pending")).toBe(true);
        expect(isPipelineActive("success")).toBe(false);
        expect(isPipelineActive(undefined)).toBe(false);
    });
});
