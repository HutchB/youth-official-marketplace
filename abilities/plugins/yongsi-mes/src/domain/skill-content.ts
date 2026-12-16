import masterData from "../../agent/skills/yongsi-mes-master-data/SKILL.md?raw";
import overview from "../../agent/skills/yongsi-mes-overview/SKILL.md?raw";
import production from "../../agent/skills/yongsi-mes-production/SKILL.md?raw";
import purchase from "../../agent/skills/yongsi-mes-purchase/SKILL.md?raw";
import quality from "../../agent/skills/yongsi-mes-quality/SKILL.md?raw";
import sales from "../../agent/skills/yongsi-mes-sales/SKILL.md?raw";
import warehouse from "../../agent/skills/yongsi-mes-warehouse/SKILL.md?raw";
import type { SkillKey } from "./skill-catalog.js";

/**
 * 技能原文（构建时以 `?raw` 直接引入 `agent/skills/* /SKILL.md`，与随包说明书始终同步）。
 * 工作台「技能」页的「查看原文」面板展示的就是这份内容。
 */
export const MES_SKILL_CONTENT: Record<SkillKey, string> = {
	overview,
	production,
	warehouse,
	purchase,
	sales,
	quality,
	masterData,
};
