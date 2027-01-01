import { useActivityTab, useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import type { WorkItem } from "../../../domain/github-types";
import { EmptyState } from "../../../shared/components/empty-state";
import { FailureMessage } from "../../../shared/components/failure-message";
import { InlineNotice } from "../../../shared/components/inline-notice";
import { CardsSkeleton } from "../../../shared/components/cards-skeleton";
import { ItemListSkeleton } from "../../../shared/components/item-list-skeleton";
import { SectionHeading } from "../../../shared/components/section-heading";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";
import { RepoBrowser } from "../../repo-browser/components/repo-browser";
import { useRepoOverview } from "../../repo-browser/hooks/use-repo-overview";
import { usePanelWide } from "../hooks/use-panel-wide";
import { useRepoProbe } from "../hooks/use-repo-probe";
import { repoOf } from "../services/probe-result";
import { BranchCard } from "./branch-card";
import { RepoPanelHeader } from "./repo-panel-header";
import { RepoPanelLayout } from "./repo-panel-layout";
import { RepoStatsCard } from "./repo-stats-card";

const POLL_MS = 60_000;

/** Activity-panel tab: the GitHub side of the folder this conversation works in. */
export function CurrentRepoPanel({ deps }: { deps: WorkbenchDeps }): ReactElement {
    const { t } = useTranslation();
    const { cwd, active } = useActivityTab();
    const { ref, wide } = usePanelWide();
    const probe = useRepoProbe(deps.probes, cwd);
    const repo = repoOf(probe);
    const { overview, branch, loading, error, reload } = useRepoOverview(deps.store.gh, deps.repoCache, repo, cwd, { active, pollMs: POLL_MS });
    const [refreshKey, setRefreshKey] = useState(0);
    const open = useCallback((item: WorkItem) => deps.store.openPreview({ item, inClone: true }), [deps.store]);

    // Every time the panel comes into view, re-check a stale verdict: the user may have cloned the
    // repository, added an `origin`, or installed git while the conversation stayed open.
    useEffect(() => {
        if (active && cwd) deps.probes.recheck(cwd);
    }, [active, cwd, deps.probes]);

    // Coming back to the window is the moment a fix outside Youth has just happened.
    useEffect(() => {
        if (!cwd) return;
        const onFocus = () => deps.probes.recheck(cwd);
        window.addEventListener("focus", onFocus);
        return () => window.removeEventListener("focus", onFocus);
    }, [cwd, deps.probes]);

    // Still probing: skeletons, not a verdict.
    if (probe === undefined && cwd) {
        if (wide) {
            return (
                <div ref={ref} className="h-full min-h-0">
                    <RepoPanelLayout wide header={null} cards={<CardsSkeleton />} list={<ItemListSkeleton rows={6} />} />
                </div>
            );
        }
        return (
            <div ref={ref} className="flex flex-col gap-3 p-3">
                <CardsSkeleton />
                <ItemListSkeleton rows={3} />
            </div>
        );
    }
    if (!cwd) {
        return (
            <div ref={ref} className="flex min-h-0 flex-1 flex-col">
                <EmptyState compact={!wide} icon="repo" title={t("repo.noFolder.title")}>
                    {t("repo.noFolder.body")}
                </EmptyState>
            </div>
        );
    }
    // The folder could not be read at all — say that, instead of blaming the folder for not being
    // a clone (the macOS command-line tools / PATH case that made working clones look wrong).
    if (!repo && probe?.kind === "git-unavailable") {
        return (
            <div ref={ref} className="flex min-h-0 flex-1 flex-col">
                <EmptyState
                    compact={!wide}
                    icon="alert"
                    tone="warning"
                    title={t("repo.noGit.title")}
                    actions={
                        <Button variant="outline" size="sm" onClick={() => deps.probes.retry(cwd)}>
                            {t("repo.noGit.retry")}
                        </Button>
                    }
                >
                    {t("repo.noGit.body")}
                </EmptyState>
            </div>
        );
    }
    if (!repo) {
        return (
            <div ref={ref} className="flex min-h-0 flex-1 flex-col">
                <EmptyState compact={!wide} icon="repo" title={t("repo.notRepo.title")}>
                    {t("repo.notRepo.body")}
                </EmptyState>
            </div>
        );
    }

    const refresh = () => {
        reload();
        setRefreshKey((value) => value + 1);
    };
    const header = (
        <RepoPanelHeader
            repo={repo}
            description={overview ? (overview.stats?.description ?? null) : error ? null : undefined}
            wide={wide}
            loading={loading}
            onRefresh={refresh}
            onBrowse={() => {
                deps.store.openRepo(repo);
                deps.openWorkbench();
            }}
        />
    );

    if (!overview && error) {
        return (
            <div ref={ref} className="flex h-full min-h-0 flex-col">
                {wide ? <div className="mx-auto w-full max-w-6xl px-6 pt-6">{header}</div> : header}
                <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
                    <FailureMessage compact={!wide} error={error} onRetry={refresh} retrying={loading} />
                </div>
            </div>
        );
    }

    const statsCard = overview?.stats ? <RepoStatsCard key="stats" stats={overview.stats} hideDescription={wide} onOpen={deps.openExternal} /> : null;
    const branchCard =
        overview && branch ? (
            <BranchCard key="branch" deps={deps} repo={repo} status={branch} defaultBranch={overview.stats?.defaultBranch ?? null} pr={overview.branchPr} />
        ) : null;

    return (
        <div ref={ref} className="flex h-full min-h-0 flex-col">
            <RepoPanelLayout
                wide={wide}
                header={header}
                notice={
                    overview && error ? (
                        <InlineNotice className={wide ? "mb-4" : "mb-2"} error={error} message={t("list.staleResults")} onRetry={refresh} retrying={loading} />
                    ) : null
                }
                // Beside the list, the branch and its next step come first; the page title already introduces the repository.
                cards={overview ? (wide ? [branchCard, statsCard] : [statsCard, branchCard]) : <CardsSkeleton />}
                list={
                    <section aria-label={t("repo.items")}>
                        {wide ? null : <SectionHeading title={t("repo.items")} />}
                        <div className={wide ? undefined : "px-1"}>
                            <RepoBrowser
                                layout={wide ? "wide" : "compact"}
                                deps={deps}
                                repo={repo}
                                stats={overview?.stats ?? null}
                                labels={overview?.labels ?? []}
                                active={active}
                                pollMs={POLL_MS}
                                refreshKey={refreshKey}
                                selectedKey={null}
                                onSelect={open}
                            />
                        </div>
                    </section>
                }
            />
        </div>
    );
}
