import { useTranslation } from "@vetta-org/plugin-sdk";
import { SegmentedControl } from "@vetta-org/theme-ui/plugin-ui";
import { Button, Spin } from "@vetta-org/ui";
import { type ReactElement, useState } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import type { Deployment, Project, Team } from "../../../domain/vercel-types";
import { ChoiceMenu } from "../../../shared/components/choice-menu";
import { EmptyState } from "../../../shared/components/empty-state";
import { useNow } from "../../../shared/hooks/use-now";
import { useDeploymentList } from "../hooks/use-deployment-list";
import { DeploymentRow } from "./deployment-row";

type Environment = "all" | "production" | "preview";
const STATES = ["READY", "ERROR", "BUILDING", "QUEUED", "CANCELED"] as const;
const ALL = "all";
const PAGE = 30;
const MAXIMUM = 100;

export function DeploymentList({
	deck,
	team,
	projects,
	projectId,
	selectedId,
	ready,
	onProjectChange,
	onOpen,
}: {
	deck: ConsoleDeck;
	team: Team | null;
	projects: readonly Project[];
	projectId: string | undefined;
	selectedId: string | undefined;
	/** The account is known; before that there is no team to ask about. */
	ready: boolean;
	onProjectChange: (projectId: string | undefined) => void;
	onOpen: (deployment: Deployment) => void;
}): ReactElement {
	const { t } = useTranslation();
	const now = useNow();
	const [environment, setEnvironment] = useState<Environment>("all");
	const [state, setState] = useState(ALL);
	const [limit, setLimit] = useState(PAGE);
	const listing = useDeploymentList(
		deck,
		team,
		{
			projectId,
			environment: environment === "all" ? undefined : environment,
			state: state === ALL ? undefined : state,
			limit,
		},
		ready,
	);
	const liveIds = new Set(projects.map((project) => project.production?.id));
	const filtered = environment !== "all" || state !== ALL;
	const { deployments } = listing;

	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="flex shrink-0 flex-col gap-1.5 px-3 pb-2 pt-3">
				<div className="flex min-w-0 items-center justify-between gap-1">
					<ChoiceMenu
						label={t("filter.project")}
						value={projectId ?? ALL}
						options={[
							{ value: ALL, label: t("filter.allProjects") },
							...projects.map((project) => ({ value: project.id, label: project.name })),
						]}
						onChange={(value) => onProjectChange(value === ALL ? undefined : value)}
					/>
					<ChoiceMenu
						label={t("filter.state")}
						value={state}
						align="end"
						options={[
							{ value: ALL, label: t("filter.allStates") },
							...STATES.map((value) => ({ value, label: t(`state.${value}`) })),
						]}
						onChange={setState}
					/>
				</div>
				<SegmentedControl<Environment>
					items={[
						{ key: "all", label: t("filter.all") },
						{ key: "production", label: t("environment.production") },
						{ key: "preview", label: t("environment.preview") },
					]}
					value={environment}
					onChange={setEnvironment}
				/>
			</div>
			<div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
				{listing.status === "failed" && deployments.length === 0 ? (
					<EmptyState
						icon="icon-[solar--danger-triangle-linear]"
						title={t("deployments.failed")}
						detail={listing.failure ? t(`failure.${listing.failure.kind}.title`) : undefined}
					>
						<Button variant="secondary" size="sm" onClick={() => deck.store.touch()}>
							{t("common.retry")}
						</Button>
					</EmptyState>
				) : listing.status === "loading" ? (
					<div className="flex h-full items-center justify-center">
						<Spin size="sm" label={t("deployments.loading")} className="text-muted-foreground" />
					</div>
				) : deployments.length === 0 ? (
					<EmptyState
						icon="icon-[solar--rocket-2-linear]"
						title={t(filtered ? "deployments.noMatch" : "deployments.empty")}
						detail={filtered ? undefined : t("deployments.emptyDetail")}
					/>
				) : (
					<div className="flex flex-col gap-0.5">
						{listing.status === "failed" ? (
							<p className="px-2 py-1 text-[11px] text-amber-600 dark:text-amber-400">{t("deployments.stale")}</p>
						) : null}
						{deployments.map((deployment) => (
							<DeploymentRow
								key={deployment.id}
								deployment={deployment}
								live={liveIds.has(deployment.id)}
								selected={deployment.id === selectedId}
								showProject={projectId === undefined}
								now={now}
								onOpen={onOpen}
							/>
						))}
						{listing.hasMore && limit < MAXIMUM ? (
							<div className="flex justify-center pt-2">
								<Button variant="ghost" size="sm" onClick={() => setLimit(MAXIMUM)}>
									{t("deployments.more")}
								</Button>
							</div>
						) : null}
					</div>
				)}
			</div>
		</div>
	);
}
