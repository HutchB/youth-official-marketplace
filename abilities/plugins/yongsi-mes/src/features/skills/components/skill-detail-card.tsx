import { useState } from "react";
import type { MesSkillSpec } from "../../../domain/skill-catalog.js";
import { MES_SKILL_CONTENT } from "../../../domain/skill-content.js";
import { IconTile } from "../../../shared/components/icon-tile.js";
import { skillStyle } from "../../../shared/styles/domain-style.js";
import type { Translate } from "../../../shared/plugin-deps.js";

/** 技能详情：所选说明书的描述、流程步骤、主要写入工具与 SKILL.md 原文。 */
export function SkillDetailCard({
	skill,
	toolCount,
	t,
}: {
	skill: MesSkillSpec;
	toolCount: number;
	t: Translate;
}) {
	const [showSource, setShowSource] = useState(false);
	const style = skillStyle(skill);

	return (
		<article className="flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-5">
			<header className="flex items-start gap-3">
				<IconTile icon={style.icon} tone={style.tone} size="lg" />
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="text-[16px] font-semibold leading-6 tracking-tight text-foreground">
							{t(`skills.${skill.key}.name`)}
						</h2>
						<span
							className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
								skill.visible ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
							}`}
						>
							{t(skill.visible ? "skills.visible" : "skills.autoLoaded")}
						</span>
					</div>
					<div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
						<span className="font-mono">{skill.id}</span>
						<span className="opacity-40">·</span>
						<span>{t("skills.toolCount", { count: toolCount })}</span>
						{skill.steps.length > 0 ? (
							<>
								<span className="opacity-40">·</span>
								<span>{t("skills.stepCount", { count: skill.steps.length })}</span>
							</>
						) : null}
					</div>
				</div>
			</header>

			<p className="text-[13px] leading-6 text-muted-foreground">{t(`skills.${skill.key}.desc`)}</p>

			{skill.steps.length > 0 ? (
				<section className="flex flex-col gap-2 border-t border-border pt-4">
					<h3 className="text-[12px] font-semibold text-foreground">{t("skills.flowTitle")}</h3>
					<ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
						{skill.steps.map((step, index) => (
							<li key={step} className="flex items-center gap-1.5">
								<span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1 text-[12px] text-foreground">
									<span className="flex h-4 w-4 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
										{index + 1}
									</span>
									{t(`skills.step.${step}`)}
								</span>
								{index < skill.steps.length - 1 ? (
									<span className="icon-[solar--arrow-right-linear] text-[11px] text-muted-foreground" />
								) : null}
							</li>
						))}
					</ol>
				</section>
			) : null}

			{skill.writeTools.length > 0 ? (
				<section className="flex flex-col gap-2 border-t border-border pt-4">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h3 className="text-[12px] font-semibold text-foreground">{t("skills.writeTools")}</h3>
						<span className="text-[11px] text-muted-foreground">{t("skills.writeToolsNote")}</span>
					</div>
					<div className="flex flex-wrap items-center gap-1.5">
						{skill.writeTools.map((name) => (
							<code key={name} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
								{name}
							</code>
						))}
					</div>
				</section>
			) : null}

			<section className="flex flex-col gap-2 border-t border-border pt-4">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="font-mono text-[11px] text-muted-foreground">agent/skills/{skill.id}/SKILL.md</span>
					<button
						type="button"
						onClick={() => setShowSource((value) => !value)}
						className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-primary"
					>
						{t(showSource ? "skills.hideSource" : "skills.viewSource")}
						<span
							className={`icon-[solar--alt-arrow-down-linear] text-[12px] transition-transform ${showSource ? "rotate-180" : ""}`}
						/>
					</button>
				</div>
				{showSource ? (
					<div className="flex flex-col gap-1.5">
						<span className="text-[11px] font-semibold text-muted-foreground">{t("skills.sourceLabel")}</span>
						<pre className="mes-scroll max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted p-3 font-mono text-[11px] leading-5 text-foreground">
							{MES_SKILL_CONTENT[skill.key]}
						</pre>
					</div>
				) : null}
			</section>
		</article>
	);
}
