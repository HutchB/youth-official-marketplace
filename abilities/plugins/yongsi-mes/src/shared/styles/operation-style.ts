import type { ToolOperation } from "../../domain/tool-catalog.js";
import type { ToneName } from "./palette.js";

/** 工具操作标签（查 / 增 / 改 / 删）的图标与色调；改、删为高风险操作，用暖色 / 红色强调。 */
export const OPERATION_STYLE: Record<
	ToolOperation,
	{ icon: string; tone: ToneName; labelKey: string; descKey: string; risk: boolean }
> = {
	query: {
		icon: "icon-[solar--magnifer-line-duotone]",
		tone: "sky",
		labelKey: "tools.op.query",
		descKey: "tools.op.queryDesc",
		risk: false,
	},
	create: {
		icon: "icon-[solar--add-circle-linear]",
		tone: "emerald",
		labelKey: "tools.op.create",
		descKey: "tools.op.createDesc",
		risk: false,
	},
	update: {
		icon: "icon-[solar--pen-new-square-linear]",
		tone: "amber",
		labelKey: "tools.op.update",
		descKey: "tools.op.updateDesc",
		risk: true,
	},
	delete: {
		icon: "icon-[solar--trash-bin-trash-linear]",
		tone: "rose",
		labelKey: "tools.op.delete",
		descKey: "tools.op.deleteDesc",
		risk: true,
	},
};
