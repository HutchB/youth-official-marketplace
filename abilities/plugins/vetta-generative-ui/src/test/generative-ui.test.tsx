import type { PluginToolCallSlotToolCall } from "@vetta-org/plugin-sdk";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { InteractionStore } from "../domain/interaction-store";
import { HtmlPanelView } from "../features/html-view/components/html-panel-view";
import { openPanelView, resetPanelViewForTests } from "../features/html-view/services/panel-view-store";
import { RenderHtmlSlot } from "../features/tool-call-slots/components/render-html-slot";
import { RenderUiSlot } from "../features/tool-call-slots/components/render-ui-slot";
import type { GenerativeUiDeps } from "../shared/state/generative-ui-deps";
import { FakeStorage } from "./fake-storage";

vi.mock("@vetta-org/plugin-sdk", async () => {
    const React = await import("react");
    return {
        // 弹层里的子树会自带目录（portal 脱离了宿主的 i18n 边界），给一个同形的真上下文。
        __PluginI18nContext: React.createContext({ locales: {}, defaultLocale: "en" }),
        useTranslation: () => ({
            locale: "en",
            t: (key: string, params?: Record<string, string | number>) => {
                const text = (en as Record<string, string>)[key];
                if (text === undefined) throw new Error(`Missing locale key: ${key}`);
                return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ""));
            },
        }),
    };
});
vi.mock("chart.js/auto", () => ({ default: class { destroy() {} } }));

/**
 * 宿主设计系统在本仓库是 `.tooling/open-vetta` 的 junction，那份 checkout 自带一套
 * react/react-dom；在 jsdom 里它和本工程那份会分裂成两个 dispatcher，radix 的 hook
 * 直接读到 null（`Cannot read properties of null (reading 'useMemo')`）。
 * 这里换成同形的原生控件：被测的是表单与提交行为，不是 radix 的弹层实现。
 */
