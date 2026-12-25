import type { CardDescriptor } from "@vetta-org/plugin-sdk";
import { extractRows, isWriteTool } from "./tool-catalog.js";
import type {
	MesApprovalCount,
	MesLoginInfo,
	MesMessageItem,
	MesQcPendingCounts,
	MesStockAlarmItem,
	MesTool,
	MesToolResult,
	MesWorkorderProgress,
	MesWorkorderSummary,
} from "./mes-types.js";

export const RESULT_CARD_TYPE = "yongsi-mes:result";

export interface MesToolOutcome {
	ok: boolean;
	tool: string;
	action: "query" | "write";
	/** 给模型看的数据：优先 structuredContent，其次是 content 文本解析出的 JSON。 */
	data: unknown;
	/** 服务端 msg 或错误文本。 */
	message?: string;
	/** 执行后最该做的一件事。 */
	next?: string;
	cards?: CardDescriptor[];
}

export interface ToolResultText {
	writeAccepted: string;
	writeRejected: string;
	callFailed: string;
	emptyRows: string;
	rows: (count: number) => string;
}

/** 消息卡片只存引用：结果快照放在这里，卡片渲染时按 id 取。 */
export class MesResultCache {
	private readonly items = new Map<string, MesToolOutcome>();
	private seq = 0;

	put(outcome: MesToolOutcome): string {
		const id = `r${++this.seq}`;
		this.items.set(id, outcome);
		while (this.items.size > 50) {
			const oldest = this.items.keys().next().value;
			if (oldest === undefined) break;
			this.items.delete(oldest);
		}
		return id;
	}

	get(id: string): MesToolOutcome | undefined {
		return this.items.get(id);
	}

	/** 清空缓存（重新登录/刷新时丢弃旧会话的结果）；`seq` 不复位，避免旧卡片 id 撞上新结果。 */
	clear(): void {
		this.items.clear();
	}
}

const CONFIRM_REJECTED_PATTERNS = ["confirm", "未确认", "复述"];

export function shapeToolResult(
	tool: MesTool,
	result: MesToolResult,
	cache: MesResultCache,
	text: ToolResultText,
): MesToolOutcome {
	const write = isWriteTool(tool);
	const rawText = result.content
		.map((item) => (typeof item.text === "string" ? item.text : ""))
		.filter((part) => part.length > 0)
		.join("\n");
	const data = result.structuredContent ?? parseLoose(rawText);
	const backend = asRecord(data);
	const message = pickMessage(backend, rawText);
	const ok = result.isError !== true;

	let next: string | undefined;
	if (!ok) {
		next =
			write && CONFIRM_REJECTED_PATTERNS.some((pattern) => rawText.includes(pattern))
				? text.writeRejected
				: text.callFailed;
	} else if (write) {
		next = text.writeAccepted;
	} else {
		const rows = extractRows(data);
		if (rows && rows.length === 0) next = text.emptyRows;
	}

	const action = write ? "write" : "query";
	const outcome: MesToolOutcome = { ok, tool: tool.name, action, data, ...(message ? { message } : {}), ...(next ? { next } : {}) };
	const rows = extractRows(data);
	// 会话卡片标签只展示工具名本身，避免宿主页签截断（品牌与操作类型在卡片正文里展示）。
	const title = tool.name;
	outcome.cards = [
		{
			type: RESULT_CARD_TYPE,
			title,
			payload: { resultId: cache.put(outcome), ...(rows ? { rowCount: rows.length } : {}), message, ok },
		},
	];
	return outcome;
}

