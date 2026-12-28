import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ConversationMessage, ConversationState, PluginAiCompleteRequest, PluginAiStreamOptions } from "@vetta-org/plugin-sdk";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { SideChatPanel } from "../features/side-chat/components/side-chat-panel";
import { SideChatStore, type SideChatHost } from "../features/side-chat/services/side-chat-store";
import type { SideChatDeps } from "../shared/state/side-chat-deps";

function translate(key: string, params?: Record<string, string | number>): string {
	const text = (en as Record<string, string>)[key];
	if (text === undefined) throw new Error(`Missing locale key: ${key}`);
	return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ""));
}

const conversation: { current: ConversationState } = {
	current: { id: "run-1", cwd: "/code/app", sessionPath: "/sessions/a.jsonl", model: null, isStreaming: true },
};
const activityTab: {
	current: { cwd: string; active: boolean; pendingQuestion?: string; consumePendingQuestion?: () => void };
} = {
	current: { cwd: "/code/app", active: true },
};

vi.mock("@vetta-org/plugin-sdk", () => ({
	useTranslation: () => ({ locale: "en", t: translate }),
	useActiveConversation: () => conversation.current,
	useActivityTab: () => activityTab.current,
	ModelPicker: ({ ariaLabel }: { ariaLabel?: string }) => <button type="button" aria-label={ariaLabel} />,
}));

// Stands in for the host's chat renderer; records what the panel hands it.
vi.mock("@vetta-org/theme-ui/plugin-ui", () => ({
	Markdown: ({ text, isStreamingTail }: { text: string; isStreamingTail?: boolean }) => (
		<div data-testid="markdown-text" data-streaming={isStreamingTail ? "true" : "false"}>
			{text}
		</div>
	),
}));

// 宿主 UI 包（.tooling 里的 junction）自带一份 React，与测试这一份不是同一实例，
// 真实组件一进 DOM 就 `useMemo` 读 null。面板测试关心行为，所以设计系统换成最薄的替身。
vi.mock("@vetta-org/ui", async () => {
	const React = await import("react");
	const el = (tag: string) =>
		React.forwardRef<HTMLElement, Record<string, unknown>>((props, ref) => {
			const { children, className, ...rest } = props as { children?: React.ReactNode; className?: string };
			return React.createElement(tag, { ...rest, ref, className: typeof className === "string" ? className : undefined }, children);
		});
	const box = el("div");
	const button = el("button");
	return {
		cn: (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(" "),
		Button: button,
		ButtonGroup: box,
		ButtonGroupItem: button,
		Popover: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
		PopoverTrigger: el("span"),
		PopoverContent: box,
		DropdownMenu: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
		DropdownMenuTrigger: el("span"),
		DropdownMenuContent: box,
		DropdownMenuLabel: box,
		DropdownMenuRadioGroup: box,
		DropdownMenuRadioItem: button,
		Spin: () => React.createElement("span", { "data-testid": "spin" }),
	};
});

beforeAll(() => {
	Element.prototype.scrollIntoView ??= () => {};
	Element.prototype.hasPointerCapture ??= () => false;
	Element.prototype.setPointerCapture ??= () => {};
	Element.prototype.releasePointerCapture ??= () => {};
	// The host bubble positions its arrow with Radix, which measures through ResizeObserver.
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});

afterEach(cleanup);

type StreamImpl = (request: PluginAiCompleteRequest, options: PluginAiStreamOptions) => Promise<{ modelKey: string; text: string; stopReason: "stop"; usage: { inputTokens: number; outputTokens: number; totalTokens: number } }>;

function reply(text: string) {
	return { modelKey: "acme/fast", text, stopReason: "stop" as const, usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } };
}

async function setup(stream: StreamImpl, mainMessages: ConversationMessage[] = []) {
	const files = new Map<string, string>();
	const host = {
		stream: vi.fn(stream),
		getMainMessages: () => mainMessages,
		storage: {
			readFile: vi.fn(async (path: string) => files.get(path) ?? null),
			writeFile: vi.fn(async (path: string, data: string) => {
				files.set(path, data);
			}),
		},
		notify: vi.fn(),
		insertText: vi.fn(),
		t: translate,
	} satisfies SideChatHost;
	const store = new SideChatStore(host);
	await store.load();
	const deps: SideChatDeps = { store, copy: vi.fn(async () => true) };
	render(<SideChatPanel deps={deps} />);
	return { host, store, files, user: userEvent.setup() };
}

