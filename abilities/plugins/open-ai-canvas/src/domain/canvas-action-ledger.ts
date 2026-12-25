/**
 * 本轮动作账本。
 *
 * 汇报的「这一轮」必须来自宿主的轮次边界，而不是一个时间段。宿主提供四条事件：
 * `turn-start` / `tool-call-start` / `tool-call-end` / `turn-end`。账本只吃前三条
 * 与第四条，按 `toolCallId` 建条目；卡片只能补 `result`，不能建条目——历史会话重放
 * 时旧卡会重新挂载，允许卡片建条目就等于把往轮的动作灌进当前轮。
 *
 * 账本在内存里：它回答「刚才」，不是审计日志（与 `server/src/agent/agent-activity-hub.ts`
 * 同一判断）。切换会话或重载插件即清空。
 */
import { canvasToolIdentity, type CanvasToolKind } from "./canvas-tool-kinds.ts";

export type CanvasActionStatus = "pending" | "success" | "error" | "cancelled";

export interface CanvasActionEntry {
	/** 宿主给的单次调用 id。账本的唯一键。 */
	readonly toolCallId: string;
	readonly tool: string;
	readonly kind: CanvasToolKind;
	readonly status: CanvasActionStatus;
	/** 首次出现时间；用于列表排序，不参与任何时长计算。 */
	readonly at: number;
	readonly canvasId?: string;
	readonly nodeId?: string;
	readonly nodeType?: string;
	readonly title?: string;
	/** `apply_workflow` 的结果映射给出的节点 id；`add_node` 没有，就不要编。 */
	readonly nodeIds?: readonly string[];
	readonly taskId?: string;
	readonly taskStatus?: string;
	/** 失败时的原文（截断存放），仪表板只展示它，不改写。 */
	readonly error?: string;
}

export interface CanvasLedgerState {
	/** 这本账属于哪个会话。切会话即整本换掉，汇报不会跨会话串。 */
	readonly session: string | null;
	/** 从插件激活算起的第几轮，0 表示还没见过 `turn-start`。 */
	readonly turn: number;
	/** 本轮是否还在生成中。冻结后账本不再接受新的 start（除非下一轮开始）。 */
	readonly running: boolean;
	readonly entries: readonly CanvasActionEntry[];
	/** 宿主是否提供过轮次事件。false 时锚点无法判定，界面走降级形态。 */
	readonly turnEventsSeen: boolean;
}

export const EMPTY_LEDGER: CanvasLedgerState = {
	session: null,
	turn: 0,
	running: false,
	entries: [],
	turnEventsSeen: false,
};

function trimmed(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	const text = value.trim();
	return text.length > 0 ? text : undefined;
}

