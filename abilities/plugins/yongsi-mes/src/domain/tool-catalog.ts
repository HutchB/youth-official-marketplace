import type { MesTool } from "./mes-types.js";

export type MesDomain =
	| "production"
	| "feedback"
	| "process"
	| "warehouse"
	| "purchase"
	| "sales"
	| "quality"
	| "equipment"
	| "masterData"
	| "scheduling"
	| "organization"
	| "approval"
	| "message"
	| "system";

export const MES_DOMAIN_ORDER: readonly MesDomain[] = [
	"production",
	"feedback",
	"process",
	"warehouse",
	"purchase",
	"sales",
	"quality",
	"equipment",
	"masterData",
	"scheduling",
	"organization",
	"approval",
	"message",
	"system",
];

/** 跨环节公共入口技能（申请/审批/消息/主数据），没有专册的域回落到它。 */
export const PUBLIC_SKILL = "mes-public";

/** 每个业务域对应的流程说明书（skill）。 */
export const DOMAIN_SKILL: Record<MesDomain, string> = {
	production: "mes-production",
	feedback: "mes-feedback",
	process: "mes-process",
	warehouse: "mes-warehouse",
	purchase: "mes-purchase",
	sales: "mes-sales",
	quality: "mes-quality",
	equipment: "mes-equipment",
	masterData: PUBLIC_SKILL,
	scheduling: PUBLIC_SKILL,
	organization: PUBLIC_SKILL,
	approval: PUBLIC_SKILL,
	message: PUBLIC_SKILL,
	system: PUBLIC_SKILL,
};

/** 按服务端 tools/list 的实际工具名划分业务域。 */
const TOOL_DOMAIN: Record<string, MesDomain> = {
	// 系统 / 打印
	check_login: "system",
	get_server_info: "system",
	// 组织架构（只读：选审核人）
	system_query: "organization",
	get_barcode_url: "warehouse",
	get_item_recpt_print_data: "warehouse",
	// 生产
	workorder_query: "production",
	workorder_write: "production",
	task_query: "production",
	task_write: "production",
	production_order_query: "production",
	production_order_write: "production",
	get_production_order_full: "production",
	trace_workorder: "production",
	issue_write: "production",
	rt_issue_write: "production",
	product_recpt_write: "production",
	bom_query: "production",
	bom_write: "production",
	shortage_to_requisition: "purchase",
	// 报工
	feedback_query: "feedback",
	feedback_write: "feedback",
	get_task_feedback: "feedback",
	// 工艺
	route_query: "process",
	route_write: "process",
	// 仓储
	query_stock: "warehouse",
	list_transaction: "warehouse",
	list_storage: "warehouse",
	storage_write: "warehouse",
	list_batch: "warehouse",
	list_roll: "warehouse",
	wm_doc_query: "warehouse",
	list_stock_alarm: "warehouse",
	prep_notice_query: "warehouse",
	prep_notice_write: "warehouse",
	misc_doc_write: "warehouse",
	outsource_write: "warehouse",
	// 质量
	pending_query: "quality",
	qc_doc_query: "quality",
	qc_doc_write: "quality",
	qc_base_query: "quality",
	qc_base_write: "quality",
	// 主数据
	item_query: "masterData",
	list_unit_measure: "masterData",
	md_write: "masterData",
	org_query: "masterData",
	partner_query: "masterData",
	partner_write: "masterData",
	// 采购
	purchase_query: "purchase",
	requisition_write: "purchase",
	purchase_order_write: "purchase",
	demand_write: "purchase",
	arrival_notice_query: "purchase",
	arrival_write: "purchase",
	item_recpt_write: "purchase",
	rt_vendor_query: "purchase",
	rt_vendor_write: "purchase",
	vendor_cert_write: "purchase",
	// 销售
	sales_order_query: "sales",
	sales_order_write: "sales",
	sales_refund_query: "sales",
	refund_write: "sales",
	intent_order_write: "sales",
	// 设备
	dv_query: "equipment",
	dv_write: "equipment",
	// 排班
	cal_query: "scheduling",
	cal_write: "scheduling",
	// 审批 / 消息
	approval_write: "approval",
	message_query: "message",
	message_write: "message",
};

export function domainOfTool(name: string): MesDomain {
	return TOOL_DOMAIN[name] ?? "system";
}

/** 写工具 = 服务端注解声明非只读/破坏性，或命名约定 `_write`，或已知的写语义工具。 */
export function isWriteTool(tool: MesTool): boolean {
	const annotations = tool.annotations;
	if (annotations?.readOnlyHint === false || annotations?.destructiveHint === true) return true;
	return /_write$/.test(tool.name) || tool.name === "shortage_to_requisition";
}

export function isDestructiveTool(tool: MesTool): boolean {
	return tool.annotations?.destructiveHint === true;
}

export type ToolOperation = "query" | "create" | "update" | "delete";

export const TOOL_OPERATION_ORDER: readonly ToolOperation[] = ["query", "create", "update", "delete"];

/**
 * 写工具支持的操作分类（增 / 改 / 删）。MES 服务的 annotations 只给 readOnlyHint /
 * destructiveHint，表达不出「增删改查」；这里按各工具 description 里的 action 语义
 * 维护一份显式表，MES 新增写工具时先看 description 再补表或走默认兜底。
 */
