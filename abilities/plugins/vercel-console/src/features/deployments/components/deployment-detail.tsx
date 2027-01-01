import { useTranslation } from "@vetta-org/plugin-sdk";
import { SegmentedControl } from "@vetta-org/theme-ui/plugin-ui";
import { Button, Spin } from "@vetta-org/ui";
import { type ReactElement, useState } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import { availableActions, type DeploymentAction } from "../../../domain/deployment-actions";
import { type Deployment, isActive, type Team } from "../../../domain/vercel-types";
import { EmptyState } from "../../../shared/components/empty-state";
import { StatusDot } from "../../../shared/components/status-dot";
import { formatRelative } from "../../../shared/formatters/local-time";
import { useNow } from "../../../shared/hooks/use-now";
import { useObservable } from "../../../shared/state/observable";
import { deploymentTone, TONE_TEXT } from "../../../shared/state/tone";
import { useLoaded } from "../hooks/use-loaded";
import { buildTime, deploymentTitle, environmentLabel, stateLabel } from "../services/deployment-text";
import { buildHandoffPrompt } from "../services/handoff-prompt";
import { BuildLogSection } from "./build-log-section";
import { DeploymentInfoSection } from "./deployment-info-section";
import { OperationDialog } from "./operation-dialog";
import { RuntimeLogSection } from "./runtime-log-section";

export const SECTIONS = ["build", "runtime", "info"] as const;
export type DeploymentSection = (typeof SECTIONS)[number];
const POLL_MS = 5_000;

export function DeploymentDetail({
	deck,
	deploymentId,
	team,
	section,
	onSectionChange,
}: {
	deck: ConsoleDeck;
	deploymentId: string;
	team: Team | null;
	section: DeploymentSection;
	onSectionChange: (section: DeploymentSection) => void;
}): ReactElement {
	const { t } = useTranslation();
	const revision = useObservable(deck.store.revision);
	const [active, setActive] = useState(false);
	const loaded = useLoaded(
		`${deploymentId}|${revision}`,
		async () => {
			const deployment = await deck.client.deployment(deploymentId, team);
			const project = await deck.client.project(deployment.projectId, team).catch(() => null);
			setActive(isActive(deployment));
			return { deployment, project };
		},
		active ? POLL_MS : null,
	);
	const [kept, setKept] = useState(loaded.value);
	if (loaded.value && loaded.value !== kept) setKept(loaded.value);
	// While it is fetched again after a change, keep showing what we had.
	const shown = loaded.value ?? kept;

	if (!shown)
		return loaded.failure ? (
			<EmptyState
				icon="icon-[solar--danger-triangle-linear]"
				title={t(`failure.${loaded.failure.kind}.title`)}
				detail={loaded.failure.detail || t(`failure.${loaded.failure.kind}.detail`)}
			>
				<Button variant="secondary" size="sm" onClick={loaded.reload}>
					{t("common.retry")}
				</Button>
			</EmptyState>
		) : (
			<div className="flex h-full items-center justify-center">
				<Spin size="sm" label={t("deployments.loading")} className="text-muted-foreground" />
			</div>
		);
	return <Detail deck={deck} team={team} {...shown} section={section} onSectionChange={onSectionChange} />;
}

