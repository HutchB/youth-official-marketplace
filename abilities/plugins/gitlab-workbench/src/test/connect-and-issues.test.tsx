import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { buildInbox } from "../domain/inbox";
import { INSTALL_COMMANDS, installAndLoginPrompt, loginPrompt, platformOf } from "../domain/connect-guide";
import { GlabClient } from "../domain/glab-client";
import { listIssues } from "../domain/issues";
import { markTodosDone } from "../domain/todos-write";
import { WorkbenchStore } from "../domain/workbench-store";
import { ConnectPanel } from "../features/workbench/components/connect-panel";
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

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const deps = {
    insertPrompt: vi.fn(),
    notify: vi.fn(),
    openExternal: vi.fn(),
    openWorkbench: vi.fn(),
    openProject: vi.fn(),
    store: { requestSettings: vi.fn() },
    version: "0.1.2",
    client: {
        describeExecutable: async () => null,
        diagnose: async () => ({ ok: false, detail: "ENOENT: glab" }),
        probeCommands: async () => [{ name: "glab", state: "missing" as const }],
    },
} as unknown as WorkbenchDeps;

const todo = (id: number, iid: number, title: string) => ({
    id,
    action_name: "review_requested",
    state: "pending",
    target_type: "MergeRequest",
    project: { path_with_namespace: "group/proj" },
    target: { iid, title },
    target_url: `https://gitlab.com/group/proj/-/merge_requests/${iid}`,
    updated_at: "2026-12-01T10:00:00Z",
});

describe("connect guide", () => {
    it("detects the platform from the user agent", () => {
        expect(platformOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("win32");
        expect(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")).toBe("darwin");
        expect(platformOf("Mozilla/5.0 (X11; Linux x86_64)")).toBe("linux");
    });

    it("writes a prompt the AI can actually execute, with the host and a fallback to a token", () => {
        const prompt = installAndLoginPrompt({ host: "gitlab.example.com" }, "darwin");
        expect(prompt).toContain("brew install glab");
        expect(prompt).toContain("glab auth login --hostname gitlab.example.com");
        expect(prompt).toContain("--token");
        expect(prompt).toContain("glab auth status");
        // 不写入 token，也不改全局 git 配置
        expect(prompt).toContain("不要把 token 写进任何文件");
    });

    it("keeps the default host when none is configured", () => {
        expect(installAndLoginPrompt({}, "linux")).toContain("gitlab.com");
        expect(loginPrompt({})).toContain("glab auth login --hostname gitlab.com");
    });

    it("lists a real install command for each platform", () => {
        for (const key of ["darwin", "win32", "linux"] as const) {
            expect(INSTALL_COMMANDS[key].length).toBeGreaterThan(5);
        }
    });
});

describe("connect panel", () => {
    const props = { deps, onLogin: vi.fn(), onRetry: vi.fn() };

    it("hands the install to the conversation instead of telling the user to do it", async () => {
        render(<ConnectPanel need="not-installed" host="gitlab.example.com" {...props} />);
        await userEvent.click(screen.getByRole("button", { name: en["connect.askAiInstall"] }));
        expect(deps.insertPrompt).toHaveBeenCalledOnce();
        const prompt = (deps.insertPrompt as unknown as { mock: { calls: string[][] } }).mock.calls[0]![0]!;
        expect(prompt).toContain("glab auth login --hostname gitlab.example.com");
    });

    it("offers sign-in and retry when the CLI is installed but signed out", async () => {
        render(<ConnectPanel need="not-authenticated" host="gitlab.example.com" {...props} />);
        // 登录走插件内弹窗，不再让人自己去终端跑 glab auth login。
        await userEvent.click(await screen.findByRole("button", { name: en["login.open"] }));
        expect(props.onLogin).toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: en["connect.retry"] }));
        expect(props.onRetry).toHaveBeenCalled();
    });

    it("shows the real error for an unreachable instance", async () => {
        render(<ConnectPanel need="error" message="Could not resolve host" {...props} />);
        expect(await screen.findByText(/Could not resolve host/)).toBeTruthy();
    });
});