describe("SideChatPanel", () => {
	it("answers a suggested question from the main conversation and hands the answer back", async () => {
		let release: () => void = () => {};
		const { host, files, user } = await setup(
			async (_request, options) => {
				options.onTextDelta?.({ delta: "It is", text: "It is" });
				await new Promise<void>((resolve) => {
					release = resolve;
				});
				return reply("It is **refactoring** the parser.");
			},
			[
				{ id: "1", role: "user", text: "Clean up the parser" },
				{ id: "2", role: "assistant", text: "Refactoring the parser now", toolNames: ["read"] },
			],
		);

		expect(screen.getByText(en["status.running"])).toBeTruthy();
		await user.click(screen.getByRole("button", { name: en["suggest.status"] }));

		expect(screen.getByText(en["suggest.status"])).toBeTruthy();
		// Streamdown wraps streamed words in their own spans, so match on the thread text.
		await waitFor(() => expect(screen.getByTestId("markdown-text").textContent).toBe("It is"));
		expect(screen.getByTestId("markdown-text").dataset.streaming).toBe("true");
		expect(screen.getByRole("button", { name: en["composer.stop"] })).toBeTruthy();

		const request = host.stream.mock.calls[0]?.[0];
		expect(request?.prompt).toContain("Refactoring the parser now");
		expect(request?.prompt).toContain("tools used: read");
		expect(request?.maxTokens).toBeGreaterThan(0);

		await act(async () => release());
		// 本地渲染器解析 Markdown，DOM 文本里不含 `**`；交给输入框的仍是原文（下一条断言）。
		await waitFor(() => expect(screen.getByTestId("markdown-text").textContent).toBe("It is refactoring the parser."));
		expect(screen.getByTestId("markdown-text").dataset.streaming).toBe("false");
		expect(screen.getByRole("button", { name: en["composer.send"] })).toBeTruthy();

		await user.click(screen.getByRole("button", { name: en["reply.toMain"] }));
		expect(host.insertText).toHaveBeenCalledWith("It is **refactoring** the parser.");

		await waitFor(() => expect(files.get("threads.json")).toContain("refactoring"));
	});

	it("stops a reply on request and can ask again", async () => {
		const { host, user } = await setup(
			(_request, options) =>
				new Promise((_resolve, reject) => {
					options.signal?.addEventListener("abort", () => reject(new Error("aborted")));
				}),
		);

		await user.type(screen.getByRole("textbox", { name: en["composer.label"] }), "What changed?{Enter}");
		await user.click(await screen.findByRole("button", { name: en["composer.stop"] }));
		expect(await screen.findByText(en["reply.stopped"])).toBeTruthy();
		expect(host.notify).not.toHaveBeenCalled();

		host.stream.mockImplementation(async () => reply("Only the tests."));
		await user.click(screen.getByRole("button", { name: en["reply.retry"] }));
		await waitFor(() => expect(screen.getByRole("log").textContent).toContain("Only the tests."));
		expect(screen.getAllByText("What changed?")).toHaveLength(1);
	});

	it("reports a failed reply and keeps the question", async () => {
		const failure = new Error("No credentials for acme");
		const { host, user } = await setup(async () => {
			throw failure;
		});

		await user.type(screen.getByRole("textbox", { name: en["composer.label"] }), "Is it done?{Enter}");
		expect(await screen.findByText(en["reply.failed"])).toBeTruthy();
		expect(screen.getByText("No credentials for acme")).toBeTruthy();
		expect(host.notify).toHaveBeenCalledWith({ message: en["error.reply"], error: failure });
		expect(screen.getByText("Is it done?")).toBeTruthy();
	});

	it("clears the thread only after the user confirms", async () => {
		const { files, user } = await setup(async () => reply("Nearly done."));
		await user.type(screen.getByRole("textbox", { name: en["composer.label"] }), "Status?{Enter}");
		await waitFor(() => expect(screen.getByRole("log").textContent).toContain("Nearly done."));

		await user.click(screen.getByRole("button", { name: en["settings.clear"] }));
		await user.click(await screen.findByRole("button", { name: en["clear.cancel"] }));
		expect(screen.getByText("Status?")).toBeTruthy();

		await user.click(screen.getByRole("button", { name: en["settings.clear"] }));
		await user.click(await screen.findByRole("button", { name: en["clear.confirm"] }));
		expect(screen.queryByText("Status?")).toBeNull();
		expect(screen.getByText(en["empty.title"])).toBeTruthy();
		await waitFor(() => expect(files.get("threads.json")).toBe("{}"));
	});

	it("asks the user to open a conversation when there is none", async () => {
		const previous = conversation.current;
		conversation.current = { id: null, cwd: null, sessionPath: null, model: null, isStreaming: false };
		try {
			await setup(async () => reply("unused"));
			expect(screen.getByText(en["noConversation.title"])).toBeTruthy();
			expect(screen.queryByRole("textbox")).toBeNull();
		} finally {
			conversation.current = previous;
		}
	});

	it("auto-sends a pending question handed over by the host and consumes it once", async () => {
		const previous = activityTab.current;
		const consumePendingQuestion = vi.fn(() => {
			activityTab.current = { cwd: "/code/app", active: true };
		});
		activityTab.current = {
			cwd: "/code/app",
			active: true,
			pendingQuestion: "What changed in the parser?",
			consumePendingQuestion,
		};
		try {
			const { host } = await setup(async () => reply("Only the streaming path."));
			await waitFor(() => expect(host.stream).toHaveBeenCalled());
			expect(consumePendingQuestion).toHaveBeenCalledTimes(1);
			expect(host.stream.mock.calls[0]?.[0]?.prompt).toContain("What changed in the parser?");
		} finally {
			activityTab.current = previous;
		}
	});
});