const WRITE_OPERATIONS: Record<string, readonly ToolOperation[]> = {
	cal_write: ["create", "update", "delete"],
	storage_write: ["create", "update", "delete"],
	qc_base_write: ["create", "update", "delete"],
	partner_write: ["create", "update", "delete"],
	dv_write: ["create", "update", "delete"],
	feedback_write: ["create", "update", "delete"],
	task_write: ["create", "update", "delete"],
	issue_write: ["create", "update", "delete"],
	product_recpt_write: ["create", "update", "delete"],
	misc_doc_write: ["create", "update", "delete"],
	qc_doc_write: ["create", "update", "delete"],
	requisition_write: ["create", "update", "delete"],
	arrival_write: ["create", "update"],
	prep_notice_write: ["update"],
	shortage_to_requisition: ["create"],
	production_order_write: ["update"],
	sales_order_write: ["create", "update", "delete"],
	purchase_order_write: ["create", "update"],
	demand_write: ["update"],
	approval_write: ["query", "update"],
	message_write: ["query", "create", "update", "delete"],
	route_write: ["create", "update", "delete"],
	md_write: ["create", "update", "delete"],
	workorder_write: ["create", "update", "delete"],
	item_recpt_write: ["create", "update", "delete"],
	rt_issue_write: ["create", "update", "delete"],
	bom_write: ["create", "update", "delete"],
	refund_write: ["create", "update", "delete"],
	rt_vendor_write: ["create", "update", "delete"],
	intent_order_write: ["create", "update", "delete"],
	vendor_cert_write: ["create", "update", "delete"],
	outsource_write: ["create", "update", "delete"],
};

/** 推断工具支持的操作集合：查 / 增 / 改 / 删。 */
export function toolOperations(tool: MesTool): ToolOperation[] {
	const mapped = WRITE_OPERATIONS[tool.name];
	if (mapped) return [...mapped];
	if (!isWriteTool(tool)) return ["query"];
	// 未知写工具无法确认是否有删除语义，默认只标「改」，避免漏标高危操作。
	const description = tool.description ?? "";
	const ops = new Set<ToolOperation>(["update"]);
	if (/\bcreate\b|新增|创建|新建/.test(description)) ops.add("create");
	return TOOL_OPERATION_ORDER.filter((operation) => ops.has(operation));
}

/** 模型可见的工具名；加前缀避免与其它插件或内置工具撞名。 */
export function agentToolName(mesToolName: string): string {
	return `mes_${mesToolName}`;
}

export function mesToolNameOf(agentName: string): string | null {
	return agentName.startsWith("mes_") ? agentName.slice(4) : null;
}

export interface ToolDescriptionText {
	domainLabel: (domain: MesDomain) => string;
	writeRule: string;
	destructiveRule: string;
	skillHint: (skill: string) => string;
}

export function buildToolDescription(tool: MesTool, text: ToolDescriptionText): string {
	const domain = domainOfTool(tool.name);
	const lines: string[] = [`[涌思&城资MES · ${text.domainLabel(domain)}]`, tool.description?.trim() ?? tool.name];
	if (isWriteTool(tool)) {
		lines.push(text.writeRule);
		if (isDestructiveTool(tool)) lines.push(text.destructiveRule);
	}
	lines.push(text.skillHint(DOMAIN_SKILL[domain]));
	return lines.join("\n");
}

/** 发给模型的固定中文说明：MES 服务端本身是中文业务系统，模型侧不随 UI 语言切换。 */
export const MODEL_TEXT: ToolDescriptionText = {
	domainLabel: (domain) => DOMAIN_LABEL[domain],
	writeRule:
		"写入纪律：先用查询工具拿到真实 ID → 向用户复述将写入的内容 → 用户明确同意后再传 confirm=true 调用；confirm 缺省时服务端直接拒绝。",
	destructiveRule:
		"该操作带 destructiveHint、可能不可逆：确认前说明影响；删除类只对草稿/已驳回等可逆状态执行并再次确认。",
	skillHint: (skill) => `完整流程与字段说明：先加载 ${skill} skill 再操作。`,
};

export const DOMAIN_LABEL: Record<MesDomain, string> = {
	production: "生产",
	feedback: "报工",
	process: "工艺",
	warehouse: "仓储",
	purchase: "采购",
	sales: "销售",
	quality: "质量",
	equipment: "设备",
	masterData: "主数据",
	scheduling: "排班",
	organization: "组织架构",
	approval: "审批",
	message: "消息",
	system: "系统",
};

/** 查询结果里常见的数据行字段名，按出现顺序取第一个命中的。 */
const ROW_KEYS = ["rows", "list", "records", "items", "data"] as const;

export function extractRows(data: unknown): unknown[] | null {
	if (Array.isArray(data)) return data;
	if (typeof data !== "object" || data === null) return null;
	const record = data as Record<string, unknown>;
	for (const key of ROW_KEYS) {
		const value = record[key];
		if (Array.isArray(value)) return value;
	}
	return null;
}
