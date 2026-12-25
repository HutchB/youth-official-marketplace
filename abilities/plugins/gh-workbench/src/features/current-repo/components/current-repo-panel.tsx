import { useActivityTab, useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import type { WorkItem } from "../../../domain/github-types";
import { EmptyState } from "../../../shared/components/empty-state";
import { FailureMessage } from "../../../shared/components/failure-message";
import { InlineNotice } from "../../../shared/components/inline-notice";
import { CardsSkeleton } from "../../../shared/components/cards-skeleton";
import { ItemListSkeleton } from "../../../shared/components/item-list-skeleton";
import { Octicon } from "../../../shared/components/octicon";
import { SectionHeading } from "../../../shared/components/section-heading";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";
import { RepoBrowser } from "../../repo-browser/components/repo-browser";
import { useRepoOverview } from "../../repo-browser/hooks/use-repo-overview";
import { useRepoProbe } from "../hooks/use-repo-probe";
import { repoOf } from "../services/probe-result";
import { BranchCard } from "./branch-card";
import { RepoStatsCard } from "./repo-stats-card";

const POLL_MS = 60_000;

/** Activity-panel tab: the GitHub side of the folder this conversation works in. */
export function CurrentRepoPanel({ deps }: { deps: WorkbenchDeps }): ReactElement {
    const { t } = useTranslation();
    const { cwd, active } = useActivityTab();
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
        return (
            <div className="flex flex-col gap-3 p-3">
                <CardsSkeleton />
                <ItemListSkeleton rows={3} />
            </div>
        );
    }
    if (!cwd) {
        return (
            <EmptyState compact icon="repo" title={t("repo.noFolder.title")}>
                {t("repo.noFolder.body")}
            </EmptyState>
        );
    }
    // The folder could not be read at all — say that, instead of blaming the folder for not being
    // a clone (the macOS command-line tools / PATH case that made working clones look wrong).
    if (!repo && probe?.kind === "git-unavailable") {
        return (
            <EmptyState
                compact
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
        );
    }
    if (!repo) {
        return (
            <EmptyState compact icon="repo" title={t("repo.notRepo.title")}>
                {t("repo.notRepo.body")}
            </EmptyState>
        );
    }

    const refresh = () => {
        reload();
        setRefreshKey((value) => value + 1);
    };

    return (
        <div className="flex h-full min-h-0 flex-col">
            <header className="flex items-center gap-1 px-3 pt-3 pb-2">
                <Octicon name="repo" className="text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium">{repo}</span>
                <Button variant="ghost" size="icon-xs" aria-label={t("view.refresh")} onClick={refresh} disabled={loading}>
                    <Octicon name="sync" className={loading ? "animate-spin" : undefined} />
                </Button>
                <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t("repo.browseInWorkbench")}
                    title={t("repo.browseInWorkbench")}
                    onClick={() => {
                        deps.store.openRepo(repo);
                        deps.openWorkbench();
                    }}
                >
                    <Octicon name="screen-full" />
                </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
                {!overview && error ? (
                    <FailureMessage compact error={error} onRetry={refresh} retrying={loading} />
                ) : (
                    <>
                        {overview && error ? <InlineNotice className="mb-2" error={error} message={t("list.staleResults")} onRetry={refresh} retrying={loading} /> : null}
                        {overview ? (
                            <div className="flex flex-col gap-2">
                                {overview.stats ? <RepoStatsCard stats={overview.stats} onOpen={deps.openExternal} /> : null}
                                {branch ? <BranchCard deps={deps} repo={repo} status={branch} defaultBranch={overview.stats?.defaultBranch ?? null} pr={overview.branchPr} /> : null}
                            </div>
                        ) : (
                            <CardsSkeleton />
                        )}
                        <SectionHeading title={t("repo.items")} />
                        <div className="px-1">
                            <RepoBrowser
                                compact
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
                    </>
                )}
            </div>
        </div>
    );
}