vi.mock("@vetta-org/ui", async () => {
    const React = await import("react");
    type AnyProps = Record<string, any>;
    // 占位元素：只用来给下面的遍历定位，不亲自渲染。
    const SelectItem = (_props: AnyProps) => null;
    const SelectTrigger = (_props: AnyProps) => null;
    const SelectValue = (_props: AnyProps) => null;
    const SelectContent = (_props: AnyProps) => null;
    /**
     * 遍历 `React.Children` 时，`forEach` 的回调把元素推成 `never`（jsx-runtime 的类型收窄），
     * 用一个局部 `isElement` 守卫把元素取回 `ReactElement`，避免在调用处到处写 `as`。
     */
    const isElement = (node: unknown): node is React.ReactElement<AnyProps> => React.isValidElement(node);
    const findProps = (node: unknown, type: unknown): AnyProps | undefined => {
        let found: AnyProps | undefined;
        React.Children.forEach(node, (child) => {
            if (found || !isElement(child)) return;
            found = child.type === type ? child.props : findProps(child.props?.children, type);
        });
        return found;
    };
    const collectOptions = (node: unknown, out: AnyProps[] = []): AnyProps[] => {
        React.Children.forEach(node, (child) => {
            if (!isElement(child)) return;
            if (child.type === SelectItem) out.push(child.props);
            else collectOptions(child.props?.children, out);
        });
        return out;
    };
    /**
     * 复刻宿主下拉的可测试形态：combobox 按钮 + listbox 选项。
     * 测试点是“选一个值并提交”，不是 radix 的弹层细节。
     */
    const Select = ({ value, onValueChange, disabled, children }: AnyProps) => {
        const [open, setOpen] = React.useState(false);
        const trigger = findProps(children, SelectTrigger) ?? {};
        const placeholder = findProps(children, SelectValue)?.placeholder;
        const options = collectOptions(children);
        const current = options.find((option) => option.value === value);
        return React.createElement(
            "div",
            null,
            React.createElement(
                "button",
                {
                    type: "button",
                    id: trigger.id,
                    role: "combobox",
                    disabled,
                    "aria-expanded": open,
                    "aria-invalid": trigger["aria-invalid"],
                    "aria-describedby": trigger["aria-describedby"],
                    onClick: () => setOpen((previous) => !previous),
                },
                current?.children ?? placeholder,
            ),
            open
                ? React.createElement(
                      "div",
                      { role: "listbox" },
                      options.map((option) =>
                          React.createElement(
                              "div",
                              {
                                  key: String(option.value),
                                  role: "option",
                                  "aria-selected": option.value === value,
                                  onClick: () => {
                                      onValueChange?.(option.value);
                                      setOpen(false);
                                  },
                              },
                              option.children,
                          ),
                      ),
                  )
                : null,
        );
    };
    const DropdownContext = React.createContext<{ open: boolean; setOpen: (next: boolean) => void } | null>(null);
    const DropdownMenu = ({ open: controlledOpen, onOpenChange, children }: AnyProps) => {
        const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
        const open = controlledOpen ?? uncontrolledOpen;
        const setOpen = (next: boolean) => {
            if (controlledOpen === undefined) setUncontrolledOpen(next);
            onOpenChange?.(next);
        };
        return React.createElement(DropdownContext.Provider, { value: { open, setOpen } }, children);
    };
    const DropdownMenuTrigger = ({ children }: AnyProps) => {
        const context = React.useContext(DropdownContext);
        if (!context) return children;
        return React.createElement(
            "span",
            { style: { display: "contents" }, onClick: () => context.setOpen(!context.open) },
            children,
        );
    };
    const DropdownMenuContent = ({ children }: AnyProps) => {
        const context = React.useContext(DropdownContext);
        if (!context?.open) return null;
        return React.createElement("div", { role: "menu" }, children);
    };
    const DropdownMenuItem = ({ children, onSelect, disabled }: AnyProps) =>
        React.createElement(
            "button",
            {
                type: "button",
                role: "menuitem",
                disabled,
                onClick: () => {
                    if (!disabled) onSelect?.({ preventDefault: () => {} });
                },
            },
            children,
        );
    const DropdownMenuSeparator = () => React.createElement("div", { role: "separator" });
    return {
        Button: ({ children, ...props }: AnyProps) => React.createElement("button", props, children),
        Input: (props: AnyProps) => React.createElement("input", props),
        cn: (...values: unknown[]) => values.filter(Boolean).join(" "),
        DropdownMenu,
        DropdownMenuContent,
        DropdownMenuItem,
        DropdownMenuSeparator,
        DropdownMenuTrigger,
        // 放大查看用宿主的 Dialog：这里只保留 role/aria 语义，焦点与遮罩不在被测范围内。
        Dialog: ({ children }: AnyProps) => React.createElement(React.Fragment, null, children),
        DialogContent: ({ children, ...props }: AnyProps) =>
            React.createElement("div", { role: "dialog", ...(props as object) }, children),
        DialogHeader: ({ children, ...props }: AnyProps) => React.createElement("div", props, children),
        DialogTitle: ({ children, ...props }: AnyProps) => React.createElement("h2", props, children),
        Select,
        SelectItem,
        SelectContent,
        SelectTrigger,
        SelectValue,
        Slider: ({ value, onValueChange, ...props }: AnyProps) =>
            React.createElement("input", {
                ...props,
                type: "range",
                value,
                onChange: (event: { target: { value: string } }) => onValueChange?.(Number(event.target.value)),
            }),
        Switch: ({ checked, onCheckedChange, ...props }: AnyProps) =>
            React.createElement("input", {
                ...props,
                type: "checkbox",
                role: "switch",
                "aria-checked": Boolean(checked),
                checked: Boolean(checked),
                onChange: (event: { target: { checked: boolean } }) => onCheckedChange?.(event.target.checked),
            }),
    };
});

// Radix (behind the host dropdown) expects these browser APIs, which jsdom lacks.
Object.assign(Element.prototype, { hasPointerCapture: () => false, setPointerCapture() {}, releasePointerCapture() {}, scrollIntoView() {} });
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;

afterEach(() => {
    cleanup();
    resetPanelViewForTests();
});

function setup(storage = new FakeStorage()) {
    const sendPrompt = vi.fn(async () => ({ status: "sent" as const }));
    const notify = vi.fn();
    const deps: GenerativeUiDeps = { sendPrompt, notify, interactions: new InteractionStore(storage) };
    return { deps, sendPrompt, notify, storage, user: userEvent.setup() };
}

