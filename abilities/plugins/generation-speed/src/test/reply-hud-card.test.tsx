import type { ConversationMessage, GenerationMetricsSnapshot, PluginContext } from "@vetta-org/plugin-sdk";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { makeCall, makeSnapshot, makeTurn } from "./metrics-fixtures";

let snapshot: GenerationMetricsSnapshot = makeSnapshot();
let messages: ConversationMessage[] = [];
/** 宿主会话是否还在跑；停更判定拿它做权威信号。 */
let hostStreaming = false;
/** 统计浮层是否订阅了整个对话流：收起态（生成中或已结束）都不应订阅。 */
const conversationHookCalls = vi.hoisted(() => ({ count: 0 }));

// 读数由宿主算好（`useGenerationMetrics`），插件只展示，所以 mock 的是宿主 hook。
vi.mock("@vetta-org/plugin-sdk", () => ({
	useGenerationMetrics: () => snapshot,
	useConversationMessages: () => {
		conversationHookCalls.count += 1;
		return messages;
	},
	useActiveConversation: () => ({ id: "s1", cwd: null, sessionPath: null, model: null, isStreaming: hostStreaming }),
	useTranslation: () => ({
		locale: "en",
		t: (key: string, params?: Record<string, string | number>) =>
			((en as Record<string, string>)[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => String(params?.[name] ?? "")),
	}),
}));

/**
 * 宿主设计系统（`@vetta-org/ui`）是 tooling 仓库的链接包，它自己的 node_modules 里还有一份
 * React；测试环境去不掉这个重复实例，Radix 的 Popover 会报 `Invalid hook call`。被测的是
 * 「胶囊与浮层里渲染了什么」，不是宿主弹层的焦点与定位，所以换成保持相同 role 与开关语义
 * 的纯 DOM 实现（与 web-access 的宿主外壳 mock 同一做法）。运行期不存在重复实例：这些包
 * 都由宿主提供。
 */
vi.mock("@vetta-org/ui", async () => {
	const React = await import("react");
	type AnyProps = Record<string, unknown> & { children?: React.ReactNode };
	type PopoverContextValue = { open: boolean; onOpenChange?: (open: boolean) => void };
	const PopoverState = React.createContext<PopoverContextValue>({ open: false });
	const box = (tag: string) => (props: AnyProps) => {
		const { children, ...rest } = props;
		return React.createElement(tag, rest as never, children as never);
	};
	const Dialog = ({ children }: AnyProps) => React.createElement(React.Fragment, null, children as never);
	const DialogContent = ({ children, ...props }: AnyProps) =>
		React.createElement("div", { role: "dialog", ...(props as object) }, children as never);
	const ButtonGroupItem = ({ label, active, icon, badge, ...props }: AnyProps) =>
		React.createElement(
			"button",
			{ type: "button", "aria-pressed": active ? true : undefined, ...(props as object) },
			(label ?? null) as never,
		);
	const Button = ({ children, variant, size, ...props }: AnyProps) =>
		React.createElement("button", { type: "button", ...(props as object) }, children as never);
	const Popover = ({ open = false, onOpenChange, children }: AnyProps) =>
		React.createElement(
			PopoverState.Provider,
			{ value: { open: Boolean(open), onOpenChange: onOpenChange as PopoverContextValue["onOpenChange"] } },
			children as never,
		);
	const PopoverTrigger = ({ children, asChild, ...props }: AnyProps) => {
		const context = React.useContext(PopoverState);
		const child = React.Children.only(children) as React.ReactElement<{ onClick?: (event: unknown) => void }>;
		const originalOnClick = child.props.onClick;
		return React.cloneElement(child, {
			...props,
			"aria-expanded": context.open,
			"aria-haspopup": "dialog",
			onClick: (event: unknown) => {
				originalOnClick?.(event);
				context.onOpenChange?.(!context.open);
			},
		} as never);
	};
	const PopoverContent = ({ children, side, align, sideOffset, ...props }: AnyProps) => {
		const context = React.useContext(PopoverState);
		if (!context.open) return null;
		return React.createElement("div", { role: "dialog", ...(props as object) }, children as never);
	};
	return {
		Button,
		ButtonGroup: box("div"),
		ButtonGroupItem,
		Dialog,
		DialogContent,
		DialogHeader: box("div"),
		DialogTitle: box("h2"),
		Popover,
		PopoverTrigger,
		PopoverContent,
	};
});

const { ReplyHudCard: TurnSpeedCard } = await import("../features/turn-summary/components/reply-hud-card");
const { fetchedPagesStore } = await import("../features/turn-sources/services/fetched-pages-store");
const { setPluginContext } = await import("../plugin-context");
const { clearFaviconCache } = await import("../features/turn-sources/services/favicon-resolver");
const { clearSpeedHistory } = await import("../features/turn-summary/hooks/use-speed-history");

const openExternal = vi.fn(async (_url: string) => {});
/** 只有 react.dev 声明了图标；其余站点的请求都失败。 */
const networkRequest = vi.fn(async (request: { url: string; responseType?: string }) => {
	if (request.url === "https://react.dev") {
		return {
			ok: true,
			status: 200,
			statusText: "OK",
			headers: { "Content-Type": "text/html" },
			body: '<link rel="icon" href="/icon.png">',
		};
	}
	if (request.url === "https://react.dev/icon.png") {
		return {
			ok: true,
			status: 200,
			statusText: "OK",
			headers: { "content-type": "image/png" },
			body: "iVBORw0KGgo=",
		};
	}
	throw new Error("offline");
});
setPluginContext({ ui: { openExternal }, network: { request: networkRequest } } as unknown as PluginContext);

afterEach(() => {
	cleanup();
	messages = [];
	hostStreaming = false;
	conversationHookCalls.count = 0;
	clearSpeedHistory();
	openExternal.mockClear();
	networkRequest.mockClear();
	clearFaviconCache();
	fetchedPagesStore.handle({ type: "message-added", message: { id: "reset", role: "user", text: "" } });
});

fetchedPagesStore.handle({ type: "conversation-changed", conversation: { id: "s1" } as never });

function capsule(): HTMLButtonElement {
	const element = document.querySelector<HTMLButtonElement>("[data-speed-capsule]");
	if (!element) throw new Error("speed capsule is not rendered");
	return element;
}

async function openDetails(): Promise<HTMLElement> {
	await userEvent.click(capsule());
	return screen.findByRole("dialog");
}

describe("reply HUD card: compact status capsule", () => {
	it("shows smoothed speed and compact tokens while the turn is generating", () => {
		hostStreaming = true;
		snapshot = makeSnapshot({
			sampledAt: Date.now(),
			phase: "text",
			call: makeCall({ status: "streaming", recentTokensPerSecond: 123, estimated: true, endedAt: null }),
			turn: makeTurn({ status: "running", endedAt: null, modelCalls: 1, outputTokens: 1300, estimated: true }),
		});
		render(<TurnSpeedCard />);
		expect(screen.getByText("≈123 tok/s")).toBeTruthy();
		expect(screen.getByText("≈1.3k")).toBeTruthy();
		// 收起态保持窄：阶段、首字和明细都只在标题/浮层里，token 单位也不重复占宽。
		expect(screen.queryByText("Writing")).toBeNull();
		expect(screen.queryByText("Writing the reply")).toBeNull();
		expect(capsule().textContent).toBe("≈123 tok/s≈1.3k");
		expect(capsule().children.length).toBe(3);
		expect(capsule().title).toContain("≈1.3k tok");
		expect(capsule().title).toContain("Writing the reply");
		expect(capsule().title).toContain("View generation details");
	});

	it("does not subscribe to the conversation stream until the details are opened", async () => {
		hostStreaming = true;
		snapshot = makeSnapshot({
			sampledAt: Date.now(),
			phase: "text",
			call: makeCall({ status: "streaming", recentTokensPerSecond: 120, estimated: true, endedAt: null }),
			turn: makeTurn({ status: "running", endedAt: null }),
		});
		conversationHookCalls.count = 0;
		const { rerender } = render(<TurnSpeedCard />);
		expect(conversationHookCalls.count).toBe(0);

		// 轮次结束、浮层仍关着：来源订阅也不该醒来。
		hostStreaming = false;
		snapshot = makeSnapshot({ turn: makeTurn() });
		act(() => rerender(<TurnSpeedCard />));
		expect(conversationHookCalls.count).toBe(0);

		await openDetails();
		expect(conversationHookCalls.count).toBeGreaterThan(0);
	});

	it("updates the live speed at most every 500ms and smooths toward the latest sample", () => {
		vi.useFakeTimers();
		try {
			const base = Date.now();
			vi.setSystemTime(base);
			hostStreaming = true;
			const streamingAt = (at: number, value: number) =>
				makeSnapshot({
					sampledAt: at,
					phase: "text",
					call: makeCall({ status: "streaming", recentTokensPerSecond: value, estimated: true, endedAt: null }),
					turn: makeTurn({ status: "running", endedAt: null, modelCalls: 1, outputTokens: 300, estimated: true }),
				});
			snapshot = streamingAt(base, 100);
			const { rerender } = render(<TurnSpeedCard />);
			expect(screen.getByText("≈100 tok/s")).toBeTruthy();

			snapshot = streamingAt(base + 250, 200);
			act(() => {
				vi.advanceTimersByTime(250);
				rerender(<TurnSpeedCard />);
			});
			// 还没到 500ms 刷新点，读数不跟着 250ms 的宿主采样跳。
			expect(screen.getByText("≈100 tok/s")).toBeTruthy();

			act(() => {
				vi.advanceTimersByTime(250);
			});
			expect(screen.getByText("≈140 tok/s")).toBeTruthy();

			act(() => {
				vi.advanceTimersByTime(500);
			});
			expect(screen.getByText("≈164 tok/s")).toBeTruthy();

			// 轮次结束立刻回到宿主给的结算值，不再停留在平滑中间值。
			hostStreaming = false;
			snapshot = makeSnapshot({
				sampledAt: base + 1000,
				phase: "idle",
				call: makeCall({ status: "done", endedAt: base + 950 }),
				turn: makeTurn({ endedAt: base + 950, tokensPerSecond: 150 }),
			});
			act(() => rerender(<TurnSpeedCard />));
			expect(screen.getByText("150 tok/s")).toBeTruthy();
		} finally {
			vi.useRealTimers();
		}
	});

	it("stops claiming a live phase when the host stopped pushing readings", () => {
		// 用户切去看别的会话时回复在后台跑完：宿主那边这条读数就停在「已发出请求」，
		// 胶囊不能把「等待首字」永远钉在屏幕上。
		snapshot = makeSnapshot({
			sampledAt: Date.now() - 10 * 60_000,
			phase: "waiting",
			call: makeCall({
				status: "streaming",
				firstTokenAt: null,
				lastTokenAt: null,
				endedAt: null,
				outputTokens: 0,
				tokensPerSecond: null,
				usage: null,
			}),
			turn: makeTurn({ status: "running", endedAt: null, outputTokens: 0, tokensPerSecond: null }),
		});
		render(<TurnSpeedCard />);
		expect(capsule().textContent).toBe("—");
		// 尚未产出 token 时不渲染 token 槽位，避免在等待首字时预留一段空白宽度。
		expect(capsule().children.length).toBe(2);
		expect(capsule().title).toContain("No live reading");
		expect(capsule().textContent).not.toContain("Waiting");
	});

	it("stops saying it is running tools once the host reports nothing is running", () => {
		// 宿主漏了 turn.completed：turn.status 仍是 running、phase 是 between-calls，
		// 但会话早就结束了。这一行不能继续说「正在执行工具」。
		hostStreaming = false;
		snapshot = makeSnapshot({
			sampledAt: Date.now(),
			phase: "between-calls",
			call: makeCall({ status: "done", endedAt: 5_000 }),
			turn: makeTurn({ status: "running", endedAt: null }),
		});
		render(<TurnSpeedCard />);
		expect(screen.getByText("113 tok/s")).toBeTruthy();
		expect(capsule().title).not.toContain("Running tools");
	});

	it("keeps this turn's trend after the turn ends", async () => {
		const base = Date.now();
		hostStreaming = true;
		const streamingAt = (at: number, value: number) =>
			makeSnapshot({
				sampledAt: at,
				phase: "text",
				call: makeCall({
					status: "streaming",
					recentTokensPerSecond: value,
					estimated: true,
					endedAt: null,
					usage: null,
				}),
				turn: makeTurn({ status: "running", endedAt: null }),
			});
		snapshot = streamingAt(base, 80);
		const { rerender } = render(<TurnSpeedCard />);
		for (const [at, value] of [
			[base + 250, 95],
			[base + 500, 120],
		] as const) {
			snapshot = streamingAt(at, value);
			act(() => rerender(<TurnSpeedCard />));
		}

		// 轮次结束：宿主不再推快照，卡片也会重挂。走势图必须还能画出这一轮的曲线。
		hostStreaming = false;
		snapshot = makeSnapshot({
			sampledAt: base + 750,
			phase: "idle",
			call: makeCall({ status: "done", endedAt: base + 700 }),
			turn: makeTurn({ endedAt: base + 700 }),
		});
		act(() => rerender(<TurnSpeedCard />));
		const dialog = await openDetails();

		expect(
			screen
				.getByRole("img", { name: "Live speed during this turn" })
				.querySelector("polyline")
				?.getAttribute("points")
				?.split(" "),
		).toHaveLength(3);
		expect(dialog.textContent).toContain("Turn completed");
	});

	it("falls back to the estimated output when the provider reported no usage", async () => {
		snapshot = makeSnapshot({ call: makeCall({ usage: null, estimated: true, outputTokens: 480 }), turn: makeTurn() });
		render(<TurnSpeedCard />);
		const dialog = await openDetails();
		// 输入 / 缓存仍然未知（—），但输出 token 不能也是空的。
		expect(dialog.textContent).toContain("Cache read—");
		expect(dialog.textContent).toContain("≈480");
	});

	it("settles on the final numbers once the session ends instead of showing dashes", async () => {
		// 宿主漏了 turn 终态：turn.status 仍是 running，但会话已经结束。
		// 胶囊必须给出这一轮最终的读数，不能停在「—」。
		hostStreaming = false;
		snapshot = makeSnapshot({
			sampledAt: Date.now(),
			phase: "between-calls",
			call: makeCall({ status: "done", endedAt: 6_000, tokensPerSecond: 95 }),
			turn: makeTurn({ status: "running", endedAt: null, tokensPerSecond: 88, outputTokens: 118 }),
		});
		render(<TurnSpeedCard />);

		expect(screen.queryByText("No live reading")).toBeNull();
		expect(screen.getByText("88.0 tok/s")).toBeTruthy();
		expect(screen.getByText("118")).toBeTruthy();
		expect(capsule().title).toContain("118 tok");

		const dialog = await openDetails();
		expect(dialog.textContent).toContain("Turn ended");
		// 详情页的大号读数同样是这一轮的结算值。
		expect(dialog.textContent).toContain("88.0");
	});

	it("settles on the turn average with real tokens after the turn completes", () => {
		snapshot = makeSnapshot({ turn: makeTurn() });
		render(<TurnSpeedCard />);
		expect(screen.getByText("113 tok/s")).toBeTruthy();
		expect(screen.getByText("900")).toBeTruthy();
		expect(capsule().title).toContain("Turn completed");
		expect(screen.queryByText("Idle")).toBeNull();
	});

	it("stays hidden without metrics or before any generation", () => {
		snapshot = makeSnapshot({ supported: false, call: null });
		const { container, rerender } = render(<TurnSpeedCard />);
		expect(container.textContent).toBe("");
		snapshot = makeSnapshot({ call: null });
		rerender(<TurnSpeedCard />);
		expect(container.textContent).toBe("");
	});

	it("opens a floating details popover with the turn summary, usage and model", async () => {
		snapshot = makeSnapshot({ turn: makeTurn() });
		const { container } = render(<TurnSpeedCard />);
		const dialog = await openDetails();
		expect(dialog.textContent).toContain("Reply details");
		expect(dialog.textContent).toContain("Turn completed");
		expect(dialog.textContent).toContain("Average of this turn");
		expect(dialog.textContent).toContain("First-token latency400 ms");
		expect(dialog.textContent).toContain("Model calls this turn2");
		expect(dialog.textContent).toContain("Cache read1,500");
		expect(dialog.textContent).toContain("Model: claude-opus-5-5");
		// 没有走势数据时保留占位，布局不因数据到来而变化。
		expect(dialog.textContent).toContain("Shows up while the model is generating");
		// 浮层靠上展开，不再以居中模态遮住对话。
		expect(dialog.getAttribute("style")).toContain("width: 600px");
		expect(container.querySelector('[data-speed-capsule][aria-expanded="true"]')).toBeTruthy();
	});

	it("closes the details popover when the capsule is clicked again and reopens on Speed", async () => {
		snapshot = makeSnapshot({ turn: makeTurn() });
		render(<TurnSpeedCard />);
		const dialog = await openDetails();
		await userEvent.click(within(dialog).getByRole("tab", { name: "Sources 0" }));
		expect(screen.getByRole("tab", { name: "Sources 0" }).getAttribute("aria-selected")).toBe("true");
		expect(capsule().getAttribute("aria-expanded")).toBe("true");

		await userEvent.click(capsule());
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(capsule().getAttribute("aria-expanded")).toBe("false");

		const reopened = await openDetails();
		expect(reopened).toBeTruthy();
		expect(screen.getByRole("tab", { name: "Speed" }).getAttribute("aria-selected")).toBe("true");
	});

	it("keeps the usage section in place with dashes before the provider reports usage", async () => {
		snapshot = makeSnapshot({ call: makeCall({ usage: null, estimated: true }), turn: makeTurn() });
		render(<TurnSpeedCard />);
		const dialog = await openDetails();
		expect(dialog.textContent).toContain("Token usage of the last call");
		expect(dialog.textContent).toContain("Cache read—");
	});

	it("draws the live speed trend in the popover while generating", async () => {
		hostStreaming = true;
		// 采样时刻必须是「刚刚」，否则会被当成停更快照（宿主停推）。
		const base = Date.now();
		const streaming = (sampledAt: number, value: number) =>
			makeSnapshot({
				sampledAt,
				phase: "text",
				call: makeCall({
					status: "streaming",
					recentTokensPerSecond: value,
					estimated: true,
					endedAt: null,
					usage: null,
				}),
				turn: makeTurn({ status: "running", endedAt: null }),
			});
		snapshot = streaming(base, 80);
		const { rerender } = render(<TurnSpeedCard />);
		for (const [at, value] of [
			[base + 250, 95],
			[base + 500, 120],
		] as const) {
			snapshot = streaming(at, value);
			act(() => rerender(<TurnSpeedCard />));
		}
		const dialog = await openDetails();

		expect(dialog.textContent).toContain("Live speed · last 2 seconds");
		expect(
			screen
				.getByRole("img", { name: "Live speed during this turn" })
				.querySelector("polyline")
				?.getAttribute("points")
				?.split(" "),
		).toHaveLength(3);
	});
});

describe("reply HUD card: sources in the details popover", () => {
	const reply = (text: string): ConversationMessage[] => [
		{ id: "u1", role: "user", text: "Compare the two libraries." },
		{ id: "a1", role: "assistant", text },
	];

	it("keeps cited links and fetched pages out of the collapsed capsule, then opens them in the browser", async () => {
		snapshot = makeSnapshot();
		messages = reply("See [React docs](https://react.dev/learn) and https://www.vuejs.org/guide.");
		fetchedPagesStore.handle({
			type: "tool-call-start",
			toolCallId: "t1",
			toolName: "web_fetch",
			args: { url: "https://svelte.dev/docs" },
		});
		const { container } = render(<TurnSpeedCard />);
		expect(capsule().textContent).not.toContain("react.dev");
		expect(capsule().textContent).not.toContain("vuejs.org");

		const dialog = await openDetails();
		await userEvent.click(within(dialog).getByRole("tab", { name: "Sources 3" }));
		const rows = within(dialog).getAllByRole("button", { name: /react\.dev|vuejs\.org|svelte\.dev/ });
		expect(rows.length).toBeGreaterThanOrEqual(3);
		expect(dialog.textContent).toContain("React docs");
		expect(dialog.textContent).toContain("Cited");
		expect(dialog.textContent).toContain("Opened by tool");

		await userEvent.click(within(dialog).getByText("React docs"));
		expect(openExternal).toHaveBeenCalledWith("https://react.dev/learn");
		await act(async () => {
			await Promise.resolve();
		});
		expect(container.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,iVBORw0KGgo=");
	});

	it("opens the sources tab with titles, origins and a Markdown copy", async () => {
		snapshot = makeSnapshot();
		messages = reply("Per [React docs](https://react.dev/learn).");
		fetchedPagesStore.handle({
			type: "tool-call-start",
			toolCallId: "t2",
			toolName: "web_fetch",
			args: { url: "https://svelte.dev/docs" },
		});
		const writeText = vi.fn(async (_text: string) => {});
		Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
		render(<TurnSpeedCard />);

		const dialog = await openDetails();
		await userEvent.click(screen.getByRole("tab", { name: "Sources 2" }));
		expect(screen.getByRole("tab", { name: "Sources 2" }).getAttribute("aria-selected")).toBe("true");
		expect(dialog.textContent).toContain("React docs");
		expect(dialog.textContent).toContain("Cited");
		expect(dialog.textContent).toContain("Opened by tool");

		await userEvent.click(screen.getByRole("button", { name: "Copy as Markdown" }));
		expect(writeText).toHaveBeenCalledWith(
			"1. [React docs](https://react.dev/learn)\n2. [svelte.dev](https://svelte.dev/docs)",
		);
		expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();

		await userEvent.click(screen.getByRole("tab", { name: "Speed" }));
		expect(dialog.textContent).toContain("First-token latency");
	});

	it("lists all sources in the details popover without widening the capsule", async () => {
		snapshot = makeSnapshot();
		messages = reply(
			"See https://www.react.dev/a, https://vuejs.org/b, https://svelte.dev/c and https://react.dev/d.",
		);
		fetchedPagesStore.handle({
			type: "tool-call-start",
			toolCallId: "t4",
			toolName: "web_fetch",
			args: { url: "https://solidjs.com" },
		});
		render(<TurnSpeedCard />);
		expect(capsule().textContent).toBe("120 tok/s480");

		const dialog = await openDetails();
		await userEvent.click(screen.getByRole("tab", { name: "Sources 5" }));
		expect(dialog.textContent).toContain("5 sources from the latest reply");
		expect(dialog.textContent).toContain("vuejs.org");
		expect(dialog.textContent).toContain("solidjs.com");
	});

	it("shows the empty-sources state in the popover and drops pages whose fetch failed", async () => {
		snapshot = makeSnapshot();
		messages = reply("No links here, only `https://example.com/in-code`.");
		fetchedPagesStore.handle({
			type: "tool-call-start",
			toolCallId: "t3",
			toolName: "web_fetch",
			args: { url: "https://down.example" },
		});
		fetchedPagesStore.handle({ type: "tool-call-end", toolCallId: "t3", toolName: "web_fetch", isError: true });
		render(<TurnSpeedCard />);
		const dialog = await openDetails();
		await userEvent.click(screen.getByRole("tab", { name: "Sources 0" }));
		expect(dialog.textContent).toContain("This reply has no linked or fetched pages.");
	});

	it("only subscribes to sources while the popover is open, including during generation", async () => {
		hostStreaming = true;
		snapshot = makeSnapshot({
			sampledAt: Date.now(),
			phase: "text",
			call: makeCall({ status: "streaming", recentTokensPerSecond: 80, estimated: true, endedAt: null }),
			turn: makeTurn({ status: "running", endedAt: null }),
		});
		messages = reply("See [React docs](https://react.dev/learn).");
		const first = render(<TurnSpeedCard />);
		expect(conversationHookCalls.count).toBe(0);

		const dialog = await openDetails();
		await userEvent.click(within(dialog).getByRole("tab", { name: "Sources 1" }));
		expect(dialog.textContent).toContain("React docs");
		first.unmount();

		hostStreaming = false;
		snapshot = makeSnapshot({
			sampledAt: Date.now(),
			phase: "idle",
			call: makeCall({ status: "done", endedAt: Date.now() }),
			turn: makeTurn({ endedAt: Date.now() }),
		});
		conversationHookCalls.count = 0;
		render(<TurnSpeedCard />);
		// 结束后收起态也不挂来源订阅（来源只在详情浮层里）。
		expect(conversationHookCalls.count).toBe(0);
	});
});