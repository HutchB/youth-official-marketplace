import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button, Spin } from "@vetta-org/ui";
import { type ReactElement, useState } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import { EmptyState } from "../../../shared/components/empty-state";
import { SearchField } from "../../../shared/components/search-field";
import { StatusDot } from "../../../shared/components/status-dot";
import { formatRelative } from "../../../shared/formatters/local-time";
import { useNow } from "../../../shared/hooks/use-now";
import { useObservable } from "../../../shared/state/observable";
import { deploymentTone } from "../../../shared/state/tone";

export function ProjectsPage({ deck }: { deck: ConsoleDeck }): ReactElement {
	const { t, locale } = useTranslation();
	const { status, projects } = useObservable(deck.store.state);
	const [query, setQuery] = useState("");
	const now = useNow(60_000);
	const needle = query.trim().toLowerCase();
	const shown = projects.filter((project) =>
		[project.name, project.repository, ...(project.production?.domains ?? [])].some((value) =>
			value?.toLowerCase().includes(needle),
		),
	);
	if (status === "loading")
		return (
			<div className="flex h-full items-center justify-center">
				<Spin size="sm" label={t("projects.loading")} className="text-muted-foreground" />
			</div>
		);
	if (!projects.length)
		return (
			<EmptyState
				icon="icon-[solar--layers-minimalistic-linear]"
				title={t("projects.empty")}
				detail={t("projects.emptyDetail")}
			/>
		);
	return (
		<div className="h-full overflow-y-auto">
			<div className="mx-auto max-w-4xl px-6 py-4">
				<div className="w-64 pb-3">
					<SearchField value={query} placeholder={t("projects.search")} onChange={setQuery} />
				</div>
				{shown.length ? null : <p className="px-3 py-6 text-[12.5px] text-muted-foreground">{t("projects.noMatch")}</p>}
				<ul className="flex flex-col gap-0.5">
					{shown.map((project) => {
						const { production } = project;
						const domain = production?.domains[0] ?? production?.url;
						return (
							<li
								key={project.id}
								className="group relative flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-accent/40"
							>
								<StatusDot
									tone={production ? deploymentTone({ state: production.state }) : "off"}
									label={production ? t("deployment.live") : t("projects.neverLive")}
								/>
								<button
									type="button"
									onClick={() => deck.open({ tab: "deployments", project: project.id, deployment: production?.id })}
									className="min-w-0 flex-1 text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
								>
									<span className="block truncate text-[13px] font-medium text-foreground/90">{project.name}</span>
									<span className="block truncate text-[11.5px] text-muted-foreground">
										{[project.repository, project.framework].filter(Boolean).join(" · ") || t("projects.noRepository")}
									</span>
								</button>
								<span className="hidden min-w-0 max-w-64 truncate text-[12px] text-muted-foreground md:block">
									{domain ?? t("projects.neverLive")}
								</span>
								<span className="w-24 shrink-0 text-right text-[11.5px] tabular-nums text-muted-foreground/80">
									{production ? formatRelative(production.createdAt, locale, now) : ""}
								</span>
								<Button
									variant="ghost"
									size="icon-xs"
									className="relative z-10"
									disabled={!domain}
									aria-label={t("projects.visit", { name: project.name })}
									title={t("action.visit")}
									onClick={() => deck.openExternal(`https://${domain}`)}
								>
									<span aria-hidden="true" className="icon-[solar--square-top-up-linear] size-3.5" />
								</Button>
							</li>
						);
					})}
				</ul>
			</div>
		</div>
	);
}
