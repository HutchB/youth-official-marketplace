import type { MesSkillSpec } from "../../../domain/skill-catalog.js";
import { IconTile } from "../../../shared/components/icon-tile.js";
import { skillStyle } from "../../../shared/styles/domain-style.js";
import type { Translate } from "../../../shared/plugin-deps.js";

/** 技能页左侧目录：对话入口与按域自动加载的说明书分组，点击切换右侧详情。 */
export function SkillCatalogList({
	skills,
	selectedId,
	onSelect,
	t,
}: {
	skills: readonly MesSkillSpec[];
	selectedId: string;
	onSelect: (id: string) => void;
	t: Translate;
}) {
	const entrySkills = skills.filter((skill) => skill.visible);
	const domainSkills = skills.filter((skill) => !skill.visible);

	return (
		<section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
			<div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
				<h2 className="text-[13px] font-semibold text-foreground">{t("skills.catalogTitle")}</h2>
				<span className="text-[11px] tabular-nums text-muted-foreground">
					{t("skills.catalogCount", { count: skills.length })}
				</span>
			</div>
			<div className="mes-scroll flex max-h-[600px] flex-col gap-1 overflow-y-auto p-2">
				{entrySkills.length > 0 ? (
					<SkillListGroup
						label={t("skills.entryGroup")}
						skills={entrySkills}
						selectedId={selectedId}
						onSelect={onSelect}
						t={t}
					/>
				) : null}
				<SkillListGroup
					label={t("skills.domainGroup")}
					skills={domainSkills}
					selectedId={selectedId}
					onSelect={onSelect}
					t={t}
				/>
			</div>
		</section>
	);
}

function SkillListGroup({
	label,
	skills,
	selectedId,
	onSelect,
	t,
}: {
	label: string;
	skills: readonly MesSkillSpec[];
	selectedId: string;
	onSelect: (id: string) => void;
	t: Translate;
}) {
	return (
		<div className="flex flex-col gap-0.5">
			<div className="px-2.5 pb-1 pt-2 text-[11px] font-semibold text-muted-foreground">{label}</div>
			{skills.map((skill) => {
				const style = skillStyle(skill);
				const active = skill.id === selectedId;
				return (
					<button
						key={skill.id}
						type="button"
						aria-pressed={active}
						onClick={() => onSelect(skill.id)}
						className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
							active ? "" : "hover:bg-muted"
						}`}
						style={
							active
								? {
										background: "color-mix(in srgb, var(--primary) 8%, transparent)",
										boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--primary) 32%, transparent)",
									}
								: undefined
						}
					>
						<IconTile icon={style.icon} tone={style.tone} size="sm" />
						<span className="min-w-0 flex-1">
							<span className={`block truncate text-[13px] leading-5 text-foreground ${active ? "font-semibold" : ""}`}>
								{t(`skills.${skill.key}.name`)}
							</span>
							<span className="mt-0.5 block truncate text-[11px] leading-4 text-muted-foreground">
								{t(`skills.${skill.key}.desc`)}
							</span>
						</span>
						{skill.steps.length > 0 ? (
							<span className="mt-0.5 shrink-0 text-[10px] tabular-nums text-muted-foreground">
								{t("skills.stepCountShort", { count: skill.steps.length })}
							</span>
						) : null}
					</button>
				);
			})}
		</div>
	);
}
