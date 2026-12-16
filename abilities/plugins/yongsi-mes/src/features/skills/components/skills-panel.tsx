import { useMemo, useState } from "react";
import { MES_SKILLS, type MesSkillSpec } from "../../../domain/skill-catalog.js";
import { MES_SKILL_CONTENT } from "../../../domain/skill-content.js";
import { domainOfTool } from "../../../domain/tool-catalog.js";
import { IconTile } from "../../../shared/components/icon-tile.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import { DOMAIN_STYLE } from "../../../shared/styles/domain-style.js";
import { TONES } from "../../../shared/styles/palette.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";

const OVERVIEW_STYLE = { icon: "icon-[solar--document-text-linear]", tone: "sky" as const };

const AGENT_RULE_KEYS = ["skills.agentRule1", "skills.agentRule2", "skills.agentRule3"] as const;

/**
 * 工作台「技能」页：展示插件内置的 MES 专员、7 份流程说明书与 MCP 工具的配套关系。
 * 技能清单是随包静态数据（见 skill-catalog.ts），工具数来自当前已连接的工具目录。
 */
export function SkillsPanel({ deps }: { deps: MesUiDeps }) {
	const { runtime, t } = deps;
	const snapshot = useMesSnapshot(runtime);
	const tools = snapshot.state.tools;
	const [expanded, setExpanded] = useState<string | null>(null);
	const [openSource, setOpenSource] = useState<string | null>(null);

	const domainCounts = useMemo(() => {
		const counts = new Map<string, number>();
		for (const tool of tools) {
			const key = domainOfTool(tool.name);
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
		return counts;
	}, [tools]);

	const toolCountFor = (skill: MesSkillSpec): number =>
		skill.domain ? (domainCounts.get(skill.domain) ?? 0) : tools.length;

	return (
		<div className="flex flex-col gap-3.5">
			<div className="grid gap-3.5 lg:grid-cols-3">
				<section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2">
					<div className="flex items-start gap-3">
						<span
							className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
							style={{ background: "linear-gradient(135deg, #1e3a8a, #0ea5e9)" }}
						>
							<span className="icon-[solar--cpu-bolt-bold] text-xl" />
						</span>
						<div className="min-w-0 flex-1">
							<div className="flex flex-wrap items-center gap-2">
								<h3 className="text-sm font-semibold text-foreground">{t("agent.assistant.name")}</h3>
								<span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
									{t("skills.agentBadge")}
								</span>
							</div>
							<p className="mt-1 text-xs leading-5 text-muted-foreground">{t("agent.assistant.description")}</p>
						</div>
						<span className="shrink-0 rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
							@mes
						</span>
					</div>
					<div className="flex flex-wrap gap-1.5">
						{AGENT_RULE_KEYS.map((key) => (
							<span
								key={key}
								className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground"
							>
								<span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: TONES.emerald.color }} />
								{t(key)}
							</span>
						))}
					</div>
				</section>

				<section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm">
					<div className="text-xs font-semibold text-foreground">{t("skills.chainTitle")}</div>
					<div className="flex flex-wrap items-center gap-1.5">
						<span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground">
							<span className="icon-[solar--user-circle-linear] text-primary" />
							{t("skills.chainAgent")}
						</span>
						<span className="text-xs text-muted-foreground">→</span>
						<span className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-medium text-accent-foreground">
							<span className="icon-[solar--book-linear]" />
							{t("skills.chainSkills", { count: MES_SKILLS.length })}
						</span>
						<span className="text-xs text-muted-foreground">→</span>
						<span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground">
							<span className="icon-[solar--server-square-linear] text-primary" />
							{t("skills.chainTools", { count: tools.length })}
						</span>
					</div>
					<p className="text-xs leading-5 text-muted-foreground">{t("skills.chainNote")}</p>
				</section>
			</div>

			<div className="grid gap-3 md:grid-cols-2">
				{MES_SKILLS.map((skill) => {
					const style = skill.domain ? DOMAIN_STYLE[skill.domain] : OVERVIEW_STYLE;
					const open = expanded === skill.id;
					return (
						<article
							key={skill.id}
							className={`flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm ${skill.key === "overview" ? "md:col-span-2" : ""}`}
						>
							<div className="flex items-start gap-3">
								<IconTile icon={style.icon} tone={style.tone} />
								<div className="min-w-0">
									<div className="flex flex-wrap items-center gap-2">
										<h3 className="text-sm font-semibold text-foreground">{t(`skills.${skill.key}.name`)}</h3>
										<span
											className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
												skill.visible ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
											}`}
										>
											{t(skill.visible ? "skills.visible" : "skills.autoLoaded")}
										</span>
									</div>
									<div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{skill.id}</div>
								</div>
							</div>

							<p className="text-xs leading-5 text-muted-foreground">{t(`skills.${skill.key}.desc`)}</p>

							<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
								{skill.key === "overview" ? (
									<span>{t("skills.overviewFoot", { count: tools.length })}</span>
								) : (
									<>
										<span>{t("skills.toolCount", { count: toolCountFor(skill) })}</span>
										<span className="opacity-40">·</span>
										<span>{t("skills.writeConfirm")}</span>
									</>
								)}
								<span className="ml-auto inline-flex items-center gap-3">
									<button
										type="button"
										onClick={() => setOpenSource(openSource === skill.id ? null : skill.id)}
										className="inline-flex items-center gap-0.5 font-medium text-primary"
									>
										{t(openSource === skill.id ? "skills.hideSource" : "skills.viewSource")}
									</button>
									{skill.steps.length > 0 ? (
										<button
											type="button"
											onClick={() => setExpanded(open ? null : skill.id)}
											className="inline-flex items-center gap-0.5 font-medium text-primary"
										>
											{t(open ? "tools.collapse" : "skills.viewFlow")}
											<span
												className={`icon-[solar--alt-arrow-down-linear] transition-transform ${open ? "rotate-180" : ""}`}
											/>
										</button>
									) : null}
								</span>
							</div>

							{open ? (
								<div className="flex flex-col gap-2.5 border-t border-dashed border-border pt-3">
									<div className="flex flex-wrap items-center gap-1.5">
										{skill.steps.map((step, index) => (
											<span key={step} className="inline-flex items-center gap-1.5">
												<span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-foreground">
													<span className="mr-1 font-semibold text-muted-foreground">{index + 1}</span>
													{t(`skills.step.${step}`)}
												</span>
												{index < skill.steps.length - 1 ? (
													<span className="text-[10px] text-muted-foreground opacity-60">→</span>
												) : null}
											</span>
										))}
									</div>
									{skill.writeTools.length > 0 ? (
										<div className="flex flex-wrap items-center gap-1.5">
											<span className="text-[11px] text-muted-foreground">{t("skills.writeTools")}</span>
											{skill.writeTools.map((name) => (
												<code key={name} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground">
													{name}
												</code>
											))}
										</div>
									) : null}
								</div>
							) : null}

							{openSource === skill.id ? (
								<div className="flex flex-col gap-2 border-t border-dashed border-border pt-3">
									<div className="flex flex-wrap items-center justify-between gap-2">
										<span className="text-[11px] font-medium text-muted-foreground">{t("skills.sourceLabel")}</span>
										<span className="font-mono text-[10px] text-muted-foreground">
											agent/skills/{skill.id}/SKILL.md
										</span>
									</div>
									<pre className="mes-scroll max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 font-mono text-[11px] leading-5 text-foreground">
										{MES_SKILL_CONTENT[skill.key]}
									</pre>
								</div>
							) : null}
						</article>
					);
				})}
			</div>

			<p className="text-center text-[11px] leading-5 text-muted-foreground">{t("skills.footnote")}</p>
		</div>
	);
}