describe("marking a to-do handled", () => {
    const memory = (files: Record<string, string>) => ({
        readFile: async (path: string) => files[path] ?? null,
        writeFile: async (path: string, data: string) => {
            files[path] = data;
        },
    });

    it("posts mark_as_done once per reminder and drops the row", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [todo(11, 3, "Add offline mode"), todo(12, 3, "Add offline mode")], mergeRequests: [] };
        const client = new GlabClient(fake.run);
        const store = new WorkbenchStore(client, memory({}));
        await store.saveSettings({ ...store.getSettings(), instances: ["gitlab.com"] });

        const item = store.getState().snapshot!.items[0]!;
        expect(item.reminders).toBe(2);
        const result = await store.markHandled(item);

        expect(result).toEqual({ done: 2, failed: 0 });
        const calls = fake.calls.filter((call) => call.args.join(" ").includes("mark_as_done"));
        expect(calls).toHaveLength(2);
        expect(calls[0]!.args).toContain("--method");
        expect(store.getState().snapshot!.items).toHaveLength(0);
    });

    it("reports how many failed instead of pretending they all went through", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [todo(21, 4, "A"), todo(22, 4, "A")], mergeRequests: [] };
        const client = new GlabClient(fake.run);
        const store = new WorkbenchStore(client, memory({}));
        await store.saveSettings({ ...store.getSettings(), instances: ["gitlab.com"] });
        const item = store.getState().snapshot!.items[0]!;

        // 第二条之前让实例开始报错
        let seen = 0;
        const flaky = new GlabClient(async (file, args, options) => {
            if (args.join(" ").includes("mark_as_done")) {
                seen += 1;
                if (seen > 1) return { stdout: "", stderr: "500 Internal Server Error", exitCode: 1 };
            }
            return fake.run(file, args, options);
        });
        const result = await markTodosDone(flaky, "gitlab.com", item.todoIds);
        expect(result).toEqual({ done: 1, failed: 1 });
    });
});

describe("issues", () => {
    it("filters by scope and keeps the labels GitLab returned", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            issues: [
                { iid: 1, title: "Mine", state: "opened", assignees: [{ username: "octo" }], labels: ["bug"] },
                { iid: 2, title: "Theirs", state: "opened", assignees: [{ username: "ana" }], labels: [] },
            ],
        };
        const client = new GlabClient(fake.run);
        const mine = await listIssues(client, "gitlab.com", "group/proj", { scope: "assigned_to_me" });
        expect(mine.items.map((issue) => issue.iid)).toEqual([1]);
        expect(mine.items[0]!.labels).toEqual(["bug"]);
    });
});

describe("panel trust", () => {
    it("shows 'glab is ready' when its own probe succeeds, even if the store still says not installed", async () => {
        // 这正是用户截图里的矛盾：底部有版本号，标题却说没装。
        const deps = {
            client: {
                describeExecutable: async () => ({ file: "C:/x/glab.exe", version: "1.135.0 (97b6c4d)" }),
                probeCommands: async () => [{ name: "glab", state: "ok" }],
                diagnose: async () => ({ ok: true, detail: "glab 1.135.0" }),
            },
            store: { requestSettings: vi.fn() },
            insertPrompt: vi.fn(),
            notify: vi.fn(),
            version: "0.2.1",
        } as unknown as WorkbenchDeps;
        const onRetry = vi.fn();
        render(<ConnectPanel need="not-installed" host="gitlab.example.com" deps={deps} onLogin={vi.fn()} onRetry={onRetry} />);
        expect(await screen.findByText(en["connect.ready.title"])).toBeTruthy();
        // 自证成功会请宿主重查一次，状态才会收敛。
        expect(onRetry).toHaveBeenCalled();
        // 不再出现过长的安装说明
        expect(screen.queryByText(en["connect.not-installed.body"])).toBeNull();
    });
});