function recordOf(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

/** 工具回执可能是 `{code, data}` 信封，也可能就是数据本身；两种都展开一层。 */
export function payloadOf(text: string | undefined): Record<string, unknown> | null {
	if (!text) return null;
	try {
		const parsed = JSON.parse(text);
		const inner = recordOf(parsed);
		if (!inner) return null;
		const envelope = recordOf(inner.data);
		return envelope && inner.code !== undefined ? envelope : inner;
	} catch {
		return null;
	}
}

/**
 * 从参数里读这条动作落在哪个节点。
 *
 * 与 `agent-activity-hub` 的 `activityTargetOf` 同一套取法，但这里要返回多个 id：
 * `apply_operations` 一次可能碰好几个节点。读不到就是空数组，不猜。
 */
export function nodeIdsFromArgs(tool: string, args: Record<string, unknown>): readonly string[] {
	const single =
		trimmed(args.node_id) ??
		trimmed(args.to_node_id) ??
		trimmed(args.from_node_id);
	if (single) return [single];

	if (Array.isArray(args.node_ids)) {
		const ids = args.node_ids.map(trimmed).filter((id): id is string => Boolean(id));
		if (ids.length > 0) return ids;
	}

	if (Array.isArray(args.operations)) {
		const ids = args.operations
			.map((item) => trimmed(recordOf(item)?.id))
			.filter((id): id is string => Boolean(id));
		if (ids.length > 0) return ids;
	}

	void tool;
	return [];
}

/** `turn-start` / `tool-call-start` 之一能建出的条目。不是画布工具返回 null。 */
export function entryFromToolStart(input: {
	toolCallId: string;
	toolName: string;
	args?: Record<string, unknown>;
	at?: number;
}): CanvasActionEntry | null {
	const identity = canvasToolIdentity(input.toolName);
	if (!identity) return null;
	const args = input.args ?? {};
	const nodeIds = nodeIdsFromArgs(identity.tool, args);
	return {
		toolCallId: input.toolCallId,
		tool: identity.tool,
		kind: identity.kind,
		status: "pending",
		at: input.at ?? Date.now(),
		...(trimmed(args.canvas_id) ? { canvasId: trimmed(args.canvas_id) as string } : {}),
		...(nodeIds[0] ? { nodeId: nodeIds[0] } : {}),
		...(trimmed(args.type) ? { nodeType: trimmed(args.type) as string } : {}),
		...(trimmed(args.title) ? { title: trimmed(args.title) as string } : {}),
	};
}

/**
 * 卡片把回执补进条目。只补「结果里确实有」的字段。
 *
 * 刻意不从结果推节点 id 之外的东西：`add_node` 的 id 由服务端生成、回执里没有，
 * 所以新增动作的「涉及节点」在投影里按一次调用计一处，不伪造节点名。
 */
export function mergeToolResult(
	entry: CanvasActionEntry,
	resultText: string | undefined,
	status: CanvasActionStatus,
): CanvasActionEntry {
	const payload = payloadOf(resultText);
	const errorText = status === "error" ? trimmed(resultText)?.slice(0, 300) : undefined;

	const mappingIds =
		entry.tool === "apply_workflow" && recordOf(payload?.mapping)
			? Object.values(payload?.mapping as Record<string, unknown>)
					.map(trimmed)
					.filter((id): id is string => Boolean(id))
			: [];

	return {
		...entry,
		status,
		...(trimmed(payload?.title) ? { title: trimmed(payload?.title) as string } : {}),
		...(trimmed(payload?.type) ? { nodeType: trimmed(payload?.type) as string } : {}),
		...(mappingIds.length > 0 ? { nodeIds: mappingIds } : {}),
		...(trimmed(payload?.task_id) ? { taskId: trimmed(payload?.task_id) as string } : {}),
		...(trimmed(payload?.status) ? { taskStatus: trimmed(payload?.status) as string } : {}),
		...(errorText ? { error: errorText } : {}),
	};
}

export type CanvasLedgerEvent =
	| { type: "conversation-changed"; id: string | null }
	| { type: "turn-start" }
	| { type: "turn-end" }
	| { type: "tool-call-start"; toolCallId: string; toolName: string; args?: Record<string, unknown>; at?: number }
	| { type: "tool-call-end"; toolCallId: string; isError: boolean };

export interface CanvasLedgerStore {
	getState(): CanvasLedgerState;
	subscribe(listener: () => void): () => void;
	/** 宿主事件入口。非画布工具、未知条目一律忽略。 */
	note(event: CanvasLedgerEvent): void;
	/** 卡片补回执。账本里没有这条 `toolCallId` 时是 no-op（重放不污染计数）。 */
	enrich(toolCallId: string, resultText: string | undefined, status: CanvasActionStatus): void;
}

export function createCanvasLedgerStore(now: () => number = Date.now): CanvasLedgerStore {
	let state: CanvasLedgerState = EMPTY_LEDGER;
	const listeners = new Set<() => void>();

	const set = (next: CanvasLedgerState): void => {
		if (next === state) return;
		state = next;
		for (const listener of listeners) listener();
	};

	const patchEntry = (toolCallId: string, patch: (entry: CanvasActionEntry) => CanvasActionEntry): void => {
		let hit = false;
		const entries = state.entries.map((entry) => {
			if (entry.toolCallId !== toolCallId) return entry;
			hit = true;
			return patch(entry);
		});
		if (hit) set({ ...state, entries });
	};

	return {
		getState: () => state,
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		note(event) {
			if (event.type === "conversation-changed") {
				// 换会话：条目、轮次、失败全部作废。同一个 id 的重复通知（宿主订阅回放）不动账本。
				if (event.id === state.session) return;
				set({ ...EMPTY_LEDGER, session: event.id });
				return;
			}
			if (event.type === "turn-start") {
				set({
					...state,
					turn: state.turn + 1,
					running: true,
					entries: [],
					turnEventsSeen: true,
				});
				return;
			}
			if (event.type === "turn-end") {
				set({ ...state, running: false, turnEventsSeen: true });
				return;
			}
			if (event.type === "tool-call-start") {
				const entry = entryFromToolStart({
					toolCallId: event.toolCallId,
					toolName: event.toolName,
					args: event.args,
					at: event.at ?? now(),
				});
				if (!entry) return;
				// 同一 toolCallId 重复投递（重连、宿主重放）只留第一条。
				if (state.entries.some((existing) => existing.toolCallId === entry.toolCallId)) return;
				// 没见过 turn-start 也收：插件中途激活时至少能看到后半段，界面会标明。
				set({ ...state, entries: [...state.entries, entry] });
				return;
			}
			patchEntry(event.toolCallId, (entry) => ({
				...entry,
				status: event.isError ? "error" : "success",
			}));
		},
		enrich(toolCallId, resultText, status) {
			patchEntry(toolCallId, (entry) => mergeToolResult(entry, resultText, status));
		},
	};
}
