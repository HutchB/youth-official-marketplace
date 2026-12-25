import type { ConversationMessage, GenerationMetricsSnapshot, PluginContext } from "@vetta-org/plugin-sdk";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { makeCall, makeSnapshot, makeTurn } from "./metrics-fixtures";

let snapshot: GenerationMetricsSnapshot = makeSnapshot();
let messages: ConversationMessage[] = [];
/** 宿主会话是否还在跑；停更判定拿它做权威信号。 */
let hostStreaming = false;

// 读数由宿主算好（`useGenerationMetrics`），插件只展示，所以 mock 的是宿主 hook。
vi.mock("@vetta-org/plugin-sdk", () => ({
	useGenerationMetrics: () => snapshot,
	useConversationMessages: () => messages,
	useActiveConversation: () => ({ id: "s1", cwd: null, sessionPath: null, model: null, isStreaming: hostStreaming }),
	useTranslation: () => ({
		locale: "en",
		t: (key: string, params?: Record<string, string | number>) =>
			((en as Record<string, string>)[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => String(params?.[name] ?? "")),
	}),
}));

/**
 * 宿主设计系统（`@vetta-org/ui`）是 tooling 仓库的链接包，它自己的 node_modules 里还有一份
 * React；测试环境去不掉这个重复实例，Radix 的 Dialog 会报 `Invalid hook call`。被测的是
 * 「卡片与对话框里渲染了什么」，不是宿主弹层的焦点与遮罩，所以换成保持相同 role 的纯 DOM
 * 实现（与 web-access 的宿主外壳 mock 同一做法）。运行期不存在重复实例：这些包都由宿主提供。
 */
vi.mock("@vetta-org/ui", async () => {
	const React = await import("react");
	type AnyProps = Record<string, unknown> & { children?: React.ReactNode };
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
	return {
		Button,
		ButtonGroup: box("div"),
		ButtonGroupItem,
		Dialog,
		DialogContent,
		DialogHeader: box("div"),
		DialogTitle: box("h2"),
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
		return { ok: true, status: 200, statusText: "OK", headers: { "Content-Type": "text/html" }, body: '<link rel="icon" href="/icon.png">' };
	}
	if (request.url === "https://react.dev/icon.png") {
		return { ok: true, status: 200, statusText: "OK", headers: { "content-type": "image/png" }, body: "iVBORw0KGgo=" };
	}
	throw new Error("offline");
});
setPluginContext({ ui: { openExternal }, network: { request: networkRequest } } as unknown as PluginContext);

afterEach(() => {
	cleanup();
	messages = [];
	hostStreaming = false;
	clearSpeedHistory();
	openExternal.mockClear();
	clearFaviconCache();
	fetchedPagesStore.handle({ type: "message-added", message: { id: "reset", role: "user", text: "" } });
});

fetchedPagesStore.handle({ type: "conversation-changed", conversation: { id: "s1" } as never });

describe("reply HUD card: speed row", () => {
	it("shows the live speed and phase while the turn is generating", () => {
		hostStreaming = true;
		snapshot = makeSnapshot({
			sampledAt: Date.now(),
			phase: "text",
			call: makeCall({ status: "streaming", recentTokensPerSecond: 123, estimated: true, endedAt: null }),
			turn: makeTurn({ status: "running", endedAt: null, modelCalls: 1, outputTokens: 300, estimated: true }),
		});
		render(<TurnSpeedCard />);
		expect(screen.getByText("≈123 tok/s")).toBeTruthy();
		expect(screen.getByText("Writing the reply")).toBeTruthy();
		expect(screen.getByRole("button").textContent).toContain("first token 400 ms · ≈300 output tokens");
	});

	it("stops claiming a live phase when the host stopped pushing readings", () => {
		// 用户切去看别的会话时回复在后台跑完：宿主那边这条读数就停在「已发出请求」，
		// 这一行不能把「等待首字」永远钉在屏幕上。
		snapshot = makeSnapshot({
			sampledAt: Date.now() - 10 * 60_000,
			phase: "waiting",
			call: makeCall({ status: "streaming", firstTokenAt: null, lastTokenAt: null, endedAt: null, outputTokens: 0, tokensPerSecond: null, usage: null }),
			turn: makeTurn({ status: "running", endedAt: null, outputTokens: 0, tokensPerSecond: null }),
		});
		render(<TurnSpeedCard />);
		expect(screen.queryByText("Waiting for first token")).toBeNull();
		expect(screen.getByText("No live reading")).toBeTruthy();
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
		expect(screen.queryByText("Running tools")).toBeNull();
		expect(screen.getByText("113 tok/s")).toBeTruthy();
	});

	it("keeps this turn's trend after the turn ends", async () => {
		const base = Date.now();
		hostStreaming = true;
		const streamingAt = (at: number, value: number) =>
			makeSnapshot({
				sampledAt: at,
				phase: "text",
				call: makeCall({ status: "streaming", recentTokensPerSecond: value, estimated: true, endedAt: null, usage: null }),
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
		await userEvent.click(screen.getByRole("button", { name: /113 tok\/s/ }));

		const dialog = await screen.findByRole("dialog");
		expect(
			screen.getByRole("img", { name: "Live speed during this turn" }).querySelector("polyline")?.getAttribute("points")?.split(" "),
		).toHaveLength(3);
		expect(dialog.textContent).toContain("Turn completed");
	});

	it("falls back to the estimated output when the provider reported no usage", async () => {
		snapshot = makeSnapshot({ call: makeCall({ usage: null, estimated: true, outputTokens: 480 }), turn: makeTurn() });
		render(<TurnSpeedCard />);
		await userEvent.click(screen.getByRole("button", { name: /113 tok\/s/ }));
		const dialog = await screen.findByRole("dialog");
		// 输入 / 缓存仍然未知（—），但输出 token 不能也是空的。
		expect(dialog.textContent).toContain("Cache read—");
		expect(dialog.textContent).toContain("≈480");
	});

	it("settles on the final numbers once the session ends instead of showing dashes", async () => {
		// 宿主漏了 turn 终态：turn.status 仍是 running，但会话已经结束。
		// 这一行必须给出这一轮最终的读数，不能停在「— 读数已停更」。
		hostStreaming = false;
		snapshot = makeSnapshot({
			sampledAt: Date.now(),
			phase: "between-calls",
			call: makeCall({ status: "done", endedAt: 6_000, tokensPerSecond: 95 }),
			turn: makeTurn({ status: "running", endedAt: null, tokensPerSecond: 88, outputTokens: 118 }),
		});
		render(<TurnSpeedCard />);

		expect(screen.queryByText("No live reading")).toBeNull();
		expect(screen.queryByText("Running tools")).toBeNull();
		expect(screen.getByText("88.0 tok/s")).toBeTruthy();
		expect(screen.getByRole("button").textContent).toContain("118 output tokens");

		await userEvent.click(screen.getByRole("button", { name: /88\.0 tok\/s/ }));
		const dialog = await screen.findByRole("dialog");
		expect(dialog.textContent).toContain("Turn ended");
		// 详情页的大号读数同样是这一轮的结算值。
		expect(dialog.textContent).toContain("88.0");
	});

	it("settles on the turn average with real tokens after the turn completes", () => {
		snapshot = makeSnapshot({ turn: makeTurn() });
		render(<TurnSpeedCard />);
		expect(screen.getByText("113 tok/s")).toBeTruthy();
		expect(screen.getByRole("button").textContent).toContain("900 output tokens · 2 model calls · claude-opus-5-5");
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

	it("opens a details dialog with the turn summary, usage and model", async () => {
		snapshot = makeSnapshot({ turn: makeTurn() });
		render(<TurnSpeedCard />);
		await userEvent.click(screen.getByRole("button", { name: /113 tok\/s/ }));

		const dialog = await screen.findByRole("dialog");
		expect(dialog.textContent).toContain("Reply details");
		expect(dialog.textContent).toContain("Turn completed");
		expect(dialog.textContent).toContain("Average of this turn");
		expect(dialog.textContent).toContain("First-token latency400 ms");
		expect(dialog.textContent).toContain("Model calls this turn2");
		expect(dialog.textContent).toContain("Cache read1,500");
		expect(dialog.textContent).toContain("Model: claude-opus-5-5");
		// 没有走势数据时保留占位，布局不因数据到来而变化。
		expect(dialog.textContent).toContain("Shows up while the model is generating");
	});

	it("keeps the usage section in place with dashes before the provider reports usage", async () => {
		snapshot = makeSnapshot({ call: makeCall({ usage: null, estimated: true }), turn: makeTurn() });
		render(<TurnSpeedCard />);
		await userEvent.click(screen.getByRole("button", { name: /113 tok\/s/ }));
		const dialog = await screen.findByRole("dialog");
		expect(dialog.textContent).toContain("Token usage of the last call");
		expect(dialog.textContent).toContain("Cache read—");
	});

	it("draws the live speed trend in the dialog while generating", async () => {
		hostStreaming = true;
		// 采样时刻必须是「刚刚」，否则会被当成停更快照（宿主停推）。
		const base = Date.now();
		const streaming = (sampledAt: number, value: number) =>
			makeSnapshot({
				sampledAt,
				phase: "text",
				call: makeCall({ status: "streaming", recentTokensPerSecond: value, estimated: true, endedAt: null, usage: null }),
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
		await userEvent.click(screen.getByRole("button", { name: /≈120 tok\/s/ }));

		const dialog = await screen.findByRole("dialog");
		expect(dialog.textContent).toContain("Live speed · last 2 seconds");
		expect(
			screen.getByRole("img", { name: "Live speed during this turn" }).querySelector("polyline")?.getAttribute("points")?.split(" "),
		).toHaveLength(3);
	});
});

describe("reply HUD card: sources row", () => {
	const reply = (text: string): ConversationMessage[] => [
		{ id: "u1", role: "user", text: "Compare the two libraries." },
		{ id: "a1", role: "assistant", text },
	];

	it("lists cited links and pages the tools opened as domain chips that open in the browser", async () => {
		snapshot = makeSnapshot({ supported: false, call: null });
		messages = reply("See [React docs](https://react.dev/learn) and https://www.vuejs.org/guide.");
		fetchedPagesStore.handle({ type: "tool-call-start", toolCallId: "t1", toolName: "web_fetch", args: { url: "https://svelte.dev/docs" } });
		render(<TurnSpeedCard />);

		expect(screen.getByRole("button", { name: "react.dev" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "vuejs.org" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "svelte.dev" })).toBeTruthy();
		await userEvent.click(screen.getByRole("button", { name: "react.dev" }));
		expect(openExternal).toHaveBeenCalledWith("https://react.dev/learn");
	});

	it("opens the sources tab with titles, origins and a Markdown copy", async () => {
		snapshot = makeSnapshot();
		messages = reply("Per [React docs](https://react.dev/learn).");
		fetchedPagesStore.handle({ type: "tool-call-start", toolCallId: "t2", toolName: "web_fetch", args: { url: "https://svelte.dev/docs" } });
		const writeText = vi.fn(async (_text: string) => {});
		Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
		render(<TurnSpeedCard />);

		await userEvent.click(screen.getByRole("button", { name: "All 2 sources" }));
		const dialog = await screen.findByRole("dialog");
		expect(screen.getByRole("tab", { name: "Sources 2" }).getAttribute("aria-selected")).toBe("true");
		expect(dialog.textContent).toContain("React docs");
		expect(dialog.textContent).toContain("Cited");
		expect(dialog.textContent).toContain("Opened by tool");

		await userEvent.click(screen.getByRole("button", { name: "Copy as Markdown" }));
		expect(writeText).toHaveBeenCalledWith("1. [React docs](https://react.dev/learn)\n2. [svelte.dev](https://svelte.dev/docs)");
		expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();

		await userEvent.click(screen.getByRole("tab", { name: "Speed" }));
		expect(dialog.textContent).toContain("First-token latency");
	});

	it("collapses more than three sources into the sites' own icons and a summary that opens the sources tab", async () => {
		snapshot = makeSnapshot({ supported: false, call: null });
		messages = reply("See https://www.react.dev/a, https://vuejs.org/b, https://svelte.dev/c and https://react.dev/d.");
		fetchedPagesStore.handle({ type: "tool-call-start", toolCallId: "t4", toolName: "web_fetch", args: { url: "https://solidjs.com" } });
		const { container } = render(<TurnSpeedCard />);

		expect(screen.queryByText("vuejs.org")).toBeNull();
		// 同一站点只出一个图标，最多叠 3 个；react.dev 用它自己声明的图标，取不到的显示首字母。
		expect(screen.getAllByRole("button", { name: /^(react\.dev|vuejs\.org|svelte\.dev)$/ })).toHaveLength(3);
		await screen.findByText("v");
		expect(container.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,iVBORw0KGgo=");

		await userEvent.click(screen.getByRole("button", { name: "vuejs.org" }));
		expect(openExternal).toHaveBeenCalledWith("https://vuejs.org/b");

		await userEvent.click(screen.getByRole("button", { name: "react.dev and 5 sources in total" }));
		await screen.findByRole("dialog");
		expect(screen.getByRole("tab", { name: "Sources 5" }).getAttribute("aria-selected")).toBe("true");
	});

	it("hides the row when the reply has no sources and drops pages whose fetch failed", () => {
		snapshot = makeSnapshot({ supported: false, call: null });
		messages = reply("No links here, only `https://example.com/in-code`.");
		fetchedPagesStore.handle({ type: "tool-call-start", toolCallId: "t3", toolName: "web_fetch", args: { url: "https://down.example" } });
		fetchedPagesStore.handle({ type: "tool-call-end", toolCallId: "t3", toolName: "web_fetch", isError: true });
		const { container } = render(<TurnSpeedCard />);
		expect(container.textContent).toBe("");
	});
});
