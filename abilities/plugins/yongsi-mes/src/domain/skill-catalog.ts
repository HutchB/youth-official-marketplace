import type { MesDomain } from "./tool-catalog.js";

/**
 * 内置技能清单：与 `agent/skills/<id>/SKILL.md` 及 `plugin.json#agent.skillPresentation` 保持一致。
 * 工作台「技能」页用目录 + 详情展示 9 份流程说明书及其与 MES 工具的配套关系；
 * 新增 / 改名 SKILL.md 时同步这里与 locales 的 `skills.*` 文案。
 * 技能包来源：mes-mcp 1.8.0 的 `skill/`（`mes-*`，按业务域拆分，`mes-public` 为跨环节公共入口并额外保留插件入口工作方式）。
 */
export type SkillKey =
	| "public"
	| "production"
	| "feedback"
	| "process"
	| "warehouse"
	| "purchase"
	| "sales"
	| "quality"
	| "equipment";

export interface MesSkillSpec {
	/** SKILL.md frontmatter 里的稳定 Skill 名。 */
	id: string;
	key: SkillKey;
	/** 归属业务域；public 覆盖申请/审批/消息/主数据等跨环节能力，为 null。 */
	domain: MesDomain | null;
	/** 是否在宿主产品入口对用户可见（对应 plugin.json skillPresentation）。 */
	visible: boolean;
	/** 主链路步骤（locales `skills.step.*` 的后缀）。 */
	steps: readonly string[];
	/** 该域涉及的写入工具（MES MCP 原始工具名，用于展开详情展示）。 */
	writeTools: readonly string[];
}

export const MES_SKILLS: readonly MesSkillSpec[] = [
	{
		id: "mes-public",
		key: "public",
		domain: null,
		visible: true,
		steps: ["apply", "approve", "message", "masterData"],
		writeTools: ["requisition_write", "approval_write", "message_write", "md_write"],
	},
	{
		id: "mes-production",
		key: "production",
		domain: "production",
		visible: false,
		steps: ["fulfill", "prodOrder", "workorder", "schedule", "adjust", "task", "change"],
		writeTools: [
			"production_order_write",
			"workorder_write",
			"task_write",
			"bom_write",
			"outsource_write",
			"shortage_to_requisition",
		],
	},
	{
		id: "mes-feedback",
		key: "feedback",
		domain: "feedback",
		visible: false,
		steps: ["query", "entry", "submit", "post", "hours"],
		writeTools: ["feedback_write"],
	},
	{
		id: "mes-process",
		key: "process",
		domain: "process",
		visible: false,
		steps: ["query", "addOperation", "addRoute", "addClass"],
		writeTools: ["route_write"],
	},
	{
		id: "mes-warehouse",
		key: "warehouse",
		domain: "warehouse",
		visible: false,
		steps: ["checkStock", "aging", "prep", "issue", "rtIssue", "productReceipt", "itemReceipt", "outsource", "miscDocs"],
		writeTools: [
			"issue_write",
			"rt_issue_write",
			"product_recpt_write",
			"item_recpt_write",
			"misc_doc_write",
			"prep_notice_write",
			"storage_write",
			"outsource_write",
		],
	},
	{
		id: "mes-purchase",
		key: "purchase",
		domain: "purchase",
		visible: false,
		steps: ["demandPool", "order", "arrival", "itemReceipt", "returnInvoice", "vendorCert"],
		writeTools: [
			"purchase_order_write",
			"demand_write",
			"arrival_write",
			"rt_vendor_write",
			"item_recpt_write",
			"vendor_cert_write",
		],
	},
	{
		id: "mes-sales",
		key: "sales",
		domain: "sales",
		visible: false,
		steps: ["intent", "createOrder", "confirmOrder", "productionOrder", "ship", "refund", "payment"],
		writeTools: ["intent_order_write", "sales_order_write", "refund_write", "partner_write"],
	},
	{
		id: "mes-quality",
		key: "quality",
		domain: "quality",
		visible: false,
		steps: ["pendingInspect", "createSubmit", "startInspect", "completeInspect", "recptApply"],
		writeTools: ["qc_doc_write", "qc_base_write"],
	},
	{
		id: "mes-equipment",
		key: "equipment",
		domain: "equipment",
		visible: false,
		steps: ["query", "upkeep", "repair"],
		writeTools: ["dv_write"],
	},
];
