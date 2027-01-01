import { useTranslation } from "@vetta-org/plugin-sdk";
import { SegmentedControl } from "@vetta-org/theme-ui/plugin-ui";
import { Button, Spin } from "@vetta-org/ui";
import { type ReactElement, useState } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import type { Deployment, Team } from "../../../domain/vercel-types";
import { ChoiceMenu } from "../../../shared/components/choice-menu";
import { EmptyState } from "../../../shared/components/empty-state";
import { SearchField } from "../../../shared/components/search-field";
import { formatLogTime } from "../../../shared/formatters/local-time";
import { useLoaded } from "../hooks/use-loaded";
import { LogLine, LogScroller } from "./log-lines";

type Level = "all" | "error";
const PERIODS = ["1h", "24h", "7d"] as const;

/** Requests this deployment answered. */
export function RuntimeLogSection({
	deck,
	deployment,
	team,
}: {
	deck: ConsoleDeck;
	deployment: Deployment;
	team: Team | null;
}): ReactElement {
	const { t, locale } = useTranslation();
	const [level, setLevel] = useState<Level>("all");
	const [since, setSince] = useState<string>("24h");
	const [query, setQuery] = useState("");
	const logs = useLoaded(`${deployment.id}|${level}|${since}`, () =>
		deck.client.runtimeLogs({
			team,
			projectId: deployment.projectId,
			deploymentId: deployment.id,
			level: level === "all" ? undefined : level,
			since,
			limit: 200,
		}),
	);
	const needle = query.trim().toLowerCase();
	const entries = (logs.value ?? []).filter(
		(entry) => !needle || `${entry.path ?? ""} ${entry.messages.join(" ")}`.toLowerCase().includes(needle),
	);
	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="flex shrink-0 flex-wrap items-center gap-2 px-4 py-2">
				<SegmentedControl<Level>
					items={[
						{ key: "all", label: t("logs.level.all") },
						{ key: "error", label: t("logs.level.error") },
					]}
					value={level}
					onChange={setLevel}
				/>
				<ChoiceMenu
					label={t("logs.period")}
					value={since}
					options={PERIODS.map((value) => ({ value, label: t(`logs.period.${value}`) }))}
					onChange={setSince}
				/>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={t("common.refresh")}
					title={t("common.refresh")}
					onClick={logs.reload}
				>
					<span aria-hidden="true" className="icon-[solar--restart-linear] size-3.5" />
				</Button>
				<div className="ml-auto w-52">
					<SearchField value={query} placeholder={t("logs.searchRequests")} onChange={setQuery} />
				</div>
			</div>
			{logs.loading ? (
				<div className="flex min-h-0 flex-1 items-center justify-center">
					<Spin size="sm" label={t("logs.loading")} className="text-muted-foreground" />
				</div>
			) : logs.failure && !logs.value ? (
				<EmptyState
					icon="icon-[solar--danger-triangle-linear]"
					title={t("logs.failed")}
					detail={t(`failure.${logs.failure.kind}.title`)}
				/>
			) : entries.length === 0 ? (
				<EmptyState
					icon="icon-[solar--document-text-linear]"
					title={t(level === "error" ? "logs.noErrors" : "logs.emptyRuntime")}
				/>
			) : (
				<LogScroller label={t("section.runtime")}>
					{entries.map((entry) => (
						<LogLine key={entry.id} time={formatLogTime(entry.at, locale)} level={entry.level}>
							{[entry.method, entry.path, entry.status].filter((part) => part !== null).join(" ")}
							{entry.messages.map((message) => (
								<span key={message} className="block opacity-80">
									{message}
								</span>
							))}
						</LogLine>
					))}
				</LogScroller>
			)}
		</div>
	);
}
