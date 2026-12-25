import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { GhClient } from "../domain/gh-client";
import { WorkbenchStore } from "../domain/workbench-store";
import { CurrentRepoPanel } from "../features/current-repo/components/current-repo-panel";
import { RepoProbeCache } from "../features/current-repo/services/repo-probe-cache";
import { RepoDataCache } from "../features/repo-browser/services/repo-data-cache";
import { createHandoffService } from "../features/handoff/services/handoff-service";
import { ItemPreviewHost } from "../features/item-preview/components/item-preview-host";
import { MarkdownBody } from "../shared/components/markdown-body";
import type { WorkbenchDeps } from "../shared/state/workbench-deps";
import { createFakeGithub, FakeStorage, issueNode, prNode } from "./fake-github";

beforeAll(() => {
    Element.prototype.scrollIntoView ??= () => {};
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
});

vi.mock("@vetta-org/plugin-sdk", () => ({
    useTranslation: () => ({
        locale: "en",
        t: (key: string, params?: Record<string, string | number>) => {
            const text = (en as Record<string, string>)[key];
            if (text === undefined) throw new Error(`Missing locale key: ${key}`);
            return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ""));
        },
    }),
    useActivityTab: () => ({ cwd: "/code/app", active: true }),
}));

afterEach(cleanup);

function setup(gitStatus?: string) {
    const fake = createFakeGithub();
    if (gitStatus) fake.gitStatus = gitStatus;
    fake.clones["/code/app"] = "acme/app";
    fake.repoItems = [prNode({ number: 41, title: "Speed up startup" }), issueNode({ number: 42, title: "Crash on resume" })];
    fake.detailBody = "## Summary\n\n- [x] Cache the index\n\n<script>alert(1)</script>\n\nSee [the docs](https://example.com/docs).";
    const gh = new GhClient(fake.run);
    const store = new WorkbenchStore(gh, new FakeStorage());
    const deps: WorkbenchDeps = {
        store,
        probes: new RepoProbeCache(gh),
        repoCache: new RepoDataCache(),
        handoff: createHandoffService(store, { createSession: vi.fn(), sendPrompt: vi.fn(async () => ({ status: "sent" })) }, () => "en"),
        notify: vi.fn(),
        openExternal: vi.fn(),
        setHeader: vi.fn(),
        openWorkbench: vi.fn(),
        insertPrompt: vi.fn(),
    };
    render(
        <>
            <CurrentRepoPanel deps={deps} />
            <ItemPreviewHost deps={deps} />
        </>,
    );
    return { deps, store, user: userEvent.setup() };
}

