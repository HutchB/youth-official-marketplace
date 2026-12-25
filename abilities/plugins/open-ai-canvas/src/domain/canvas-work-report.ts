/**
 * 账本 → 工作汇报。
 *
 * 纯函数：同样的账本永远算出同一份汇报，所以「为什么显示 3 个节点」可以用单测回答。
 *
 * 汇报的主体是 **步骤流**：账本里每条动作按发生顺序成为一步，带工具、目标、状态。
 * 卡片把它画成一条工作流（步骤 + 连线），而不是一堆计数——计数回答不了「做到哪一步了」。
 * 三种工具类别各算各的：观察不计改动，生成额外统计任务，改动按节点去重。
 */
import type { CanvasActionEntry, CanvasActionStatus, CanvasLedgerState } from "./canvas-action-ledger.ts";
import { NODE_ADDRESSING_TOOLS, type CanvasToolKind } from "./canvas-tool-kinds.ts";

/** 汇报里的一步 = 账本里的一条动作。字段都是给界面直接用的，不做二次推断。 */
export interface WorkStep {
	/** 稳定键：toolCallId。重排/新增都不会让已渲染的步骤换身份。 */
	key: string;
	/** 从 1 开始的步号，按发生顺序。 */
	index: number;
	tool: string;
	kind: CanvasToolKind;
	status: CanvasActionStatus;
	canvasId?: string;
	nodeId?: string;
	nodeType?: string;
	title?: string;
	error?: string;
	at: number;
}

export interface WorkReportCanvas {
	canvasId: string;
	actions: number;
	nodes: number;
}

export interface WorkReport {
	turn: number;
	/** 本轮是否还在生成中。 */
	running: boolean;
	/** 宿主是否给过轮次事件；false 时界面必须说明「统计不完整」。 */
	turnEventsSeen: boolean;
	/** 改动数（mutate + generate）。 */
	actions: number;
	observes: number;
	/** 改到的节点数（去重）。 */
	nodes: number;
	failed: number;
	pending: number;
	/** 按发生顺序排列的每一步（全量；界面自己决定折叠多少）。 */
	steps: readonly WorkStep[];
	canvases: readonly WorkReportCanvas[];
	tasks: { running: number; done: number; failed: number };
	lastAt: number | null;
	/** 本轮最后一次画布调用；汇报卡画在它对应的那张卡上。 */
	anchorToolCallId: string | null;
	/** 本轮是否有任何画布动作。false 时 turn 卡不应占位。 */
	hasActivity: boolean;
}

// `written` / `skipped` 是 run_generation 对文本节点的两种终态：没有花钱，也没有在跑。
// 不把它们算作完成，卡片会一直显示「1 个任务运行中」。
const DONE_TASK_STATES = new Set(["succeeded", "completed", "success", "done", "written", "skipped"]);
const FAILED_TASK_STATES = new Set(["failed", "error", "cancelled", "canceled"]);

/** 一个条目贡献的节点键。没有 id 的改动按调用计一处——这是个数，不是一个节点名。 */
export function nodeKeysOf(entry: CanvasActionEntry): readonly string[] {
	if (entry.nodeIds && entry.nodeIds.length > 0) return entry.nodeIds;
	if (entry.nodeId) return [entry.nodeId];
	// 非节点类动作（分享、额度、技能库）不产生节点键，否则「涉及节点」会把它们算进去。
	if (!NODE_ADDRESSING_TOOLS.has(entry.tool)) return [];
	return [`call:${entry.toolCallId}`];
}

function stepOf(entry: CanvasActionEntry, index: number): WorkStep {
	return {
		key: entry.toolCallId,
		index,
		tool: entry.tool,
		kind: entry.kind,
		status: entry.status,
		...(entry.canvasId ? { canvasId: entry.canvasId } : {}),
		...(entry.nodeId ? { nodeId: entry.nodeId } : {}),
		...(entry.nodeType ? { nodeType: entry.nodeType } : {}),
		...(entry.title ? { title: entry.title } : {}),
		...(entry.error ? { error: entry.error } : {}),
		at: entry.at,
	};
}

export function buildWorkReport(state: CanvasLedgerState): WorkReport {
	const nodeKeys = new Set<string>();
	const canvases = new Map<string, { actions: number; keys: Set<string> }>();
	const tasks = { running: 0, done: 0, failed: 0 };
	const steps: WorkStep[] = [];
	const anchor = state.entries.length > 0 ? state.entries[state.entries.length - 1] : null;

	let actions = 0;
	let observes = 0;
	let failed = 0;
	let pending = 0;
	let lastAt: number | null = null;

	for (const entry of state.entries) {
		steps.push(stepOf(entry, steps.length + 1));

		if (entry.kind === "observe") observes += 1;
		else actions += 1;

		if (entry.status === "error") failed += 1;
		if (entry.status === "pending") pending += 1;
		lastAt = lastAt === null ? entry.at : Math.max(lastAt, entry.at);

		const keys = nodeKeysOf(entry);
		for (const key of keys) nodeKeys.add(key);

		if (entry.canvasId) {
			const canvas = canvases.get(entry.canvasId) ?? { actions: 0, keys: new Set<string>() };
			canvas.actions += 1;
			for (const key of keys) canvas.keys.add(key);
			canvases.set(entry.canvasId, canvas);
		}

		if (entry.kind === "generate") {
			const status = (entry.taskStatus ?? "").toLowerCase();
			if (DONE_TASK_STATES.has(status)) tasks.done += 1;
			else if (FAILED_TASK_STATES.has(status)) tasks.failed += 1;
			else if (entry.status === "pending" || status) tasks.running += 1;
		}
	}

	return {
		turn: state.turn,
		running: state.running,
		turnEventsSeen: state.turnEventsSeen,
		actions,
		observes,
		nodes: nodeKeys.size,
		failed,
		pending,
		steps,
		canvases: [...canvases.entries()].map(([canvasId, value]) => ({
			canvasId,
			actions: value.actions,
			nodes: value.keys.size,
		})),
		tasks,
		lastAt,
		anchorToolCallId: anchor ? anchor.toolCallId : null,
		hasActivity: state.entries.length > 0,
	};
}
