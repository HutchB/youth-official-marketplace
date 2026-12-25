import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { buildInbox } from "../domain/inbox";
import { GlabClient } from "../domain/glab-client";
import { WorkbenchStore } from "../domain/workbench-store";
import { ProjectProbeCache } from "../features/current-project/services/project-probe-cache";
import type { WorkbenchDeps } from "../shared/state/workbench-deps";
import { createFakeGlab } from "./fake-glab";

vi.mock("@vetta-org/plugin-sdk", () => ({
    useTranslation: () => ({
        locale: "en",
        t: (key: string, params?: Record<string, string | number>) => {
            const text = (en as Record<string, string>)[key];
            if (text === undefined) throw new Error(`Missing locale key: ${key}`);
            return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ""));
        },
    }),
    useActivityTab: () => ({ cwd: "/code/proj", active: true }),
}));

const { ProjectPanel } = await import("../features/current-project/components/project-panel");

afterEach(cleanup);

const todo = (id: number, iid: number, title: string, action = "review_requested") => ({
    id,
    action_name: action,
    state: "pending",
    target_type: "MergeRequest",
    project: { path_with_namespace: "group/proj" },
    author: { username: "lin" },
    target: { iid, title },
    target_url: `https://gitlab.com/group/proj/-/merge_requests/${iid}`,
    updated_at: "2026-12-01T10:00:00Z",
});

describe("project activity tab", () => {
    function setup() {
        const fake = createFakeGlab();
        fake.remotes["/code/proj"] = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [
                { iid: 7, title: "Speed up startup", state: "opened", source_branch: "perf", target_branch: "main", updated_at: "2026-11-30T00:00:00Z", head_pipeline: { id: 1, status: "success" } },
                { iid: 8, title: "Crash on resume", state: "opened", source_branch: "fix", target_branch: "main", updated_at: "2026-11-29T00:00:00Z", head_pipeline: { id: 2, status: "failed" } },
            ],
            project: { id: 1, name: "proj", path_with_namespace: "group/proj", web_url: "https://gitlab.com/group/proj", star_count: 12, forks_count: 3, open_issues_count: 5 },
        };
        const client = new GlabClient(fake.run);
        const store = new WorkbenchStore(client, { readFile: async () => null, writeFile: async () => ({}) });
        const deps: WorkbenchDeps = {
            store,
            client,
            probes: new ProjectProbeCache(client, () => ["gitlab.com"]),
            notify: vi.fn(),
            openExternal: vi.fn(),
            setHeader: vi.fn(),
            openWorkbench: vi.fn(),
            openActivityTab: vi.fn(),
            insertPrompt: vi.fn(),
            openProject: vi.fn(),
            login: vi.fn(),
            version: "0.1.2",
        };
        const view = render(<ProjectPanel deps={deps} />);
        return { deps, fake, container: view.container };
    }

    it("lists the project's open merge requests", async () => {
        setup();
        // 行渲染与 GitHub 插件同形：标题一行，CI 只留一个状态点，不写「Failed/Passed」。
        // 全量并行跑时首次渲染会慢于默认 1s：放宽等待，避免抖动。
        expect(await screen.findByText("Speed up startup", {}, { timeout: 5000 })).toBeTruthy();
        expect(screen.getByText("Crash on resume")).toBeTruthy();
    });

    it("opens the workbench on the project when asked", async () => {
        const { deps } = setup();
        const button = await screen.findByRole("button", { name: en["project.openInWorkbench"] });
        await userEvent.click(button);
        expect(deps.openWorkbench).toHaveBeenCalled();
        expect(deps.store.getState().focusProject).toBe("gitlab.com:group/proj");
    });

    it("stops the branch card skeleton instead of pulsing forever when git status is unavailable", async () => {
        const { container } = setup();
        expect(await screen.findByText("Speed up startup", {}, { timeout: 5000 })).toBeTruthy();
        await waitFor(() => expect(container.querySelector(".animate-pulse.rounded-2xl")).toBeNull());
        expect(container.querySelector(".animate-pulse")).toBeNull();
    });

    it("says the folder could not be read instead of claiming it is not a project", async () => {
        const client = new GlabClient(async (file, args, options) => {
            if (file === "git") {
                if (args[0] === "--version") return { stdout: "git version 2.47.0", stderr: "", exitCode: 0 };
                throw Object.assign(new Error("spawn git ENOENT"), { code: "ENOENT" });
            }
            const fake = createFakeGlab();
            return fake.run(file, args, options);
        });
        const deps: WorkbenchDeps = {
            store: new WorkbenchStore(client, { readFile: async () => null, writeFile: async () => ({}) }),
            client,
            probes: new ProjectProbeCache(client, () => []),
            notify: vi.fn(),
            openExternal: vi.fn(),
            setHeader: vi.fn(),
            openWorkbench: vi.fn(),
            openActivityTab: vi.fn(),
            insertPrompt: vi.fn(),
            openProject: vi.fn(),
            login: vi.fn(),
            version: "0.1.2",
        };
        render(<ProjectPanel deps={deps} />);
        const status = await screen.findByRole("status");
        expect(within(status).getByText(en["repo.noGit.title"])).toBeTruthy();
        expect(screen.queryByText(en["repo.notRepo.title"])).toBeNull();
    });
});
