import { describe, expect, it } from "vitest";
import {
	MesResultCache,
	parseApprovalCounts,
	parseLoginInfo,
	parseQcPendingCounts,
	parseStockAlarms,
	parseUnreadCount,
	parseWorkorderSummary,
	shapeToolResult,
	type ToolResultText,
} from "../domain/tool-results.js";
import type { MesTool, MesToolResult } from "../domain/mes-types.js";

const text: ToolResultText = {
	writeAccepted: "WRITE_ACCEPTED",
	writeRejected: "WRITE_REJECTED",
	callFailed: "CALL_FAILED",
	emptyRows: "EMPTY_ROWS",
	rows: (count) => `${count} rows`,
};

const queryTool: MesTool = {
	name: "query_stock",
	description: "查库存",
	inputSchema: { type: "object" },
	annotations: { readOnlyHint: true },
};

const writeTool: MesTool = {
	name: "workorder_write",
	description: "写工单",
	inputSchema: { type: "object" },
	annotations: { readOnlyHint: false, destructiveHint: true },
};

function result(payload: unknown, options: { structured?: Record<string, unknown>; isError?: boolean } = {}): MesToolResult {
	return {
		content: [{ type: "text", text: typeof payload === "string" ? payload : JSON.stringify(payload) }],
		...(options.structured ? { structuredContent: options.structured } : {}),
		...(options.isError ? { isError: true } : {}),
	};
}

describe("shapeToolResult", () => {
	it("returns query data, a card referencing the cache, and no next hint for non-empty results", () => {
		const cache = new MesResultCache();
		const outcome = shapeToolResult(queryTool, result({ rows: [{ id: 1 }, { id: 2 }] }), cache, text);
		expect(outcome.ok).toBe(true);
		expect(outcome.action).toBe("query");
		expect(outcome.data).toEqual({ rows: [{ id: 1 }, { id: 2 }] });
		expect(outcome.next).toBeUndefined();
		expect(outcome.cards?.[0]?.type).toBe("yongsi-mes:result");
		expect(outcome.cards?.[0]?.title).toBe("query_stock");
		const payload = outcome.cards?.[0]?.payload as { resultId: string; rowCount: number };
		expect(payload.rowCount).toBe(2);
		expect(cache.get(payload.resultId)?.tool).toBe("query_stock");
	});

	it("prefers structuredContent over parsed text", () => {
		const cache = new MesResultCache();
		const outcome = shapeToolResult(queryTool, result("not json", { structured: { kpi: { workorderOpen: 3 } } }), cache, text);
		expect(outcome.data).toEqual({ kpi: { workorderOpen: 3 } });
	});

	it("hints to change filters when a query returns no rows", () => {
		const cache = new MesResultCache();
		const outcome = shapeToolResult(queryTool, result({ rows: [] }), cache, text);
		expect(outcome.ok).toBe(true);
		expect(outcome.next).toBe("EMPTY_ROWS");
	});

	it("marks a confirmed write as accepted and tells the model to verify", () => {
		const cache = new MesResultCache();
		const outcome = shapeToolResult(writeTool, result({ code: 200, msg: "操作成功" }), cache, text);
		expect(outcome.action).toBe("write");
		expect(outcome.ok).toBe(true);
		expect(outcome.message).toBe("操作成功");
		expect(outcome.next).toBe("WRITE_ACCEPTED");
	});

	it("recognises a confirm rejection and tells the model to restate before retrying", () => {
		const cache = new MesResultCache();
		const rejected = result(
			"Error calling tool 'workorder_write': 写入操作未确认：请先向用户复述操作内容，经用户明确同意后传 confirm=true 重新调用。",
			{ isError: true },
		);
		const outcome = shapeToolResult(writeTool, rejected, cache, text);
		expect(outcome.ok).toBe(false);
		expect(outcome.next).toBe("WRITE_REJECTED");
	});

	it("uses the generic failure hint for other errors", () => {
		const cache = new MesResultCache();
		const outcome = shapeToolResult(queryTool, result("2 validation errors for call[query_stock]", { isError: true }), cache, text);
		expect(outcome.ok).toBe(false);
		expect(outcome.next).toBe("CALL_FAILED");
		expect(outcome.message).toContain("validation errors");
	});

	it("evicts old cache entries beyond the limit", () => {
		const cache = new MesResultCache();
		const ids: string[] = [];
		for (let index = 0; index < 55; index++) ids.push(cache.put({ ok: true, tool: "t", action: "query", data: index }));
		expect(cache.get(ids[0] as string)).toBeUndefined();
		expect(cache.get(ids[54] as string)?.data).toBe(54);
	});
});

describe("response parsers", () => {
	it("parses check_login info from structuredContent or text", () => {
		const structured = parseLoginInfo(result("", { structured: { authenticated: true, username: "admin", roles: ["admin"] } }));
		expect(structured?.authenticated).toBe(true);
		const fromText = parseLoginInfo(result({ authenticated: false, message: "密码错误" }));
		expect(fromText?.authenticated).toBe(false);
		expect(fromText?.message).toBe("密码错误");
		expect(parseLoginInfo(result("plain text"))).toBeNull();
	});

	it("parses the overview query payloads (schedule summary, qc counts, approvals, stock alarms, unread)", () => {
		expect(parseWorkorderSummary(result({ confirmed: 2, scheduled: 1, producing: 4, finished: 10, overdue: 2 }))).toEqual({
			confirmed: 2,
			scheduled: 1,
			producing: 4,
			finished: 10,
			overdue: 2,
		});
		expect(parseWorkorderSummary(result([1, 2]))).toBeNull();
		expect(
			parseQcPendingCounts(
				result({
					rows: [
						{ qcType: "IQC", cnt: 1 },
						{ qcType: "PQC", cnt: 2 },
						{ qcType: "OQC", cnt: 1 },
						{ qcType: "RQC", cnt: 0 },
					],
				}),
			),
		).toEqual({ total: 4, iqc: 1, pqc: 2, oqc: 1, rqc: 0 });
		expect(parseQcPendingCounts(result({ IQC: 3, PQC: 1 }))).toEqual({ total: 4, iqc: 3, pqc: 1, oqc: 0, rqc: 0 });
		expect(parseQcPendingCounts(result("plain text"))).toBeNull();
		expect(
			parseApprovalCounts(
				result({
					itemrecpt: { pending: 2, exec: 1 },
					issue: { pending: 1, exec: 0 },
				}),
			),
		).toEqual({
			itemrecpt: { pending: 2, exec: 1 },
			issue: { pending: 1, exec: 0 },
		});
		expect(parseApprovalCounts(result([1, 2]))).toBeNull();
		const alarms = parseStockAlarms(
			result({
				total: 5,
				rows: [{ itemCode: "M1", itemName: "冷轧卷板", currentStock: 3.5, minStock: 8 }],
			}),
		);
		expect(alarms.total).toBe(5);
		expect(alarms.rows[0]).toMatchObject({ itemCode: "M1", itemName: "冷轧卷板", currentStock: 3.5, minStock: 8 });
		expect(parseUnreadCount(result({ unreadCount: 3 }))).toBe(3);
		expect(parseUnreadCount(result({ unreadCount: "2" }))).toBe(2);
	});
});
