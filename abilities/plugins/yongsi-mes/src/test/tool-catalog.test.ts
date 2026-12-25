import { describe, expect, it } from "vitest";
import {
	DOMAIN_SKILL,
	agentToolName,
	buildToolDescription,
	domainOfTool,
	extractRows,
	isDestructiveTool,
	isWriteTool,
	MODEL_TEXT,
	mesToolNameOf,
	toolOperations,
} from "../domain/tool-catalog.js";
import type { MesTool } from "../domain/mes-types.js";

const readTool: MesTool = {
	name: "query_stock",
	description: "查询库存现有量",
	inputSchema: { type: "object" },
	annotations: { readOnlyHint: true, destructiveHint: false },
};

const writeTool: MesTool = {
	name: "workorder_write",
	description: "生产工单写操作",
	inputSchema: { type: "object" },
	annotations: { readOnlyHint: false, destructiveHint: true },
};

describe("tool catalog", () => {
	it("maps tools to business domains", () => {
		expect(domainOfTool("query_stock")).toBe("warehouse");
		expect(domainOfTool("workorder_write")).toBe("production");
		expect(domainOfTool("feedback_write")).toBe("feedback");
		expect(domainOfTool("get_task_feedback")).toBe("feedback");
		expect(domainOfTool("route_query")).toBe("process");
		expect(domainOfTool("route_write")).toBe("process");
		expect(domainOfTool("bom_write")).toBe("production");
		expect(domainOfTool("purchase_order_write")).toBe("purchase");
		expect(domainOfTool("sales_order_query")).toBe("sales");
		expect(domainOfTool("qc_doc_write")).toBe("quality");
		expect(domainOfTool("dv_query")).toBe("equipment");
		expect(domainOfTool("md_write")).toBe("masterData");
		expect(domainOfTool("cal_write")).toBe("scheduling");
		expect(domainOfTool("system_query")).toBe("organization");
		expect(domainOfTool("intent_order_write")).toBe("sales");
		expect(domainOfTool("vendor_cert_write")).toBe("purchase");
		expect(domainOfTool("outsource_write")).toBe("warehouse");
		expect(domainOfTool("approval_write")).toBe("approval");
		expect(domainOfTool("message_query")).toBe("message");
		expect(domainOfTool("unknown_tool")).toBe("system");
	});

	it("maps every business domain to its skill playbook", () => {
		expect(DOMAIN_SKILL.production).toBe("mes-production");
		expect(DOMAIN_SKILL.feedback).toBe("mes-feedback");
		expect(DOMAIN_SKILL.process).toBe("mes-process");
		expect(DOMAIN_SKILL.warehouse).toBe("mes-warehouse");
		expect(DOMAIN_SKILL.purchase).toBe("mes-purchase");
		expect(DOMAIN_SKILL.sales).toBe("mes-sales");
		expect(DOMAIN_SKILL.quality).toBe("mes-quality");
		expect(DOMAIN_SKILL.equipment).toBe("mes-equipment");
		// 没有专册的域回落到公共入口技能
		expect(DOMAIN_SKILL.masterData).toBe("mes-public");
		expect(DOMAIN_SKILL.scheduling).toBe("mes-public");
		expect(DOMAIN_SKILL.organization).toBe("mes-public");
		expect(DOMAIN_SKILL.approval).toBe("mes-public");
		expect(DOMAIN_SKILL.message).toBe("mes-public");
		expect(DOMAIN_SKILL.system).toBe("mes-public");
	});

	it("detects write tools from annotations, naming or known semantics", () => {
		expect(isWriteTool(readTool)).toBe(false);
		expect(isWriteTool(writeTool)).toBe(true);
		expect(isWriteTool({ name: "md_write", inputSchema: {} })).toBe(true);
		expect(isWriteTool({ name: "shortage_to_requisition", inputSchema: {} })).toBe(true);
		expect(isWriteTool({ name: "custom", inputSchema: {}, annotations: { readOnlyHint: false } })).toBe(true);
	});

	it("detects destructive tools from annotations", () => {
		expect(isDestructiveTool(writeTool)).toBe(true);
		expect(isDestructiveTool(readTool)).toBe(false);
	});

	it("classifies tools into query / create / update / delete operations", () => {
		expect(toolOperations(readTool)).toEqual(["query"]);
		expect(toolOperations(writeTool)).toEqual(["create", "update", "delete"]);
		expect(toolOperations({ name: "storage_write", description: "仓库设置", inputSchema: {} })).toEqual([
			"create",
			"update",
			"delete",
		]);
		expect(toolOperations({ name: "shortage_to_requisition", description: "缺料转采购申请", inputSchema: {} })).toEqual([
			"create",
		]);
		expect(toolOperations({ name: "approval_write", description: "审批", inputSchema: {} })).toEqual([
			"query",
			"update",
		]);
		for (const name of ["intent_order_write", "vendor_cert_write", "outsource_write"]) {
			expect(toolOperations({ name, description: "MCP 1.7 新增写枢纽", inputSchema: {} })).toEqual([
				"create",
				"update",
				"delete",
			]);
		}
		expect(
			toolOperations({
				name: "unknown_write",
				description: "未知写工具，新增并修改",
				inputSchema: {},
				annotations: { readOnlyHint: false },
			}),
		).toEqual(["create", "update"]);
	});

	it("prefixes and strips agent tool names", () => {
		expect(agentToolName("query_stock")).toBe("mes_query_stock");
		expect(mesToolNameOf("mes_query_stock")).toBe("query_stock");
		expect(mesToolNameOf("query_stock")).toBeNull();
	});

	it("enriches read tool descriptions with domain and skill hint only", () => {
		const description = buildToolDescription(readTool, MODEL_TEXT);
		expect(description).toContain("[涌思&城资MES · 仓储]");
		expect(description).toContain("查询库存现有量");
		expect(description).toContain("mes-warehouse");
		expect(description).not.toContain("confirm=true");
	});

	it("adds write and destructive rules for write tools", () => {
		const description = buildToolDescription(writeTool, MODEL_TEXT);
		expect(description).toContain("confirm=true");
		expect(description).toContain("destructiveHint");
		expect(description).toContain("mes-production");
	});

	it("extracts row arrays from common envelope shapes", () => {
		expect(extractRows({ rows: [1, 2] })).toEqual([1, 2]);
		expect(extractRows({ data: { list: [{ id: 1 }] } })).toBeNull();
		expect(extractRows({ list: [] })).toEqual([]);
		expect(extractRows([{ id: 1 }])).toEqual([{ id: 1 }]);
		expect(extractRows("nope")).toBeNull();
	});
});