describe("side panel", () => {
    it("shows the repository's numbers, each linking to GitHub", async () => {
        const { deps, user } = setup();
        const stats = await screen.findByRole("region", { name: en["stats.label"] });
        expect(within(stats).getByTitle("Stars: 1,234").textContent).toContain("1.2K");
        expect(within(stats).getByTitle("Forks: 56")).toBeTruthy();
        expect(within(stats).getByText("v1.2.0")).toBeTruthy();
        expect(within(stats).getByText("MIT")).toBeTruthy();
        await user.click(within(stats).getByTitle("Forks: 56"));
        expect(deps.openExternal).toHaveBeenCalledWith("https://github.com/acme/app/forks");
    });

    it("opens a PR in a dialog with rendered Markdown, then jumps to the workbench", async () => {
        const { deps, store, user } = setup();
        await user.click(await screen.findByRole("button", { name: /Speed up startup/ }));

        const dialog = await screen.findByRole("dialog");
        // The dialog portals to <body>, outside the plugin's CSS scope. Its box is sized inline
        // (scoped rules never match the scoping root itself, and host size classes win)...
        expect(dialog.style.maxWidth).toContain("64rem");
        expect(dialog.style.height).toContain("82vh");
        // ...and the plugin scope starts one level inside, so our classes apply to the content.
        expect(dialog.querySelector(':scope > [data-vetta-plugin-root="gh-workbench"]')).toBeTruthy();
        expect(within(dialog).getByText("Speed up startup")).toBeTruthy();
        // Markdown: heading and task list render, the script tag does not.
        expect(await within(dialog).findByRole("heading", { name: "Summary" })).toBeTruthy();
        expect(within(dialog).getByRole("checkbox")).toBeTruthy();
        expect(dialog.querySelector("script")).toBeNull();
        await user.click(within(dialog).getByRole("link", { name: "the docs" }));
        expect(deps.openExternal).toHaveBeenCalledWith("https://example.com/docs");

        await user.click(within(dialog).getByRole("button", { name: en["preview.openWorkbench"] }));
        expect(deps.openWorkbench).toHaveBeenCalled();
        expect(store.getState().focusItem?.number).toBe(41);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("puts an AI suggestion into this conversation's input instead of sending it", async () => {
        const { deps, user } = setup();
        await user.click(await screen.findByRole("button", { name: /Crash on resume/ }));
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByText(en["handoff.issue.lead"])).toBeTruthy();
        expect(within(dialog).getByRole("button", { name: en["handoff.issue.resolve"] })).toBeTruthy();
        await user.click(within(dialog).getByRole("button", { name: en["handoff.issue.triage"] }));
        expect(deps.insertPrompt).toHaveBeenCalledWith(expect.stringContaining("Please triage Issue acme/app#42"));
        expect(deps.insertPrompt).toHaveBeenCalledWith(expect.not.stringContaining("gh repo clone"));
    });
});

describe("when the folder cannot be read as a clone", () => {
    /** Renders the panel with a probe cache that answers however the test wants. */
    function renderWith(probes: RepoProbeCache, fake = createFakeGithub()) {
        const gh = new GhClient(fake.run);
        const store = new WorkbenchStore(gh, new FakeStorage());
        const deps: WorkbenchDeps = {
            store,
            probes,
            repoCache: new RepoDataCache(),
            handoff: createHandoffService(store, { createSession: vi.fn(), sendPrompt: vi.fn(async () => ({ status: "sent" as const })) }, () => "en"),
            notify: vi.fn(),
            openExternal: vi.fn(),
            setHeader: vi.fn(),
            openWorkbench: vi.fn(),
            insertPrompt: vi.fn(),
        };
        render(<CurrentRepoPanel deps={deps} />);
        return { deps, fake, user: userEvent.setup() };
    }

    it("blames git, not the folder, and offers a retry", async () => {
        // macOS：宿主拒绝启动 /usr/bin/git（命令行工具没装），git remote 永远拿不到结果。
        const gh = new GhClient(async () => {
            throw Object.assign(new Error("Command failed to start: git (ENOENT)"), { code: "ENOENT" });
        });
        const { user } = renderWith(new RepoProbeCache(gh));

        expect(await screen.findByText(en["repo.noGit.title"])).toBeTruthy();
        expect(screen.queryByText(en["repo.notRepo.title"])).toBeNull();
        await user.click(screen.getByRole("button", { name: en["repo.noGit.retry"] }));
        // 重试只是重新探测，不会把面板打回骨架或抛错。
        expect(await screen.findByText(en["repo.noGit.title"])).toBeTruthy();
    });

    it("still says the folder is not a clone when git works", async () => {
        const fake = createFakeGithub();
        fake.directories.add("/code/app");
        renderWith(new RepoProbeCache(new GhClient(fake.run)), fake);
        expect(await screen.findByText(en["repo.notRepo.title"])).toBeTruthy();
        expect(screen.queryByText(en["repo.noGit.title"])).toBeNull();
    });

    it("picks up a clone made while the conversation stayed open", async () => {
        // 0.0.5 之前：同一个 cwd 的结论在插件生命周期内不刷新，用户修好了目录也只能重启。
        const fake = createFakeGithub();
        fake.directories.add("/code/app");
        const probes = new RepoProbeCache(new GhClient(fake.run));
        renderWith(probes, fake);
        expect(await screen.findByText(en["repo.notRepo.title"])).toBeTruthy();

        // 用户在外部把仓库克隆到这个目录，然后回到 Youth 窗口。
        fake.clones["/code/app"] = "acme/app";
        act(() => {
            window.dispatchEvent(new Event("focus"));
        });

        expect(await screen.findByText("acme/app")).toBeTruthy();
        expect(screen.queryByText(en["repo.notRepo.title"])).toBeNull();
    });
});

describe("branch card", () => {
    it("shows sync state and suggests turning uncommitted work on main into a PR", async () => {
        const { deps, user } = setup("# branch.head main\n# branch.upstream origin/main\n# branch.ab +0 -2\n1 .M N... 100644 100644 100644 a b src/a.ts\n? notes.md\n");
        const card = await screen.findByRole("region", { name: en["branch.label"] });
        expect(within(card).getByText("2 uncommitted")).toBeTruthy();
        expect(within(card).getByText("Add offline cache")).toBeTruthy();
        expect(within(card).getByText(en["branch.default"])).toBeTruthy();
        await user.click(within(card).getByRole("button", { name: en["branch.next.commit-and-pr.action"] }));
        const prompt = (deps.insertPrompt as unknown as { mock: { calls: string[][] } }).mock.calls[0]?.[0] ?? "";
        expect(prompt).toContain("This is the default branch");
    });

    it("says all clean when nothing needs doing", async () => {
        setup();
        const card = await screen.findByRole("region", { name: en["branch.label"] });
        expect(within(card).getByText(en["branch.state.synced"])).toBeTruthy();
        expect(within(card).getByText(en["branch.next.clean.title"])).toBeTruthy();
    });
});

describe("Markdown", () => {
    it("renders GitHub tables and drops unsafe HTML", () => {
        const { container } = render(
            <MarkdownBody source={"| a | b |\n|---|---|\n| 1 | 2 |\n\n<img src=x onerror=alert(1)>\n<!-- hidden -->"} onOpenLink={() => {}} />,
        );
        expect(container.querySelector("table")).toBeTruthy();
        expect(container.querySelector("img")?.getAttribute("onerror")).toBeNull();
        expect(container.textContent).not.toContain("hidden");
    });
});
