/**
 * 锚点与出口。
 *
 * 钉住两件事：仪表板只画在本轮最后一张画布卡上（前一张退成一行），
 * 以及「定位」的返回值必须如实反映有没有页面在收——不能点完就当成功。
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@vetta-org/plugin-sdk", () => ({
	useActiveConversation: () => ({ id: "conv-1" }),
	useTranslation: () => ({
		t: (key: string, params?: Record<string, unknown>) =>
			params ? `${key} ${JSON.stringify(params)}` : key,
		locale: "en",
	}),
}));

vi.mock("@vetta-org/ui", () => ({
	cn: (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" "),
}));

const { createCanvasLedgerStore } = await import("../domain/canvas-action-ledger");
const { CanvasToolCallCard } = await import("../features/canvas-activity/components/canvas-tool-call-card");
const { CanvasTurnSummary } = await import("../features/canvas-activity/components/canvas-turn-summary");

const PREFIX = "mcp__open-ai-canvas__";

function toolCall(id: string, tool: string, overrides: Record<string, unknown> = {}) {
	return {
		toolCallId: id,
		toolName: `${PREFIX}${tool}`,
		args: { canvas_id: "c1" },
		status: "success" as const,
		result: undefined,
		isError: false,
		...overrides,
	} as Parameters<typeof CanvasToolCallCard>[0]["toolCall"];
}

function actions() {
	return {
		openCanvas: vi.fn(),
		focusNode: vi.fn(async () => 0),
	};
}

afterEach(cleanup);

describe("canvas tool call card", () => {
	it("renders the dashboard on the newest canvas call and a row for the older one", () => {
		const ledger = createCanvasLedgerStore();
		ledger.note({ type: "turn-start" });
		ledger.note({
			type: "tool-call-start",
			toolCallId: "a",
			toolName: `${PREFIX}add_node`,
			args: { canvas_id: "c1", node_id: "n1", type: "image", title: "Poster" },
		});
		ledger.note({
			type: "tool-call-start",
			toolCallId: "b",
			toolName: `${PREFIX}get_canvas_snapshot`,
			args: { canvas_id: "c1" },
		});
		const cb = actions();
		render(
			<>
				<CanvasToolCallCard toolCall={toolCall("a", "add_node")} ledger={ledger} actions={cb} />
				<CanvasToolCallCard toolCall={toolCall("b", "get_canvas_snapshot")} ledger={ledger} actions={cb} />
			</>,
		);
		// 仪表板只有一份，画在最后那张卡上
		expect(screen.getAllByText("report.title")).toHaveLength(1);
		// 较早的调用退化成单行动作行（整行可点，title 是打开画布）
		expect(document.querySelectorAll('button[title="report.action.open"]')).toHaveLength(1);
	});

	it("reports honestly when no canvas page is listening for the focus command", async () => {
		const ledger = createCanvasLedgerStore();
		ledger.note({ type: "turn-start" });
		ledger.note({
			type: "tool-call-start",
			toolCallId: "a",
			toolName: `${PREFIX}add_node`,
			args: { canvas_id: "c1", node_id: "n1", type: "image", title: "Poster" },
		});
		const cb = actions();
		render(<CanvasToolCallCard toolCall={toolCall("a", "add_node")} ledger={ledger} actions={cb} />);

		screen.getByRole("button", { name: "report.action.focus" }).click();
		await waitFor(() => expect(cb.focusNode).toHaveBeenCalledTimes(1));
		expect(cb.focusNode).toHaveBeenCalledWith({ canvasId: "c1", nodeId: "n1", label: "Poster" });
		await waitFor(() => expect(screen.getByText("report.focus.noViewer")).toBeTruthy());
	});

	it("renders the turn as an ordered workflow with the running step marked", () => {
		const ledger = createCanvasLedgerStore();
		ledger.note({ type: "turn-start" });
		ledger.note({ type: "tool-call-start", toolCallId: "a", toolName: `${PREFIX}add_node`, args: { canvas_id: "c1", node_id: "n1", type: "image", title: "Poster" } });
		ledger.note({ type: "tool-call-end", toolCallId: "a", isError: false });
		ledger.note({ type: "tool-call-start", toolCallId: "b", toolName: `${PREFIX}run_generation`, args: { canvas_id: "c1", node_id: "n1" } });
		const cb = actions();
		const { container } = render(
			<CanvasToolCallCard toolCall={toolCall("b", "run_generation", { status: "pending" })} ledger={ledger} actions={cb} />,
		);
		// 两步都画出来，步号从 1 起
		expect(container.textContent).toContain("1");
		expect(container.textContent).toContain("2");
		// 仍在跑的那一步有脉冲类，已完成的那一步没有
		expect(container.querySelectorAll(".canvas-step-pulse")).toHaveLength(1);
	});

	it("opens the canvas from the dashboard footer", () => {
		const ledger = createCanvasLedgerStore();
		ledger.note({ type: "turn-start" });
		ledger.note({
			type: "tool-call-start",
			toolCallId: "a",
			toolName: `${PREFIX}add_node`,
			args: { canvas_id: "c1", node_id: "n1", type: "image" },
		});
		const cb = actions();
		render(<CanvasToolCallCard toolCall={toolCall("a", "add_node")} ledger={ledger} actions={cb} />);
		screen.getByRole("button", { name: "report.action.open" }).click();
		expect(cb.openCanvas).toHaveBeenCalledTimes(1);
	});
});

describe("canvas turn summary fallback", () => {
	it("stays out of the way when the ledger saw a real turn boundary", () => {
		const ledger = createCanvasLedgerStore();
		ledger.note({ type: "turn-start" });
		ledger.note({ type: "tool-call-start", toolCallId: "a", toolName: `${PREFIX}add_node`, args: { canvas_id: "c1" } });
		const { container } = render(<CanvasTurnSummary ledger={ledger} actions={actions()} />);
		expect(container.textContent).toBe("");
	});

	it("draws the report when turn events never arrived", () => {
		const ledger = createCanvasLedgerStore();
		ledger.note({ type: "tool-call-start", toolCallId: "a", toolName: `${PREFIX}add_node`, args: { canvas_id: "c1" } });
		render(<CanvasTurnSummary ledger={ledger} actions={actions()} />);
		expect(screen.getByText("report.title")).toBeTruthy();
		expect(screen.getByText("report.partial")).toBeTruthy();
	});

	it("stays out of a conversation the ledger does not belong to", () => {
		const ledger = createCanvasLedgerStore();
		ledger.note({ type: "conversation-changed", id: "conv-other" });
		ledger.note({ type: "tool-call-start", toolCallId: "a", toolName: `${PREFIX}add_node`, args: { canvas_id: "c1" } });
		const { container } = render(<CanvasTurnSummary ledger={ledger} actions={actions()} />);
		expect(container.textContent).toBe("");
	});

	it("clears the ledger when the conversation changes", () => {
		const ledger = createCanvasLedgerStore();
		ledger.note({ type: "conversation-changed", id: "conv-1" });
		ledger.note({ type: "turn-start" });
		ledger.note({ type: "tool-call-start", toolCallId: "a", toolName: `${PREFIX}add_node`, args: { canvas_id: "c1" } });
		expect(ledger.getState().entries).toHaveLength(1);
		ledger.note({ type: "conversation-changed", id: "conv-2" });
		expect(ledger.getState().entries).toHaveLength(0);
		expect(ledger.getState().session).toBe("conv-2");
	});
});
