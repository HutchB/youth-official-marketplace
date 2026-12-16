import type { MesDomain } from "./tool-catalog.js";

/**
 * 内置技能清单：与 `agent/skills/<id>/SKILL.md` 及 `plugin.json#agent.skillPresentation` 保持一致。
 * 工作台「技能」页用它展示配套的流程说明书与 MES 专员的关系；
 * 新增 / 改名 SKILL.md 时同步这里与 locales 的 `skills.*` 文案。
 */
export type SkillKey = "overview" | "production" | "warehouse" | "purchase" | "sales" | "quality" | "masterData";

export interface MesSkillSpec {
	/** SKILL.md frontmatter 里的稳定 Skill 名。 */
	id: string;
	key: SkillKey;
	/** 归属业务域；overview 覆盖全部业务域，为 null。 */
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
		id: "yongsi-mes-overview",
		key: "overview",
		domain: null,
		visible: true,
		steps: [],
		writeTools: [],
	},
	{
		id: "yongsi-mes-production",
		key: "production",
		domain: "production",
		visible: false,
		steps: ["confirm", "schedule", "issue", "feedback", "finish", "productReceipt"],
		writeTools: [
			"workorder_write",
			"production_order_write",
			"task_write",
			"feedback_write",
			"issue_write",
			"rt_issue_write",
			"product_recpt_write",
			"route_write",
		],
	},
	{
		id: "yongsi-mes-warehouse",
		key: "warehouse",
		domain: "warehouse",
		visible: false,
		steps: ["checkStock", "traceBatch", "processDocs", "stocktakeAlarm"],
		writeTools: ["storage_write", "misc_doc_write", "prep_notice_write"],
	},
	{
		id: "yongsi-mes-purchase",
		key: "purchase",
		domain: "purchase",
		visible: false,
		steps: ["requisition", "approve", "order", "arrival", "itemReceipt"],
		writeTools: [
			"requisition_write",
			"demand_write",
			"purchase_order_write",
			"arrival_write",
			"item_recpt_write",
			"rt_vendor_write",
			"shortage_to_requisition",
		],
	},
	{
		id: "yongsi-mes-sales",
		key: "sales",
		domain: "sales",
		visible: false,
		steps: ["createOrder", "confirmOrder", "productionOrder", "ship", "payment"],
		writeTools: ["sales_order_write", "refund_write"],
	},
	{
		id: "yongsi-mes-quality",
		key: "quality",
		domain: "quality",
		visible: false,
		steps: ["pendingInspect", "createSubmit", "startInspect", "completeInspect"],
		writeTools: ["qc_doc_write", "qc_base_write"],
	},
	{
		id: "yongsi-mes-master-data",
		key: "masterData",
		domain: "masterData",
		visible: false,
		steps: ["nextCode", "restateFields", "create", "addSpec", "verify"],
		writeTools: ["md_write", "partner_write", "bom_write", "route_write"],
	},
];
