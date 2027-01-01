import { useTranslation } from "@vetta-org/plugin-sdk";
import type { ReactElement } from "react";
import type { Deployment } from "../../../domain/vercel-types";
import { isProduction } from "../../../domain/vercel-types";
import { StatusDot } from "../../../shared/components/status-dot";
import { formatRelative } from "../../../shared/formatters/local-time";
import { deploymentTone, TONE_TEXT } from "../../../shared/state/tone";
import { buildTime, deploymentTitle, environmentLabel, stateLabel } from "../services/deployment-text";

export function DeploymentRow({
	deployment,
	live,
	selected = false,
	showProject = true,
	now,
	onOpen,
}: {
	deployment: Deployment;
	/** This is the version visitors get. */
	live: boolean;
	selected?: boolean;
	showProject?: boolean;
	now: number;
	onOpen: (deployment: Deployment) => void;
}): ReactElement {
	const { t, locale } = useTranslation();
	const tone = deploymentTone(deployment);
	const state = stateLabel(deployment.state, t);
	const duration = buildTime(deployment, now);
	const title = deploymentTitle(deployment, t);
	return (
		<button
			type="button"
			aria-current={selected ? "true" : undefined}
			onClick={() => onOpen(deployment)}
			className={`flex w-full min-w-0 flex-col gap-1 rounded-lg px-2 py-1.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${selected ? "bg-accent/70" : "hover:bg-accent/40"}`}
		>
			<span className="flex w-full min-w-0 items-center gap-2">
				<StatusDot tone={tone} label={state} />
				<span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground/90" title={title}>
					{title}
				</span>
				{live ? (
					<span className={`shrink-0 text-[10.5px] font-medium ${TONE_TEXT.ok}`}>{t("deployment.live")}</span>
				) : tone === "ok" ? null : (
					<span className={`shrink-0 text-[10.5px] font-medium ${TONE_TEXT[tone]}`}>{state}</span>
				)}
			</span>
			<span className="flex w-full min-w-0 items-center gap-1.5 pl-3.5 text-[11px] text-muted-foreground/80">
				<span className="min-w-0 flex-1 truncate">
					{[
						showProject ? deployment.projectName : null,
						deployment.commit?.branch,
						isProduction(deployment) && live ? null : environmentLabel(deployment.target, t),
					]
						.filter(Boolean)
						.join(" · ")}
				</span>
				{duration ? (
					<span className="shrink-0 font-mono text-[10.5px] tabular-nums" title={t("deployment.buildTime")}>
						{duration}
					</span>
				) : null}
				<span className="shrink-0 text-[10.5px] tabular-nums">{formatRelative(deployment.createdAt, locale, now)}</span>
			</span>
		</button>
	);
}
