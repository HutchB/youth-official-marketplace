import { useTranslation } from "@vetta-org/plugin-sdk";
import type { ReactElement } from "react";
import type { ConsoleDeck, WorkspaceParams } from "../../../console-deck";
import { EmptyState } from "../../../shared/components/empty-state";
import { useObservable } from "../../../shared/state/observable";
import { DeploymentDetail, type DeploymentSection, SECTIONS } from "./deployment-detail";
import { DeploymentList } from "./deployment-list";

export function DeploymentsPage({ deck, params }: { deck: ConsoleDeck; params: WorkspaceParams }): ReactElement {
	const { t } = useTranslation();
	const { status, team, projects } = useObservable(deck.store.state);
	const section: DeploymentSection = SECTIONS.find((value) => value === params.section) ?? "build";
	const ready = status === "ready";
	return (
		<div className="flex h-full min-h-0">
			<aside className="flex w-[320px] shrink-0 flex-col border-r border-foreground/[0.08]">
				<DeploymentList
					deck={deck}
					team={team}
					projects={projects}
					projectId={params.project}
					selectedId={params.deployment}
					ready={ready}
					onProjectChange={(project) => deck.open({ tab: "deployments", project })}
					onOpen={(deployment) =>
						deck.open({
							tab: "deployments",
							project: params.project,
							deployment: deployment.id,
							section: params.section,
						})
					}
				/>
			</aside>
			<section className="min-w-0 flex-1 overflow-hidden">
				{params.deployment && ready ? (
					<DeploymentDetail
						key={params.deployment}
						deck={deck}
						deploymentId={params.deployment}
						team={team}
						section={section}
						onSectionChange={(next) => deck.open({ ...params, tab: "deployments", section: next })}
					/>
				) : (
					<EmptyState icon="icon-[solar--rocket-2-linear]" title={t("deployments.pick")} />
				)}
			</section>
		</div>
	);
}
