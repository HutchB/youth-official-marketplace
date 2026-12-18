import equipment from "../../agent/skills/mes-equipment/SKILL.md?raw";
import feedback from "../../agent/skills/mes-feedback/SKILL.md?raw";
import process from "../../agent/skills/mes-process/SKILL.md?raw";
import production from "../../agent/skills/mes-production/SKILL.md?raw";
import publicSkill from "../../agent/skills/mes-public/SKILL.md?raw";
import purchase from "../../agent/skills/mes-purchase/SKILL.md?raw";
import quality from "../../agent/skills/mes-quality/SKILL.md?raw";
import sales from "../../agent/skills/mes-sales/SKILL.md?raw";
import warehouse from "../../agent/skills/mes-warehouse/SKILL.md?raw";
import type { SkillKey } from "./skill-catalog.js";

/**
 * 技能原文（构建时以 `?raw` 直接引入 `agent/skills/* /SKILL.md`，与随包说明书始终同步）。
 * 工作台「技能」页的「查看原文」面板展示的就是这份内容。
 */
export const MES_SKILL_CONTENT: Record<SkillKey, string> = {
	public: publicSkill,
	production,
	feedback,
	process,
	warehouse,
	purchase,
	sales,
	quality,
	equipment,
};
