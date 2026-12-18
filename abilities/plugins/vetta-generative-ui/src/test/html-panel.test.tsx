import type { PluginToolCallSlotToolCall } from "@vetta-org/plugin-sdk";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { InteractionStore } from "../domain/interaction-store";
import { htmlDocumentSchema } from "../domain/ui-schema";
import { HtmlPanelView } from "../features/html-view/components/html-panel-view";
import { openHtmlInBrowser } from "../features/html-view/services/browser-open";
import { RenderHtmlSlot } from "../features/tool-call-slots/components/render-html-slot";
import { closePanelView, openPanelView } from "../features/html-view/services/panel-view-store";
import type { GenerativeUiDeps } from "../shared/state/generative-ui-deps";
import { FakeStorage } from "./fake-storage";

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

// jsdom lacks these browser APIs; ResizeObserver backs the sandbox height bridge.
Object.assign(Element.prototype, { hasPointerCapture: () => false, setPointerCapture() {}, releasePointerCapture() {}, scrollIntoView() {} });
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;

afterEach(() => {
    cleanup();
    closePanelView();
});

function makeDeps(overrides: Partial<GenerativeUiDeps> = {}): GenerativeUiDeps & {
    openSidePanel: ReturnType<typeof vi.fn>;
    openInBrowser: ReturnType<typeof vi.fn>;
    notify: ReturnType<typeof vi.fn>;
    sendPrompt: ReturnType<typeof vi.fn>;
} {
    const sendPrompt = vi.fn(async () => ({ status: "sent" as const }));
    const notify = vi.fn();
    const openSidePanel = vi.fn();
    const openInBrowser = vi.fn(async () => {});
    const deps: GenerativeUiDeps = {
        sendPrompt,
        notify,
        interactions: new InteractionStore(new FakeStorage()),
        openSidePanel,
        openInBrowser,
        browserOpenSupported: true,
    };
    return { ...deps, ...overrides } as never;
}

const call = (args: Record<string, unknown>, status: PluginToolCallSlotToolCall["status"] = "success"): PluginToolCallSlotToolCall => ({
    toolCallId: "call-1",
    toolName: "render_html",
    args,
    status,
});

const calculator = { title: "Calculator", html: "<button>Go</button>" };

describe("html view header entries", () => {
    it("hands the view to the side panel and the built document to the browser", async () => {
        const deps = makeDeps();
        const user = userEvent.setup();
        render(<RenderHtmlSlot toolCall={call(calculator)} deps={deps} />);

        await user.click(screen.getByRole("button", { name: "Open in side panel" }));
        expect(deps.openSidePanel).toHaveBeenCalledWith(htmlDocumentSchema.parse(calculator));

        await screen.findByTitle("Calculator");
        await user.click(screen.getByRole("button", { name: "Open in browser" }));
        expect(deps.openInBrowser).toHaveBeenCalledTimes(1);
        const [srcDoc, title] = deps.openInBrowser.mock.calls[0] as [string, string | undefined];
        expect(srcDoc).toContain("<button>Go</button>");
        expect(title).toBe("Calculator");
    });

    it("hides the browser entry on hosts without the API but keeps the side panel", () => {
        const deps = makeDeps({ browserOpenSupported: false });
        render(<RenderHtmlSlot toolCall={call(calculator)} deps={deps} />);

        expect(screen.getByRole("button", { name: "Open in side panel" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Open in browser" })).toBeNull();
    });
});

describe("html side panel", () => {
    it("shows an empty state until a view is opened, then mounts the sandboxed view", async () => {
        const deps = makeDeps();
        render(<HtmlPanelView deps={deps} />);
        expect(screen.getByText("No view is open here yet.")).toBeTruthy();
        expect(document.querySelector("iframe")).toBeNull();

        act(() => openPanelView(htmlDocumentSchema.parse(calculator)));
        const frame = (await screen.findByTitle("Calculator")) as HTMLIFrameElement;
        expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
        expect(frame.getAttribute("srcdoc")).toContain("<button>Go</button>");
    });

    it("replaces the shown view when another one is opened", async () => {
        const deps = makeDeps();
        render(<HtmlPanelView deps={deps} />);
        act(() => openPanelView(htmlDocumentSchema.parse(calculator)));
        await screen.findByTitle("Calculator");

        act(() => openPanelView(htmlDocumentSchema.parse({ title: "Report", html: "<p>numbers</p>" })));
        expect(await screen.findByTitle("Report")).toBeTruthy();
        expect(screen.queryByTitle("Calculator")).toBeNull();
    });

    it("offers the browser entry and asks before sending the sandbox's prompt", async () => {
        const deps = makeDeps();
        const user = userEvent.setup();
        render(<HtmlPanelView deps={deps} />);
        act(() => openPanelView(htmlDocumentSchema.parse(calculator)));
        const frame = (await screen.findByTitle("Calculator")) as HTMLIFrameElement;

        await user.click(screen.getByRole("button", { name: "Open in browser" }));
        expect(deps.openInBrowser).toHaveBeenCalledTimes(1);
        const [srcDoc] = deps.openInBrowser.mock.calls[0] as [string];
        expect(srcDoc).toContain("<button>Go</button>");

        act(() =>
            window.dispatchEvent(
                new MessageEvent("message", { source: frame.contentWindow, data: { source: "vetta-generative-ui", kind: "prompt", text: "Monthly payment is $1,200" } }),
            ),
        );
        expect(screen.getByRole("dialog", { name: "This view wants to send a message" })).toBeTruthy();
        await user.click(screen.getByRole("button", { name: "Send" }));
        await vi.waitFor(() => expect(deps.sendPrompt).toHaveBeenCalledWith("Monthly payment is $1,200"));
    });
});

describe("browser-open adapter", () => {
    it("notifies the fallback hint when the host lacks the API", async () => {
        const notify = vi.fn();
        const translate = (key: string) => (en as Record<string, string>)[key] ?? key;
        await openHtmlInBrowser({ notify, translate }, "<p>ok</p>", "Report");
        expect(notify).toHaveBeenCalledWith({ message: "This Youth version can't open views in the browser yet. Update Youth to use this." });
    });

    it("passes the document through and reports failures without rejecting", async () => {
        const notify = vi.fn();
        const translate = (key: string) => (en as Record<string, string>)[key] ?? key;
        const open = vi.fn<(source: string, options?: { title?: string }) => Promise<void>>(async (_source, options) => {
            expect(options).toEqual({ title: "Report" });
            throw new Error("disk full");
        });
        await openHtmlInBrowser({ notify, translate, open }, "<p>ok</p>", "Report");
        expect(open).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith({ message: "Could not open the view in the browser", error: expect.any(Error) });
    });
});
