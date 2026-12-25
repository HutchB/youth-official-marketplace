import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { GlabClient } from "../domain/glab-client";
import { itemFromMr, type WorkItem } from "../domain/work-item";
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
}));

const { DetailPane } = await import("../features/workbench/components/detail-pane");

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const row = {
    iid: 7,
    title: "Speed up startup",
    description: "Defer the index build.",
    state: "opened",
    source_branch: "perf",
    target_branch: "main",
    updated_at: "2026-11-30T00:00:00Z",
    web_url: "https://gitlab.com/group/proj/-/merge_requests/7",
    labels: ["bug"],
    author: { username: "lin" },
};

const diff = ["@@ -1,2 +1,3 @@", " const a = 1;", "-const b = 2;", "+const b = 42;", "+export const c = 3;"].join("\n");

function setup() {
    const fake = createFakeGlab();
    fake.projects["gitlab.com:group/proj"] = {
        todos: [],
        mergeRequests: [row],
        diffs: [{ old_path: "src/app.ts", new_path: "src/app.ts", new_file: false, deleted_file: false, renamed_file: false, diff }],
        labels: [
            { name: "bug", color: "dd0000" },
            { name: "needs-review", color: "00aa00" },
        ],
    };
    const client = new GlabClient(fake.run);
    const deps: WorkbenchDeps = {
        store: new WorkbenchStore(client, { readFile: async () => null, writeFile: async () => ({}) }),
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
        version: "0.17.0",
    };
    const item: WorkItem = itemFromMr("gitlab.com", "group/proj", row);
    render(<DetailPane deps={deps} item={item} onClose={vi.fn()} />);
    return { deps, fake };
}

/** 写操作最终落到 `glab api -X PUT -f <key>=<value>`，直接看调用参数比看 UI 更硬。 */
function sentFields(fake: ReturnType<typeof createFakeGlab>): string[][] {
    return fake.calls.filter((call) => call.file === "glab" && call.args[0] === "api").map((call) => call.args);
}

describe("item detail pane", () => {
    it("opens the merge request in GitLab instead of copying its link", async () => {
        const { deps } = setup();
        const open = await screen.findByRole("button", { name: en["common.openInGitlab"]! });
        await userEvent.click(open);
        expect(deps.openExternal).toHaveBeenCalledWith("https://gitlab.com/group/proj/-/merge_requests/7");
    });

    it("offers the project's labels as chips and adds the picked one", async () => {
        const { fake } = setup();
        await userEvent.click(await screen.findByRole("button", { name: en["write.menu"]! }));
        await userEvent.click(screen.getByRole("menuitem", { name: en["dialog.addLabels"]! }));

        const chip = await screen.findByRole("button", { name: /needs-review/ });
        await userEvent.click(chip);
        expect(chip.getAttribute("aria-pressed")).toBe("true");

        await userEvent.click(screen.getByRole("button", { name: en["dialog.send"]! }));
        const fields = sentFields(fake).flat();
        expect(fields).toContain("add_labels=needs-review");
        // 已有标签保持不动：只发新增那一条。
        expect(fields).not.toContain("add_labels=bug,needs-review");
    });

    it("removes a label when it is un-picked, because add_labels alone never deletes", async () => {
        const { fake } = setup();
        await userEvent.click(await screen.findByRole("button", { name: en["write.menu"]! }));
        await userEvent.click(screen.getByRole("menuitem", { name: en["dialog.addLabels"]! }));

        const chip = await screen.findByRole("button", { name: /^bug$/ });
        expect(chip.getAttribute("aria-pressed")).toBe("true");
        await userEvent.click(chip);

        await userEvent.click(screen.getByRole("button", { name: en["dialog.send"]! }));
        const fields = sentFields(fake).flat();
        expect(fields).toContain("remove_labels=bug");
        expect(fields.some((field) => field.startsWith("add_labels="))).toBe(false);
    });

    it("expands a changed file into a highlighted diff only when clicked", async () => {
        setup();
        const header = await screen.findByRole("button", { name: /src\/app\.ts/ });
        expect(header.getAttribute("aria-expanded")).toBe("false");

        await userEvent.click(header);
        expect(header.getAttribute("aria-expanded")).toBe("true");

        const expanded = header.closest("[data-diff-file]")!;
        expect(expanded.textContent).toContain("42");
        // 新增/删除行必须有可区分的样式与标记；只看行号与内联高亮不能说明改前改后。
        const added = expanded.querySelector('[data-kind="add"]');
        const removed = expanded.querySelector('[data-kind="remove"]');
        expect(added?.textContent).toContain("+");
        expect(removed?.textContent).toContain("-");
        expect(added?.className).toContain("emerald");
        expect(removed?.className).toContain("red");
        // 高亮是行内样式（插件 CSS 是全局的，不能靠 hljs-* 类），所以加进来的行一定带 style。
        expect(expanded.querySelector("[style*='color']")).not.toBeNull();
    });

    it("keeps merge and pipeline actions out of an issue menu", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [] };
        const client = new GlabClient(fake.run);
        const deps = makeDeps(client);
        const issue: WorkItem = {
            key: "gitlab.com:group/proj:issue:3",
            kind: "issue",
            number: 3,
            title: "Typo in the README",
            state: "open",
            repo: "group/proj",
            host: "gitlab.com",
            comments: 0,
            labels: [],
            url: "https://gitlab.com/group/proj/-/issues/3",
        };
        render(<DetailPane deps={deps} item={issue} onClose={vi.fn()} />);
        await userEvent.click(await screen.findByRole("button", { name: en["write.menu"]! }));
        // 合并与流水线重试只对合并请求有意义；Issue 上点了会 404。
        expect(screen.queryByRole("menuitem", { name: en["mr.action.merge"]! })).toBeNull();
        expect(screen.queryByRole("menuitem", { name: en["pipeline.retry"]! })).toBeNull();
        expect(screen.queryByRole("menuitem", { name: en["mr.action.approve"]! })).toBeNull();
    });

    it("drops the previous merge request's pipeline when switching items", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [
                { ...row, iid: 7, title: "With pipeline", head_pipeline: { id: 11, status: "failed" } },
                { ...row, iid: 8, title: "No pipeline", head_pipeline: null },
            ],
            jobs: { 11: [{ id: 1, name: "e2e", status: "failed" }] },
            pipelineDetail: { 11: { id: 11, status: "failed" } },
        };
        const client = new GlabClient(fake.run);
        const deps = makeDeps(client);
        const first = itemFromMr("gitlab.com", "group/proj", { ...row, iid: 7, head_pipeline: { id: 11, status: "failed" } });
        const second = itemFromMr("gitlab.com", "group/proj", { ...row, iid: 8, title: "No pipeline", head_pipeline: null });
        const view = render(<DetailPane deps={deps} item={first} onClose={vi.fn()} />);
        expect(await screen.findByText("e2e")).toBeTruthy();

        view.rerender(<DetailPane deps={deps} item={second} onClose={vi.fn()} />);
        // 第二条没有 head_pipeline：上一条的 job 不能留在屏幕上。
        expect(screen.queryByText("e2e")).toBeNull();
        expect(screen.getByText("No pipeline")).toBeTruthy();
    });
});

function makeDeps(client: GlabClient): WorkbenchDeps {
    return {
        store: new WorkbenchStore(client, { readFile: async () => null, writeFile: async () => ({}) }),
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
        version: "0.16.1",
    };
}
