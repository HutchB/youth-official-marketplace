import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { GhClient } from "../domain/gh-client";
import { WorkbenchStore } from "../domain/workbench-store";
import { CurrentRepoPanel } from "../features/current-repo/components/current-repo-panel";
import { RepoProbeCache } from "../features/current-repo/services/repo-probe-cache";
import { RepoDataCache } from "../features/repo-browser/services/repo-data-cache";
import { createHandoffService } from "../features/handoff/services/handoff-service";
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

function setup() {
    const fake = createFakeGithub();
    fake.clones["/code/app"] = "acme/app";
    fake.repoItems = [prNode({ number: 41, title: "Speed up startup" }), issueNode({ number: 42, title: "Crash on resume" })];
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
    const wrapper = render(
        <div data-activity-panel-dock="open">
            <CurrentRepoPanel deps={deps} />
        </div>,
    );
    return { ...wrapper, deps, user: async () => {
        const { default: userEvent } = await import("@testing-library/user-event");
        return userEvent.setup();
    } };
}

describe("activity tab full-view layout", () => {
    it("starts docked, switches to a page title + inline filters in full view, and keeps search state when leaving full view", async () => {
        const { container, user: getUser } = setup();
        const user = await getUser();

        const input = await screen.findByLabelText(en["filter.search"]);
        await user.type(input, "crash");
        expect(screen.getByRole("button", { name: en["filter.more"] })).toBeTruthy();
        expect(screen.queryByRole("heading", { name: "acme/app" })).toBeNull();

        const panel = container.querySelector('[data-activity-panel-dock="open"]');
        expect(panel).not.toBeNull();
        act(() => {
            panel?.setAttribute("data-activity-panel-full-view", "true");
        });

        await waitFor(() => expect(screen.getByRole("heading", { name: "acme/app" })).toBeTruthy());
        expect(screen.queryByRole("button", { name: en["filter.more"] })).toBeNull();
        expect(screen.getByRole("button", { name: en["view.refresh"] })).toBeTruthy();
        expect(screen.getByRole("button", { name: en["repo.browseInWorkbench"] })).toBeTruthy();
        expect((screen.getByLabelText(en["filter.search"]) as HTMLInputElement).value).toBe("crash");

        act(() => {
            panel?.removeAttribute("data-activity-panel-full-view");
        });
        await waitFor(() => expect(screen.queryByRole("heading", { name: "acme/app" })).toBeNull());
        expect(screen.getByRole("button", { name: en["filter.more"] })).toBeTruthy();
        expect((screen.getByLabelText(en["filter.search"]) as HTMLInputElement).value).toBe("crash");
    });
});