function Detail({
	deck,
	team,
	deployment,
	project,
	section,
	onSectionChange,
}: {
	deck: ConsoleDeck;
	team: Team | null;
	deployment: Deployment;
	project: Awaited<ReturnType<ConsoleDeck["client"]["project"]>> | null;
	section: DeploymentSection;
	onSectionChange: (section: DeploymentSection) => void;
}): ReactElement {
	const { t, locale } = useTranslation();
	const building = isActive(deployment);
	const now = useNow(building ? 1_000 : 15_000);
	const records = useObservable(deck.gate.records);
	const [asking, setAsking] = useState<DeploymentAction | null>(null);
	const [handing, setHanding] = useState(false);
	const log = useLoaded(
		`${deployment.id}|${deployment.state}`,
		() => deck.client.buildLog(deployment.id, team),
		building ? POLL_MS : null,
	);
	const tone = deploymentTone(deployment);
	const live = project?.production?.id === deployment.id;
	const failed = deployment.state === "ERROR";
	const running = records.find((record) => record.status === "running" && record.sourceId === deployment.id);
	const actions = availableActions(deployment, project);

	const handOver = async (): Promise<void> => {
		setHanding(true);
		try {
			const lines = log.value ?? (await deck.client.buildLog(deployment.id, team).catch(() => []));
			await deck.handToAgent(deployment.projectId, buildHandoffPrompt(deployment, lines, locale));
		} finally {
			setHanding(false);
		}
	};

	return (
		<div className="flex h-full min-h-0 flex-col">
			<header className="flex shrink-0 flex-col gap-3 px-4 pb-3 pt-3.5">
				<div className="min-w-0">
					<h1 className="line-clamp-2 text-[15px] font-medium leading-snug text-foreground">
						{deploymentTitle(deployment, t)}
					</h1>
					<p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground">
						<span className={`flex items-center gap-1.5 font-medium ${TONE_TEXT[tone]}`}>
							<StatusDot tone={tone} />
							{live ? t("deployment.live") : stateLabel(deployment.state, t)}
						</span>
						<span>{deployment.projectName}</span>
						<span>{environmentLabel(deployment.target, t)}</span>
						{deployment.commit?.branch ? (
							<span className="font-mono text-[11px]">{deployment.commit.branch}</span>
						) : null}
						<span>{formatRelative(deployment.createdAt, locale, now)}</span>
						{buildTime(deployment, now) ? (
							<span className="tabular-nums">{t("deployment.took", { time: buildTime(deployment, now)! })}</span>
						) : null}
					</p>
				</div>
				{deployment.errorMessage ? (
					<p className="rounded-md bg-red-500/[0.08] px-3 py-2 text-[12.5px] leading-relaxed text-red-700 [overflow-wrap:anywhere] dark:text-red-300">
						{deployment.errorMessage}
					</p>
				) : null}
				<div className="flex flex-wrap items-center gap-1.5">
					{failed ? (
						<Button size="sm" variant="primary" disabled={handing} onClick={() => void handOver()}>
							<span aria-hidden="true" className="icon-[solar--chat-round-line-linear] size-3.5" />
							{t("action.handoff")}
						</Button>
					) : null}
					{deployment.state === "READY" ? (
						<Button size="sm" variant="secondary" onClick={() => deck.openExternal(`https://${deployment.url}`)}>
							<span aria-hidden="true" className="icon-[solar--square-top-up-linear] size-3.5" />
							{t("action.visit")}
						</Button>
					) : null}
					{actions.map((action) => (
						<Button
							key={action}
							size="sm"
							variant="secondary"
							disabled={running !== undefined}
							onClick={() => setAsking(action)}
						>
							{t(`operation.${action}`)}
						</Button>
					))}
					{deployment.inspectorUrl ? (
						<Button size="sm" variant="ghost" onClick={() => deck.openExternal(deployment.inspectorUrl!)}>
							{t("action.inspect")}
						</Button>
					) : null}
					{running ? (
						<span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
							<Spin size="sm" />
							{t("operation.running", { action: t(`operation.${running.kind}`) })}
						</span>
					) : null}
				</div>
			</header>
			<div className="shrink-0 px-4 pb-1">
				<SegmentedControl<DeploymentSection>
					items={SECTIONS.map((key) => ({ key, label: t(`section.${key}`) }))}
					value={section}
					onChange={onSectionChange}
				/>
			</div>
			<div className="min-h-0 flex-1 border-t border-foreground/[0.06]">
				{section === "build" ? <BuildLogSection deployment={deployment} log={log} /> : null}
				{section === "runtime" ? <RuntimeLogSection deck={deck} deployment={deployment} team={team} /> : null}
				{section === "info" ? <DeploymentInfoSection deployment={deployment} project={project} /> : null}
			</div>
			{asking && project ? (
				<OperationDialog
					deck={deck}
					action={asking}
					deployment={deployment}
					project={project}
					team={team}
					onClose={() => setAsking(null)}
				/>
			) : null}
		</div>
	);
}
