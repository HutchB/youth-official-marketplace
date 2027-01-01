import { useActivityTab, useTranslation } from "@vetta-org/plugin-sdk";
import { Button, Spin } from "@vetta-org/ui";
import { type ReactElement, useEffect } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import type { ProjectLink } from "../../../domain/project-link";
import type { Deployment } from "../../../domain/vercel-types";
import { ConnectionNotice } from "../../../shared/components/connection-notice";
import { EmptyState } from "../../../shared/components/empty-state";
import { SectionHeading } from "../../../shared/components/section-heading";
import { useNow } from "../../../shared/hooks/use-now";
import { useObservable } from "../../../shared/state/observable";
import { DeploymentRow } from "../../deployments/components/deployment-row";
import { useDeploymentList } from "../../deployments/hooks/use-deployment-list";
import { useLoaded } from "../../deployments/hooks/use-loaded";
import { useProjectLink } from "../hooks/use-project-tab";

/** Activity panel tab: what is live and what was deployed last, for the folder of this conversation. */
export function ProjectPanel({ deck }: { deck: ConsoleDeck }): ReactElement {
	const { t } = useTranslation();
	const { cwd, active } = useActivityTab();
	const link = useProjectLink(deck, cwd);
	const { status, failure } = useObservable(deck.store.state);
	useEffect(() => {
		if (active && deck.store.state.get().status !== "ready") void deck.store.refresh();
	}, [deck, active]);

	if (link === null)
		return (
			<EmptyState icon="icon-[solar--folder-2-linear]" title={t("panel.unlinked")} detail={t("panel.unlinkedDetail")} />
		);
	if (status === "unavailable" && failure) return <ConnectionNotice deck={deck} failure={failure} />;
	if (!link || status === "loading")
		return (
			<div className="flex h-full items-center justify-center">
				<Spin size="sm" label={t("projects.loading")} className="text-muted-foreground" />
			</div>
		);
	return <LinkedProject key={link.projectId} deck={deck} link={link} active={active} />;
}

function LinkedProject({
	deck,
	link,
	active,
}: {
	deck: ConsoleDeck;
	link: ProjectLink;
	active: boolean;
}): ReactElement {
	const { t } = useTranslation();
	const now = useNow();
	const revision = useObservable(deck.store.revision);
	const team = deck.store.teamById(link.ownerId);
	const project = useLoaded(
		active ? `${link.projectId}|${revision}` : null,
		() => deck.client.project(link.projectId, team),
		60_000,
	);
	const listing = useDeploymentList(deck, team, { projectId: link.projectId, limit: 10 }, active);
	const open = (deployment?: Deployment): void =>
		deck.open({ tab: "deployments", team: team?.id, project: link.projectId, deployment: deployment?.id });
	const liveId = project.value?.production?.id;
	const domain = project.value?.production?.domains[0];

	if (project.failure && !project.value)
		return (
			<EmptyState
				icon="icon-[solar--danger-triangle-linear]"
				title={t(`failure.${project.failure.kind}.title`)}
				detail={t("panel.failedDetail")}
			>
				<Button size="sm" variant="secondary" onClick={project.reload}>
					{t("common.retry")}
				</Button>
			</EmptyState>
		);
	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="flex shrink-0 items-center gap-2 px-4 pb-3 pt-3">
				<div className="min-w-0 flex-1">
					<p className="truncate text-[13px] font-medium text-foreground">
						{project.value?.name ?? listing.deployments[0]?.projectName ?? "…"}
					</p>
					{domain ? (
						<button
							type="button"
							onClick={() => deck.openExternal(`https://${domain}`)}
							className="block max-w-full truncate rounded text-left text-[11.5px] text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
						>
							{domain}
						</button>
					) : project.value ? (
						<p className="text-[11.5px] text-muted-foreground">{t("projects.neverLive")}</p>
					) : null}
				</div>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t("panel.openWorkspace")}
					title={t("panel.openWorkspace")}
					onClick={() => open()}
				>
					<span aria-hidden="true" className="icon-[solar--square-top-up-linear] size-3.5" />
				</Button>
			</div>
			<div className="min-h-0 flex-1 overflow-y-auto pb-3">
				<div className="px-4">
					<SectionHeading title={t("panel.recent")} />
				</div>
				<div className="flex flex-col gap-0.5 px-2 pt-1">
					{listing.status === "loading" ? (
						<div className="flex justify-center py-6">
							<Spin size="sm" label={t("deployments.loading")} className="text-muted-foreground" />
						</div>
					) : listing.deployments.length === 0 ? (
						<p className="px-2 py-4 text-[12px] text-muted-foreground">
							{t(listing.status === "failed" ? "deployments.failed" : "deployments.empty")}
						</p>
					) : (
						listing.deployments.map((deployment) => (
							<DeploymentRow
								key={deployment.id}
								deployment={deployment}
								live={deployment.id === liveId}
								showProject={false}
								now={now}
								onOpen={open}
							/>
						))
					)}
				</div>
			</div>
		</div>
	);
}
