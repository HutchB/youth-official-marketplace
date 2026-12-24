import { useMemo, useState } from "react";
import { MES_SKILLS } from "../../../domain/skill-catalog.js";
import { domainOfTool } from "../../../domain/tool-catalog.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";
import { SkillCatalogList } from "./skill-catalog-list.js";
import { SkillDetailCard } from "./skill-detail-card.js";
import { SkillsOverviewStrip } from "./skills-overview-strip.js";

const DEFAULT_SKILL_ID = MES_SKILLS.find((skill) => skill.visible)?.id ?? MES_SKILLS[0].id;

/**
 * 工作台「技能」页：说明协作方式，并以目录 + 详情两栏展示 9 份流程说明书。
 * 清单是随包静态数据（见 skill-catalog.ts），工具数来自当前已连接的工具目录。
 */
export function SkillsPanel({ deps }: { deps: MesUiDeps }) {
	const { runtime, t } = deps;
	const snapshot = useMesSnapshot(runtime);
	const tools = snapshot.state.tools;
	const [selectedId, setSelectedId] = useState(DEFAULT_SKILL_ID);
	const selected = MES_SKILLS.find((skill) => skill.id === selectedId) ?? MES_SKILLS[0];

	const domainCounts = useMemo(() => {
		const counts = new Map<string, number>();
		for (const tool of tools) {
			const key = domainOfTool(tool.name);
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
		return counts;
	}, [tools]);

	const toolCountFor = (domain: string | null): number => (domain ? (domainCounts.get(domain) ?? 0) : tools.length);

	return (
		<div className="flex flex-col gap-4">
			<SkillsOverviewStrip t={t} toolCount={tools.length} />

			<div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
				<SkillCatalogList skills={MES_SKILLS} selectedId={selected.id} onSelect={setSelectedId} t={t} />
				<SkillDetailCard key={selected.id} skill={selected} toolCount={toolCountFor(selected.domain)} t={t} />
			</div>

			<p className="text-center text-[11px] leading-5 text-muted-foreground">{t("skills.footnote")}</p>
		</div>
	);
}
