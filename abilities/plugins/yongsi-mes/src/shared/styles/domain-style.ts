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
	approval: { icon: "icon-[solar--checklist-linear]", tone: "amber" },
	message: { icon: "icon-[solar--letter-linear]", tone: "slate" },
	system: { icon: "icon-[solar--server-linear]", tone: "slate" },
};