function parseLoose(text: string): unknown {
	if (text.length === 0) return null;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

function asRecord(value: unknown): Record<string, unknown> | null {
	// 服务端 data 可能再包一层 {code,msg,data}，这里只认对象形态。
	return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function pickMessage(record: Record<string, unknown> | null, rawText: string): string | undefined {
	if (record) {
		const msg = record.msg ?? record.message;
		if (typeof msg === "string" && msg.trim().length > 0) return msg;
	}
	if (typeof rawText === "string" && rawText.trim().length > 0 && rawText.length <= 300) return rawText;
	return undefined;
}

export function parseLoginInfo(result: MesToolResult): MesLoginInfo | null {
	const data = result.structuredContent ?? parseLoose(firstText(result));
	if (typeof data !== "object" || data === null) return null;
	const record = data as Record<string, unknown>;
	if (typeof record.authenticated !== "boolean") return null;
	return record as unknown as MesLoginInfo;
}

/** 解析 `workorder_query(scope=schedule_summary)` 的排产总览计数。 */
export function parseWorkorderSummary(result: MesToolResult): MesWorkorderSummary | null {
	const record = asRecord(payloadOf(result));
	if (!record) return null;
	return {
		confirmed: asNumber(record.confirmed) ?? 0,
		scheduled: asNumber(record.scheduled) ?? 0,
		producing: asNumber(record.producing) ?? 0,
		finished: asNumber(record.finished) ?? 0,
		overdue: asNumber(record.overdue) ?? 0,
	};
}

/** 解析 `pending_query(scope=counts)` 的按类型待检计数（兼容行数组与对象映射两种返回）。 */
export function parseQcPendingCounts(result: MesToolResult): MesQcPendingCounts | null {
	const data = payloadOf(result);
	const record = asRecord(data);
	const rows = Array.isArray(data) ? data : Array.isArray(record?.rows) ? record.rows : null;
	if (!rows && !record) return null;
	const counts: MesQcPendingCounts = { total: 0, iqc: 0, pqc: 0, oqc: 0, rqc: 0 };
	let total = 0;
	const add = (type: string | undefined, count: number) => {
		if (count <= 0) return;
		total += count;
		const key = type?.toUpperCase();
		if (key === "IQC") counts.iqc += count;
		else if (key === "PQC") counts.pqc += count;
		else if (key === "OQC") counts.oqc += count;
		else if (key === "RQC") counts.rqc += count;
	};
	if (rows) {
		for (const item of rows) {
			const row = asRecord(item);
			if (!row) continue;
			add(asString(row.qcType), asNumber(row.cnt) ?? 0);
		}
	} else if (record) {
		for (const [key, value] of Object.entries(record)) {
			if (key === "rows") continue;
			const nested = asRecord(value);
			add(key, nested ? (asNumber(nested.cnt) ?? 0) : (asNumber(value) ?? 0));
		}
	}
	counts.total = total;
	return counts;
}

/** 解析 `approval_write(action=pending_counts)` 的各单据类型待审批/待执行计数。 */
export function parseApprovalCounts(result: MesToolResult): Record<string, MesApprovalCount> | null {
	const record = asRecord(payloadOf(result));
	if (!record) return null;
	const counts: Record<string, MesApprovalCount> = {};
	for (const [key, value] of Object.entries(record)) {
		const row = asRecord(value);
		if (!row) continue;
		counts[key] = {
			pending: asNumber(row.pending) ?? 0,
			exec: asNumber(row.exec) ?? 0,
		};
	}
	return counts;
}

export interface MesStockAlarmResult {
	total: number;
	rows: MesStockAlarmItem[];
}

/** 解析 `list_stock_alarm` 的库存预警分页结果。 */
export function parseStockAlarms(result: MesToolResult): MesStockAlarmResult {
	const record = asRecord(payloadOf(result));
	const rowsRaw = record && Array.isArray(record.rows) ? record.rows : [];
	const rows: MesStockAlarmItem[] = [];
	for (const item of rowsRaw) {
		const row = asRecord(item);
		if (!row) continue;
		const entry: MesStockAlarmItem = {};
		const alarmType = asString(row.alarmType);
		if (alarmType) entry.alarmType = alarmType;
		const itemCode = asString(row.itemCode);
		if (itemCode) entry.itemCode = itemCode;
		const itemName = asString(row.itemName);
		if (itemName) entry.itemName = itemName;
		const specification = asString(row.specification);
		if (specification) entry.specification = specification;
		const currentStock = asNumber(row.currentStock);
		if (currentStock !== undefined) entry.currentStock = currentStock;
		const minStock = asNumber(row.minStock);
		if (minStock !== undefined) entry.minStock = minStock;
		const maxStock = asNumber(row.maxStock);
		if (maxStock !== undefined) entry.maxStock = maxStock;
		const alarmTime = asString(row.alarmTime);
		if (alarmTime) entry.alarmTime = alarmTime;
		rows.push(entry);
	}
	return { total: asNumber(record?.total) ?? rows.length, rows };
}

/** 解析 `message_query(scope=unread_count)` 的未读数。 */
export function parseUnreadCount(result: MesToolResult): number {
	const record = asRecord(payloadOf(result));
	return asNumber(record?.unreadCount) ?? 0;
}

export interface MesWorkorderProgressResult {
	total: number;
	rows: MesWorkorderProgress[];
}

/** 解析 `workorder_query(scope=with_tasks)` 的分页结果（看板生产进度用）。 */
export function parseWorkorderProgress(result: MesToolResult): MesWorkorderProgressResult {
	const record = asRecord(payloadOf(result));
	const rowsRaw = record && Array.isArray(record.rows) ? record.rows : [];
	const rows: MesWorkorderProgress[] = [];
	for (const item of rowsRaw) {
		const row = asRecord(item);
		if (!row) continue;
		const code = asString(row.workorderCode);
		if (!code) continue;
		const entry: MesWorkorderProgress = { workorderCode: code };
		const id = asNumber(row.workorderId);
		if (id !== undefined) entry.workorderId = id;
		const productName = asString(row.productName);
		if (productName) entry.productName = productName;
		const quantity = asNumber(row.quantity);
		if (quantity !== undefined) entry.quantity = quantity;
		const receipted = asNumber(row.quantityReceipted);
		if (receipted !== undefined) entry.quantityReceipted = receipted;
		const produced = asNumber(row.quantityProduced);
		if (produced !== undefined) entry.quantityProduced = produced;
		const status = asString(row.status);
		if (status) entry.status = status;
		if (typeof row.requestDate === "string" || typeof row.requestDate === "number") entry.requestDate = row.requestDate;
		rows.push(entry);
	}
	const total = asNumber(record?.total) ?? rows.length;
	return { total, rows };
}

/** 解析 `message_query(scope=my_list)` 的分页结果（看板「我的消息」用）。 */
export function parseMessageList(result: MesToolResult): MesMessageItem[] {
	const record = asRecord(payloadOf(result));
	const rowsRaw = record && Array.isArray(record.rows) ? record.rows : [];
	const messages: MesMessageItem[] = [];
	for (const item of rowsRaw) {
		const row = asRecord(item);
		if (!row) continue;
		const entry: MesMessageItem = {};
		const id = asNumber(row.messageId);
		if (id !== undefined) entry.messageId = id;
		const title = asString(row.messageTitle);
		if (title) entry.messageTitle = title;
		const content = asString(row.messageContent);
		if (content) entry.messageContent = content;
		const sender = asString(row.senderNick);
		if (sender) entry.senderNick = sender;
		const time = asString(row.processTime);
		if (time) entry.processTime = time;
		const status = asString(row.status);
		if (status) entry.status = status;
		const level = asString(row.messageLevel);
		if (level) entry.messageLevel = level;
		const jumpUrl = asString(row.jumpUrl);
		if (jumpUrl) entry.jumpUrl = jumpUrl;
		messages.push(entry);
	}
	return messages;
}

function payloadOf(result: MesToolResult): unknown {
	return result.structuredContent ?? parseLoose(firstText(result));
}

function asString(value: unknown): string | undefined {
	return typeof value === "string" && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value === "string" && value.trim().length > 0) {
		const parsed = Number(value);
		if (Number.isFinite(parsed)) return parsed;
	}
	return undefined;
}

function firstText(result: MesToolResult): string {
	return result.content.find((item) => typeof item.text === "string")?.text ?? "";
}
