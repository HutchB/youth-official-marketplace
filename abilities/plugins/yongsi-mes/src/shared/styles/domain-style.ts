import type { MesDomain } from "../../domain/tool-catalog.js";
import type { ToneName } from "./palette.js";

/** 业务域的图标与色调（流程库、工具清单共用）。 */
export const DOMAIN_STYLE: Record<MesDomain, { icon: string; tone: ToneName }> = {
	production: { icon: "icon-[solar--cpu-bolt-linear]", tone: "sky" },
	feedback: { icon: "icon-[solar--stopwatch-linear]", tone: "emerald" },
	process: { icon: "icon-[solar--transmission-linear]", tone: "violet" },
	warehouse: { icon: "icon-[solar--box-linear]", tone: "amber" },
	purchase: { icon: "icon-[solar--cart-large-2-linear]", tone: "violet" },
	sales: { icon: "icon-[solar--bag-smile-linear]", tone: "emerald" },
	quality: { icon: "icon-[solar--shield-check-linear]", tone: "rose" },
	equipment: { icon: "icon-[solar--settings-linear]", tone: "slate" },
	masterData: { icon: "icon-[solar--database-linear]", tone: "sky" },
	scheduling: { icon: "icon-[solar--calendar-linear]", tone: "violet" },
	organization: { icon: "icon-[solar--users-group-rounded-linear]", tone: "sky" },
	approval: { icon: "icon-[solar--checklist-linear]", tone: "amber" },
	message: { icon: "icon-[solar--letter-linear]", tone: "slate" },
	system: { icon: "icon-[solar--server-linear]", tone: "slate" },
};

/** 公共事务说明书（对话入口）不属于单个业务域，用文档图标与天蓝色。 */
export const PUBLIC_SKILL_STYLE: { icon: string; tone: ToneName } = {
	icon: "icon-[solar--document-text-linear]",
	tone: "sky",
};

/** 说明书列表/详情共用的图标与色调。 */
export function skillStyle(skill: { domain: MesDomain | null }): { icon: string; tone: ToneName } {
	return skill.domain ? DOMAIN_STYLE[skill.domain] : PUBLIC_SKILL_STYLE;
}
