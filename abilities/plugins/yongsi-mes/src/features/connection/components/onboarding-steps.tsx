import { TONES } from "../../../shared/styles/palette.js";
import type { Translate } from "../../../shared/plugin-deps.js";

interface Step {
	titleKey: string;
	descKey: string;
	done: boolean;
	active: boolean;
}

/** 安装后的三步引导：填连接 → 保存并连接 → 开始使用（新会话 / 对话）。 */
export function OnboardingSteps({
	t,
	connected,
}: {
	t: Translate;
	connected: boolean;
}) {
	const steps: Step[] = [
		{ titleKey: "onboarding.step1.title", descKey: "onboarding.step1.desc", done: connected, active: !connected },
		{ titleKey: "onboarding.step2.title", descKey: "onboarding.step2.desc", done: connected, active: !connected },
		{ titleKey: "onboarding.step3.title", descKey: "onboarding.step3.desc", done: false, active: connected },
	];
	return (
		<ol className="grid gap-2 sm:grid-cols-3">
			{steps.map((step, index) => {
				const tone = step.done ? TONES.emerald : step.active ? TONES.sky : TONES.slate;
				return (
					<li key={step.titleKey} className="flex items-start gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5">
						<span
							className="mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
							style={{ background: tone.background, color: tone.color }}
						>
							{step.done ? <span className="icon-[solar--check-circle-bold]" /> : index + 1}
						</span>
						<div className="min-w-0">
							<div className="text-xs font-semibold text-foreground">{t(step.titleKey)}</div>
							<div className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{t(step.descKey)}</div>
						</div>
					</li>
				);
			})}
		</ol>
	);
}
