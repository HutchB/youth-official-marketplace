import { MES_SKILLS } from "../../../domain/skill-catalog.js";
import type { Translate } from "../../../shared/plugin-deps.js";
import { TONES, type ToneName } from "../../../shared/styles/palette.js";

const FLOW_STEPS: readonly { icon: string; tone: ToneName; labelKey: string }[] = [
	{ icon: "icon-[solar--chat-round-dots-linear]", tone: "sky", labelKey: "skills.howStepAsk" },
	{ icon: "icon-[solar--book-bookmark-linear]", tone: "violet", labelKey: "skills.howStepPlaybook" },
	{ icon: "icon-[solar--server-square-linear]", tone: "emerald", labelKey: "skills.howStepTool" },
	{ icon: "icon-[solar--shield-check-linear]", tone: "amber", labelKey: "skills.howStepConfirm" },
];

/** 技能页顶部的协作方式说明：提问 → 加载说明书 → 调用工具 → 写入确认，不含任何智能体角色。 */
export function SkillsOverviewStrip({ t, toolCount }: { t: Translate; toolCount: number }) {
	return (
		<section className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<h2 className="text-[13px] font-semibold text-foreground">{t("skills.howTitle")}</h2>
					<p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
						{t("skills.subtitle", { skills: MES_SKILLS.length, tools: toolCount })}
					</p>
				</div>
				<div className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
					<span className="rounded-full bg-muted px-2 py-0.5 font-semibold tabular-nums">
						{t("skills.countSkills", { count: MES_SKILLS.length })}
					</span>
					<span className="rounded-full bg-muted px-2 py-0.5 font-semibold tabular-nums">
						{t("skills.countTools", { count: toolCount })}
					</span>
				</div>
			</div>
			<ol className="flex flex-wrap items-center gap-x-2 gap-y-2">
				{FLOW_STEPS.map((step, index) => (
					<li key={step.labelKey} className="flex items-center gap-2">
						<span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[12px] text-foreground">
							<span className={step.icon} style={{ color: TONES[step.tone].color }} />
							{t(step.labelKey)}
						</span>
						{index < FLOW_STEPS.length - 1 ? (
							<span className="icon-[solar--arrow-right-linear] text-[11px] text-muted-foreground" />
						) : null}
					</li>
				))}
			</ol>
		</section>
	);
}
