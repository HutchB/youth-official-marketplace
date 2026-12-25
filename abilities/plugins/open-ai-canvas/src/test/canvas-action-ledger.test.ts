/**
 * 账本与投影的契约。
 *
 * 这里钉住的都是「显示错了会误导」的地方：轮次边界、重放不重复计数、
 * 观察与改动分家、同节点去重、没有 id 的改动按一处计。
 */
import { describe, expect, it } from "vitest";
import {
	createCanvasLedgerStore,
	entryFromToolStart,
	mergeToolResult,
	nodeIdsFromArgs,
} from "../domain/canvas-action-ledger";
import { buildWorkReport } from "../domain/canvas-work-report";

const PREFIX = "mcp__open-ai-canvas__";

function started(store: ReturnType<typeof createCanvasLedgerStore>, toolCallId: string, tool: string, args: Record<string, unknown> = {}) {
	store.note({ type: "tool-call-start", toolCallId, toolName: `${PREFIX}${tool}`, args, at: 100 });
}

describe("canvas action ledger", () => {
	it("starts a fresh turn on turn-start and freezes on turn-end", () => {
		const store = createCanvasLedgerStore(() => 1000);
		started(store, "a", "add_node", { canvas_id: "c1", type: "image", title: "Cover" });
		expect(store.getState().entries).toHaveLength(1);
		expect(store.getState().running).toBe(false);

		store.note({ type: "turn-start" });
		expect(store.getState().entries).toHaveLength(0);
		expect(store.getState().turn).toBe(1);
		expect(store.getState().running).toBe(true);

		started(store, "b", "update_node", { canvas_id: "c1", node_id: "n1" });
		store.note({ type: "turn-end" });
		expect(store.getState().running).toBe(false);
		expect(store.getState().entries).toHaveLength(1);
	});

	it("ignores non-canvas tools and duplicate toolCallIds", () => {
		const store = createCanvasLedgerStore();
		store.note({ type: "tool-call-start", toolCallId: "x", toolName: "bash", args: {} });
		started(store, "a", "add_node", {});
		started(store, "a", "add_node", {});
		expect(store.getState().entries).toHaveLength(1);
	});

	it("keeps observe actions out of changes and node counts", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "add_node", { canvas_id: "c1", node_id: "n1", type: "image" });
		started(store, "b", "get_canvas_snapshot", { canvas_id: "c1" });
		const report = buildWorkReport(store.getState());
		expect(report.actions).toBe(1);
		expect(report.observes).toBe(1);
		expect(report.nodes).toBe(1);
	});

	it("counts one node once even when it is updated several times", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "update_node", { canvas_id: "c1", node_id: "n1", title: "Poster" });
		started(store, "b", "update_node", { canvas_id: "c1", node_id: "n1", title: "Poster" });
		const report = buildWorkReport(store.getState());
		expect(report.actions).toBe(2);
		expect(report.nodes).toBe(1);
		// 步骤流按发生顺序保留每一次调用，去重只作用于「涉及节点」。
		expect(report.steps.map((step) => step.nodeId)).toEqual(["n1", "n1"]);
	});

	it("counts a mutation without a node id as one place, not a fake node", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "add_node", { canvas_id: "c1", type: "image" });
		started(store, "b", "add_node", { canvas_id: "c1", type: "text" });
		const report = buildWorkReport(store.getState());
		expect(report.nodes).toBe(2);
		// 没有 id 的步骤不能伪造节点名：界面上也就不会有「定位」按钮
		expect(report.steps.every((step) => step.nodeId === undefined)).toBe(true);
	});

	it("takes the workflow mapping as the touched-node set", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "apply_workflow", { canvas_id: "c1" });
		store.note({ type: "tool-call-end", toolCallId: "a", isError: false });
		store.enrich("a", JSON.stringify({ mapping: { a: "n1", b: "n2", c: "n3" } }), "success");
		expect(buildWorkReport(store.getState()).nodes).toBe(3);
	});

	it("is replay-safe: enriching an unknown toolCallId changes nothing", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "add_node", {});
		const before = store.getState();
		store.enrich("not-in-this-turn", JSON.stringify({ title: "ghost" }), "success");
		expect(store.getState()).toBe(before);
	});

	it("records failure text and counts failed actions", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "add_node", { canvas_id: "c1", node_id: "n1" });
		store.note({ type: "tool-call-end", toolCallId: "a", isError: true });
		store.enrich("a", "Canvas rejected the request: 409 revision mismatch", "error");
		const report = buildWorkReport(store.getState());
		expect(report.failed).toBe(1);
		expect(report.steps[0]?.error).toContain("409");
	});

	it("splits generation tasks into running / done / failed", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "run_generation", { canvas_id: "c1", node_id: "n1" });
		store.enrich("a", JSON.stringify({ task_id: "t1", status: "succeeded" }), "success");
		started(store, "b", "run_generation", { canvas_id: "c1", node_id: "n2" });
		store.enrich("b", JSON.stringify({ task_id: "t2", status: "failed" }), "success");
		started(store, "c", "run_generation", { canvas_id: "c1", node_id: "n3" });
		const report = buildWorkReport(store.getState());
		expect(report.tasks).toEqual({ running: 1, done: 1, failed: 1 });
	});

	it("treats a text-node write as finished, not as a running task", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "run_generation", { canvas_id: "c1", node_id: "n1" });
		store.enrich("a", JSON.stringify({ node_id: "n1", status: "written", chars: 42 }), "success");
		expect(buildWorkReport(store.getState()).tasks).toEqual({ running: 0, done: 1, failed: 0 });
	});

	it("does not count a non-node action as a touched node", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "share_canvas", { canvas_id: "c1" });
		const report = buildWorkReport(store.getState());
		expect(report.actions).toBe(1);
		expect(report.nodes).toBe(0);
	});

	it("anchors on the newest canvas call so the dashboard lands last", () => {
		const store = createCanvasLedgerStore();
		started(store, "a", "add_node", { canvas_id: "c1", node_id: "n1" });
		started(store, "b", "get_canvas_snapshot", { canvas_id: "c1" });
		expect(buildWorkReport(store.getState()).anchorToolCallId).toBe("b");
	});

	it("reads every node id a batch operation touches", () => {
		expect(
			nodeIdsFromArgs("apply_operations", {
				operations: [{ type: "patch_node", id: "n1" }, { type: "remove_node", id: "n2" }, { type: "create_node", id: "n3" }],
			}),
		).toEqual(["n1", "n2", "n3"]);
	});

	it("does not invent data when the result carries none", () => {
		const entry = entryFromToolStart({
			toolCallId: "a",
			toolName: `${PREFIX}add_node`,
			args: { canvas_id: "c1", type: "image" },
		});
		expect(entry?.nodeId).toBeUndefined();
		const merged = mergeToolResult(entry!, undefined, "success");
		expect(merged.nodeId).toBeUndefined();
		expect(merged.nodeIds).toBeUndefined();
	});
});