const call = (toolName: string, args: Record<string, unknown>, status: PluginToolCallSlotToolCall["status"] = "success"): PluginToolCallSlotToolCall => ({
    toolCallId: "call-1",
    toolName,
    args,
    status,
});

const tripView = {
    title: "Plan a trip",
    blocks: [
        { type: "stats", items: [{ label: "Budget", value: "$2,000" }] },
        {
            type: "form",
            title: "Trip details",
            fields: [
                { name: "city", label: "Destination", kind: "select", required: true, options: [{ label: "Paris", value: "par" }, { label: "Tokyo", value: "tyo" }] },
                { name: "notes", label: "Notes", kind: "textarea" },
                { name: "flexible", label: "Flexible dates", kind: "switch" },
            ],
            submitLabel: "Plan it",
        },
        { type: "actions", buttons: [{ label: "Surprise me", prompt: "Pick a destination for me" }] },
    ],
};

describe("render_ui view", () => {
    it("holds a stable skeleton while the arguments stream, then mounts the live view once", () => {
        const { deps } = setup();
        const { rerender } = render(<RenderUiSlot toolCall={call("render_ui", {}, "pending")} deps={deps} />);
        expect(screen.getByRole("status", { name: "Generating" })).toBeTruthy();
        // Partial arguments must not flash a half-built view.
        rerender(<RenderUiSlot toolCall={call("render_ui", tripView, "pending")} deps={deps} />);
        expect(screen.getByRole("status", { name: "Generating" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Plan it" })).toBeNull();
        rerender(<RenderUiSlot toolCall={call("render_ui", tripView)} deps={deps} />);
        expect(screen.queryByRole("status", { name: "Generating" })).toBeNull();
        expect((screen.getByRole("button", { name: "Plan it" }) as HTMLButtonElement).disabled).toBe(false);
        expect(screen.getByText("$2,000")).toBeTruthy();
    });

    it("validates, submits values to the conversation once and stays submitted after reopening", async () => {
        const { deps, sendPrompt, storage, user } = setup();
        render(<RenderUiSlot toolCall={call("render_ui", tripView)} deps={deps} />);

        await user.click(screen.getByRole("button", { name: "Plan it" }));
        expect(screen.getByText("This field is required")).toBeTruthy();
        expect(sendPrompt).not.toHaveBeenCalled();

        await user.click(screen.getByRole("combobox", { name: /^Destination/ }));
        await user.click(await screen.findByRole("option", { name: "Tokyo" }));
        await user.type(screen.getByLabelText("Notes"), "Cherry blossoms");
        await user.click(screen.getByRole("switch", { name: "Flexible dates" }));
        await user.click(screen.getByRole("button", { name: "Plan it" }));

        await waitFor(() => expect(screen.getByText("Submitted")).toBeTruthy());
        const sent = (sendPrompt.mock.calls as unknown as string[][])[0]![0]!;
        expect(sent).toContain("- Destination: Tokyo");
        expect(sent).toContain('"flexible": true');
        expect(screen.queryByRole("button", { name: "Plan it" })).toBeNull();

        cleanup();
        render(<RenderUiSlot toolCall={call("render_ui", tripView)} deps={setup(storage).deps} />);
        await waitFor(() => expect(screen.getByText("Submitted")).toBeTruthy());
        expect(screen.getByRole("combobox", { name: /^Destination/ }).textContent).toContain("Tokyo");
    });

    it("sends a quick reply and locks the group", async () => {
        const { deps, sendPrompt, user } = setup();
        render(<RenderUiSlot toolCall={call("render_ui", tripView)} deps={deps} />);
        await user.click(screen.getByRole("button", { name: "Surprise me" }));
        expect(sendPrompt).toHaveBeenCalledWith("Pick a destination for me");
        await waitFor(() => expect((screen.getByRole("button", { name: "Surprise me" }) as HTMLButtonElement).disabled).toBe(true));
    });

    it("reports a failed send instead of marking the form submitted", async () => {
        const { deps, sendPrompt, notify, user } = setup();
        sendPrompt.mockResolvedValueOnce({ status: "failed", error: { message: "no session" } } as never);
        render(<RenderUiSlot toolCall={call("render_ui", tripView)} deps={deps} />);
        await user.click(screen.getByRole("button", { name: "Surprise me" }));
        await waitFor(() => expect(notify).toHaveBeenCalled());
        expect((screen.getByRole("button", { name: "Surprise me" }) as HTMLButtonElement).disabled).toBe(false);
    });
});

describe("unavailable view notice", () => {
    it("is neutral, not an alert, and names the plugin", () => {
        const { deps } = setup();
        render(<RenderUiSlot toolCall={{ ...call("render_ui", {}, "error"), isError: true, result: "bad field" }} deps={deps} />);
        expect(screen.queryByRole("alert")).toBeNull();
        // 安装前后同名：清单里叫 Generative UI，界面也只显示这个名字。
        expect(screen.getByText("Generative UI")).toBeTruthy();
        expect(screen.getByText("This view isn't available right now")).toBeTruthy();
        expect(screen.getByText("bad field").closest("details")).toBeTruthy();
    });
});

describe("enlarged view", () => {
    it("opens the same declarative view at full width and keeps the inline one", async () => {
        const { deps, user } = setup();
        const view = { title: "Quarterly dashboard", blocks: [{ type: "stats", items: [{ label: "Users", value: "42" }] }] };
        render(<RenderUiSlot toolCall={call("render_ui", view)} deps={deps} />);

        expect(screen.queryByRole("dialog")).toBeNull();
        await user.click(screen.getByRole("button", { name: "Open enlarged" }));

        // 弹层里是同一个 document 再渲染一遍：标题与内容都在里面，行内那份同时还在。
        const dialog = await screen.findByRole("dialog");
        expect(dialog.textContent).toContain("Quarterly dashboard");
        expect(screen.getAllByText("42")).toHaveLength(2);
        // portal 出了插件 CSS @scope，弹层内容必须自己带根属性，否则掉样式。
        expect(dialog.querySelector('[data-vetta-plugin-root="vetta-generative-ui"]')).toBeTruthy();
    });

    it("keeps the title outside the scrolling area so the last card is not clipped", async () => {
        const { deps, user } = setup();
        const view = {
            title: "Quarterly dashboard",
            description: "Every region",
            blocks: [
                { type: "stats", items: [{ label: "Users", value: "42" }] },
                { type: "card", title: "Last card", blocks: [{ type: "text", text: "bottom" }] },
            ],
        };
        render(<RenderUiSlot toolCall={call("render_ui", view)} deps={deps} />);
        await user.click(screen.getByRole("button", { name: "Open enlarged" }));

        const dialog = await screen.findByRole("dialog");
        // 弹层标题只出现一次：视图自己的页头在放大态不再渲染。
        expect(dialog.textContent?.split("Quarterly dashboard").length ?? 0).toBe(2);
        // 标题 + 100% 高的滚动区会超出弹层，被 overflow:hidden 裁掉最后一张卡；
        // 滚动区必须包着全部块，并且不包标题。
        const scroller = dialog.querySelector("[data-enlarged-scroll]");
        expect(scroller).toBeTruthy();
        expect(scroller?.textContent).not.toContain("Quarterly dashboard");
        expect(scroller?.textContent).toContain("Last card");
        expect(scroller?.textContent).toContain("bottom");
    });

    it("does not cap its own width, so the view keeps filling the conversation column", () => {
        const { deps } = setup();
        const view = { title: "Quarterly dashboard", width: "wide", blocks: [{ type: "stats", items: [{ label: "Users", value: "42" }] }] };
        const { container } = render(<RenderUiSlot toolCall={call("render_ui", view)} deps={deps} />);
        const root = container.firstElementChild as HTMLElement;
        // 用户把对话区拉宽时，视图不能再自己停在 max-w-3xl / max-w-5xl 上，否则右侧留一片空白。
        expect(root.className).not.toMatch(/max-w-(3xl|5xl)/);
        expect(root.className).toContain("w-full");
    });

    it("opens custom HTML at full width instead of scaling the inline frame", async () => {
        const { deps, user } = setup();
        render(<RenderHtmlSlot toolCall={call("render_html", { title: "Calculator", html: "<div>wide</div>" })} deps={deps} />);
        await user.click(await screen.findByRole("button", { name: "Open enlarged" }));

        const dialog = await screen.findByRole("dialog");
        const frame = dialog.querySelector("iframe") as HTMLIFrameElement | null;
        expect(frame?.getAttribute("srcdoc")).toContain("<div>wide</div>");
        // 弹层里的 iframe 撑满弹层高度，不再按内容高度算。
        expect(frame?.style.height).toBe("100%");
    });
});

describe("render_ui layout", () => {
    it("renders nested containers and a multi-column form", async () => {
        const { deps } = setup();
        const view = {
            width: "wide",
            blocks: [
                {
                    type: "tabs",
                    tabs: [
                        { label: "Overview", blocks: [{ type: "columns", weights: [2, 1], columns: [{ blocks: [{ type: "card", title: "Main card", blocks: [{ type: "text", text: "Deep content" }] }] }, { blocks: [{ type: "stats", items: [{ label: "Users", value: "42" }] }] }] }] },
                        { label: "Form", blocks: [{ type: "form", columns: 2, fields: [{ name: "a", label: "First", kind: "text" }, { name: "b", label: "Second", kind: "text" }], submitLabel: "Go" }] },
                    ],
                },
            ],
        };
        render(<RenderUiSlot toolCall={call("render_ui", view)} deps={deps} />);
        expect(screen.getByText("Deep content")).toBeTruthy();
        expect(screen.getByText("Main card")).toBeTruthy();
        expect(screen.getByText("42")).toBeTruthy();
        expect(screen.getByLabelText("First")).toBeTruthy();
    });
});

describe("render_html view", () => {
    it("switches to the model's raw HTML source and copies it without sandbox scaffolding", async () => {
        const { deps, user } = setup();
        const html = '<button class="go">Go</button>';
        const writeText = vi.fn(async () => {});
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
        render(<RenderHtmlSlot toolCall={call("render_html", { title: "Calculator", html })} deps={deps} />);
        expect(await screen.findByTitle("Calculator")).toBeTruthy();

        await user.click(screen.getByRole("button", { name: "Source" }));
        expect(screen.queryByTitle("Calculator")).toBeNull();
        const sourceText = document.body.textContent ?? "";
        expect(sourceText).toContain('<button class="go">Go</button>');
        // 只展示模型写的原始 HTML；沙箱注入的主题变量/桥接脚本不应出现在源码里。
        expect(sourceText).not.toContain("vetta-generative-ui");
        expect(screen.getByRole("button", { name: "Wrap lines" }).getAttribute("aria-pressed")).toBe("true");

        await user.click(screen.getByRole("button", { name: "Wrap lines" }));
        expect(screen.getByRole("button", { name: "Wrap lines" }).getAttribute("aria-pressed")).toBe("false");
        await user.click(screen.getByRole("button", { name: "Copy source" }));
        expect(writeText).toHaveBeenCalledWith(html);
        expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();

        await user.click(screen.getByRole("button", { name: "Preview" }));
        expect(await screen.findByTitle("Calculator")).toBeTruthy();
    });

    it("lists HTML-associated apps and opens the built document with the chosen target", async () => {
        const { deps, user } = setup();
        const open = vi.fn(async () => {});
        const listApps = vi.fn(async () => ({
            supported: true,
            apps: [
                { id: "chrome.exe", name: "Google Chrome", icon: "data:image/png;base64,AAA" },
                { id: "msedge.exe", name: "Microsoft Edge" },
            ],
        }));
        const htmlDeps: GenerativeUiDeps = { ...deps, openWith: { listApps, open } };
        render(<RenderHtmlSlot toolCall={call("render_html", { title: "Calculator", html: "<p>calc</p>" })} deps={htmlDeps} />);
        expect(await screen.findByTitle("Calculator")).toBeTruthy();

        await user.click(screen.getByRole("button", { name: "Open with" }));
        expect(await screen.findByRole("menuitem", { name: "Google Chrome" })).toBeTruthy();
        expect(screen.getByRole("menuitem", { name: "Microsoft Edge" })).toBeTruthy();
        expect(screen.getByRole("menuitem", { name: "Choose another app…" })).toBeTruthy();
        await user.click(screen.getByRole("menuitem", { name: "Google Chrome" }));
        expect(open).toHaveBeenCalledWith(
            expect.stringContaining("<p>calc</p>"),
            { title: "Calculator", openWith: { appId: "chrome.exe" } },
        );

        await user.click(screen.getByRole("button", { name: "Open with" }));
        await user.click(await screen.findByRole("menuitem", { name: "Open with default app" }));
        expect(open).toHaveBeenLastCalledWith(expect.stringContaining("<p>calc</p>"), { title: "Calculator" });

        await user.click(screen.getByRole("button", { name: "Open with" }));
        await user.click(await screen.findByRole("menuitem", { name: "Choose another app…" }));
        expect(open).toHaveBeenLastCalledWith(expect.stringContaining("<p>calc</p>"), {
            title: "Calculator",
            openWith: "choose",
        });
        expect(listApps).toHaveBeenCalledTimes(1);
    });

    it("reports app-list and open failures to the user instead of failing silently", async () => {
        const { deps, notify, user } = setup();
        const listError = new Error("powershell failed");
        const openError = new Error("no application");
        const htmlDeps: GenerativeUiDeps = {
            ...deps,
            openWith: {
                listApps: vi.fn(async () => {
                    throw listError;
                }),
                open: vi.fn(async () => {
                    throw openError;
                }),
            },
        };
        render(<RenderHtmlSlot toolCall={call("render_html", { html: "<p>calc</p>" })} deps={htmlDeps} />);
        expect(await screen.findByTitle("Interactive view")).toBeTruthy();

        await user.click(screen.getByRole("button", { name: "Open with" }));
        await waitFor(() => expect(notify).toHaveBeenCalledWith({ message: "Could not list available apps", error: listError }));
        await user.click(await screen.findByRole("menuitem", { name: "Open with default app" }));
        await waitFor(() => expect(notify).toHaveBeenCalledWith({ message: "Could not open this view", error: openError }));
    });

    it("requests the side panel for the parsed document", async () => {
        const { deps, user } = setup();
        const openSidePanel = vi.fn();
        render(
            <RenderHtmlSlot
                toolCall={call("render_html", { title: "Calculator", html: "<p>calc</p>" })}
                deps={{ ...deps, openSidePanel }}
            />,
        );
        await user.click(await screen.findByRole("button", { name: "Open in side panel" }));
        expect(openSidePanel).toHaveBeenCalledWith({ title: "Calculator", html: "<p>calc</p>" });
    });

    it("shows the opened document in the side panel and keeps the empty state", async () => {
        const { deps } = setup();
        const { rerender } = render(<HtmlPanelView deps={deps} />);
        expect(screen.getByText("No view is open here yet.")).toBeTruthy();
        act(() => openPanelView({ title: "Panel calculator", html: "<p>panel</p>" }));
        rerender(<HtmlPanelView deps={deps} />);
        const frame = (await screen.findByTitle("Panel calculator")) as HTMLIFrameElement;
        expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
        expect(frame.getAttribute("srcdoc")).toContain("<p>panel</p>");
    });

    it("mounts the HTML in an opaque-origin sandbox and asks before sending its prompt", async () => {
        const { deps, sendPrompt, user } = setup();
        render(<RenderHtmlSlot toolCall={call("render_html", { title: "Calculator", html: "<button>Go</button>" })} deps={deps} />);
        const frame = (await screen.findByTitle("Calculator")) as HTMLIFrameElement;
        expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
        expect(frame.getAttribute("srcdoc")).toContain("<button>Go</button>");

        // A message from another window is ignored.
        act(() => window.dispatchEvent(new MessageEvent("message", { data: { source: "vetta-generative-ui", kind: "prompt", text: "spoof" } })));
        expect(screen.queryByRole("dialog")).toBeNull();

        act(() =>
            window.dispatchEvent(
                new MessageEvent("message", { source: frame.contentWindow, data: { source: "vetta-generative-ui", kind: "prompt", text: "Monthly payment is $1,200" } }),
            ),
        );
        expect(screen.getByRole("dialog", { name: "This view wants to send a message" })).toBeTruthy();
        await user.click(screen.getByRole("button", { name: "Send" }));
        expect(sendPrompt).toHaveBeenCalledWith("Monthly payment is $1,200");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("does not mount partial HTML while streaming", () => {
        const { deps } = setup();
        render(<RenderHtmlSlot toolCall={call("render_html", { html: "<div>half" }, "pending")} deps={deps} />);
        expect(screen.getByText("Building the view…")).toBeTruthy();
        expect(document.querySelector("iframe")).toBeNull();
    });
});
