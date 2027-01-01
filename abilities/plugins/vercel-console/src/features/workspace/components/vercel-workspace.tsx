import { type PluginCliProviderStatus, type PluginWorkspaceViewProps, useTranslation } from "@vetta-org/plugin-sdk";
import { SegmentedControl } from "@vetta-org/theme-ui/plugin-ui";
import { Button } from "@vetta-org/ui";
import { type ReactElement, useEffect, useState } from "react";
import type { ConsoleDeck, WorkspaceParams } from "../../../console-deck";
import { CLI_PROVIDER_ID, MINIMUM_CLI_MAJOR, WORKSPACE_TABS, type WorkspaceTab } from "../../../constants";
import { ChoiceMenu } from "../../../shared/components/choice-menu";
import { ConnectionNotice } from "../../../shared/components/connection-notice";
import { useObservable } from "../../../shared/state/observable";
import { DeploymentsPage } from "../../deployments/components/deployments-page";
import { OperationsPage } from "../../operations/components/operations-page";
import { ProjectsPage } from "../../projects/components/projects-page";

const TAB_ICONS: Record<WorkspaceTab, string> = {
	deployments: "icon-[solar--rocket-2-linear]",
	projects: "icon-[solar--layers-minimalistic-linear]",
	operations: "icon-[solar--history-linear]",
};

/** The plugin's one page. Its tabs sit in Youth's title bar, so there is no second bar below it. */
export function VercelWorkspace({
	deck,
	params: rawParams = {},
}: Partial<PluginWorkspaceViewProps> & { deck: ConsoleDeck }): ReactElement {
	const { t } = useTranslation();
	const params = rawParams as WorkspaceParams;
	const { status, failure, team, teams } = useObservable(deck.store.state);
	const waiting = useObservable(deck.gate.records).filter((record) => record.status === "waiting").length;
	const [cli, setCli] = useState<PluginCliProviderStatus | null>(null);
	const tab = WORKSPACE_TABS.find((candidate) => candidate === params.tab) ?? "deployments";

	useEffect(() => deck.store.watch(), [deck]);
	useEffect(() => {
		void deck.ctx.cliProviders.getStatus(CLI_PROVIDER_ID).then(setCli, () => {});
		const subscription = deck.ctx.cliProviders.onStatusChanged((next) => {
			if (next.providerId === CLI_PROVIDER_ID) setCli(next);
		});
		return () => subscription.dispose();
	}, [deck]);
	// A link from a conversation can point at another team than the one on screen.
	useEffect(() => {
		const wanted = params.team && status === "ready" ? deck.store.teamById(params.team) : null;
		if (wanted) deck.store.selectTeam(wanted);
	}, [deck, params.team, status]);
	useEffect(() => {
		deck.setHeader({
			hideTitle: true,
			left: (
				<div className="no-drag">
					<SegmentedControl<WorkspaceTab>
						items={WORKSPACE_TABS.map((key) => ({
							key,
							label: t(`tab.${key}`),
							icon: TAB_ICONS[key],
							...(key === "operations" ? { badge: waiting } : {}),
						}))}
						value={tab}
						onChange={(next) => deck.open({ tab: next })}
					/>
				</div>
			),
			right: (
				<div className="no-drag flex items-center gap-1">
					{team ? (
						<ChoiceMenu
							label={t("team.choose")}
							value={team.id}
							align="end"
							options={teams.map((item) => ({ value: item.id, label: item.name }))}
							onChange={(id) => {
								const next = deck.store.teamById(id);
								if (!next) return;
								deck.store.selectTeam(next);
								// What is open belongs to the previous team.
								deck.open({ tab });
							}}
						/>
					) : null}
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={t("common.refresh")}
						title={t("common.refresh")}
						onClick={() => deck.store.touch()}
					>
						<span aria-hidden="true" className="icon-[solar--restart-linear] size-3.5" />
					</Button>
				</div>
			),
		});
	}, [deck, tab, waiting, team, teams, t]);
	useEffect(() => () => deck.setHeader(null), [deck]);

	const outdated = cli?.version && Number.parseInt(cli.version, 10) < MINIMUM_CLI_MAJOR ? cli.version : null;
	return (
		<div className="flex h-full min-h-0 flex-col text-foreground">
			{outdated ? (
				<p className="shrink-0 px-4 py-1.5 text-[12px] text-amber-600 dark:text-amber-400">
					{t("connection.outdated", { version: outdated, minimum: MINIMUM_CLI_MAJOR })}
				</p>
			) : null}
			<div className="min-h-0 flex-1">
				{tab === "operations" ? (
					<OperationsPage deck={deck} params={params} />
				) : status === "unavailable" && failure ? (
					<ConnectionNotice deck={deck} failure={failure} />
				) : tab === "projects" ? (
					<ProjectsPage deck={deck} />
				) : (
					<DeploymentsPage deck={deck} params={params} />
				)}
			</div>
		</div>
	);
}
