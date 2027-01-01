import { useTranslation } from "@vetta-org/plugin-sdk";
import { SegmentedControl } from "@vetta-org/theme-ui/plugin-ui";
import { Button, Spin } from "@vetta-org/ui";
import { type ReactElement, useState } from "react";
import type { BuildLogLine, Deployment } from "../../../domain/vercel-types";
import { isActive } from "../../../domain/vercel-types";
import { EmptyState } from "../../../shared/components/empty-state";
import { SearchField } from "../../../shared/components/search-field";
import { formatClock } from "../../../shared/formatters/local-time";
import type { Loaded } from "../hooks/use-loaded";
import { LogLine, LogScroller } from "./log-lines";

type Level = "all" | "warning" | "error";
/** More than this makes the page slow, and nobody reads it here. */
const SHOWN = 3_000;

export function BuildLogSection({
	deployment,
	log,
}: {
	deployment: Deployment;
	log: Loaded<BuildLogLine[]>;
}): ReactElement {
	const { t, locale } = useTranslation();
	const [query, setQuery] = useState("");
	const [level, setLevel] = useState<Level>("all");
	// Vercel prints its own verdict as an ordinary line; it is the one people look for.
	const verdict = deployment.errorMessage;
	const all = (log.value ?? []).map((line) =>
		verdict && line.text.includes(verdict) ? { ...line, level: "error" as const } : line,
	);
	const needle = query.trim().toLowerCase();
	const count = (wanted: Level): number => all.filter((line) => line.level === wanted).length;
	const matching = all.filter(
		(line) => (level === "all" || line.level === level) && (!needle || line.text.toLowerCase().includes(needle)),
	);
	const shown = matching.slice(-SHOWN);

	if (log.value === null)
		return log.failure ? (
			<EmptyState
				icon="icon-[solar--danger-triangle-linear]"
				title={t("logs.failed")}
				detail={t(`failure.${log.failure.kind}.title`)}
			>
				<Button variant="secondary" size="sm" onClick={log.reload}>
					{t("common.retry")}
				</Button>
			</EmptyState>
		) : (
			<div className="flex h-full items-center justify-center">
				<Spin size="sm" label={t("logs.loading")} className="text-muted-foreground" />
			</div>
		);
	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="flex shrink-0 flex-wrap items-center gap-2 px-4 py-2">
				<SegmentedControl<Level>
					items={[
						{ key: "all", label: t("logs.level.all") },
						{ key: "warning", label: t("logs.level.warning"), count: count("warning") },
						{ key: "error", label: t("logs.level.error"), count: count("error") },
					]}
					value={level}
					onChange={setLevel}
				/>
				<div className="ml-auto w-52">
					<SearchField value={query} placeholder={t("logs.search")} onChange={setQuery} />
				</div>
			</div>
			{shown.length === 0 ? (
				<EmptyState
					icon="icon-[solar--document-text-linear]"
					title={t(all.length ? "logs.noMatch" : "logs.emptyBuild")}
					detail={all.length || deployment.state !== "ERROR" ? undefined : t("logs.emptyBuildDetail")}
				/>
			) : (
				<LogScroller
					label={t("section.build")}
					follow={isActive(deployment) || deployment.state === "ERROR"}
					version={shown.length}
				>
					{matching.length > shown.length ? (
						<p className="px-4 py-1 font-sans text-[11px] text-muted-foreground">
							{t("logs.truncated", { count: SHOWN })}
						</p>
					) : null}
					{shown.map((line, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: lines have no identity of their own.
						<LogLine key={index} time={formatClock(line.at, locale)} level={line.level}>
							{line.text}
						</LogLine>
					))}
				</LogScroller>
			)}
		</div>
	);
}
