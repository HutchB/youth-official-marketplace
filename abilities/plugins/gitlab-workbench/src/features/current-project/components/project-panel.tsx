import { useActivityTab, useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import type { MergeRequestRow } from "../../../domain/merge-requests";
import { type BranchStatus, fetchBranchStatus } from "../../../domain/local-branch";
import { type IssueRow, listIssues } from "../../../domain/issues";
import { listMergeRequests } from "../../../domain/merge-requests";
import { EmptyState } from "../../../shared/components/empty-state";
import { DetailSkeleton, InboxSkeleton } from "../../../shared/components/column-skeletons";
import { SectionHeading } from "../../../shared/components/section-heading";
import { useRepoFilters } from "../../workbench/hooks/use-repo-filters";
import { draftIssuePrompt, draftPrPrompt } from "../../../domain/handoff-prompts";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";
import { useProjectProbe } from "../hooks/use-project-probe";
import { BranchCard } from "./branch-card";
import { ItemPreviewDialog } from "./item-preview-dialog";
import { ProjectStatsCard } from "./project-stats-card";
import { publicHost, webBase } from "../../../domain/web-links";
import { RepoPanel } from "../../workbench/components/repo-panel";
import { itemFromIssue, itemFromMr, type WorkItem } from "../../../domain/work-item";

/** 兜底刷新间隔：设置里 `pollMinutes` 为 0 时用它（关闭自动刷新）。 */
const POLL_FALLBACK_MS = 60_000;

interface PanelPayload {
    rows: WorkItem[];
    overview: {
        openIssues: number | null;
        openMrs: number | null;
        assigned: number | null;
        members: string[];
        defaultBranch: string | null;
        language: string | null;
        lastActivityAt: string | null;
        stars: number | null;
        forks: number | null;
        description: string | null;
    };
    mrForBranch: MergeRequestRow | null;
}

/**
 * 上次拿到的整块数据。
 *
 * 面板重新打开时先铺这份缓存，再在后台刷新——否则每次都要等「探测 → 解析项目 id → 五次请求」
 * 这条链走完才有东西，看起来就是「卡几秒」。
 */
const PANEL_CACHE = new Map<string, PanelPayload>();

/**
 * 活动面板 —— 结构与 GitHub 插件的 CurrentRepoPanel 一致：
 * 一行项目头（名字 / 刷新 / 展开到工作台）→ 统计卡 → 分支卡 → 条目浏览器。
 *
 * 列表本身交给 `RepoPanel compact`（自己拉页、自己筛选分页），这里只负责统计与分支卡，
 * 避免「标题写一个数、列表是另一份数据」。
 */
export function ProjectPanel({ deps }: { deps: WorkbenchDeps }): ReactElement {
    const { t, locale } = useTranslation();
    const { cwd, active } = useActivityTab();
    const probe = useProjectProbe(deps.probes, cwd);
    const target = probe?.kind === "project" ? probe.target : null;
    const [rows, setRows] = useState<WorkItem[]>([]);
    const [mrForBranch, setMrForBranch] = useState<MergeRequestRow | null>(null);
    const [branchInfo, setBranchInfo] = useState<BranchStatus | null>(null);
    const [overview, setOverview] = useState<{
        openIssues: number | null;
        openMrs: number | null;
        assigned: number | null;
        members: string[];
        defaultBranch: string | null;
        stars: number | null;
        forks: number | null;
        description: string | null;
        language: string | null;
        lastActivityAt: string | null;
    } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<unknown>(null);
    const [openItem, setOpenItem] = useState<WorkItem | null>(null);
    const repoFilters = useRepoFilters();
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (active && cwd) deps.probes.recheck(cwd);
    }, [active, cwd, deps.probes]);

    // 分支状态：起草 PR 的提示词要带上真实的改动数，这里取一次（与分支卡共用同一接口）。
    useEffect(() => {
        if (!cwd) return;
        let live = true;
        void fetchBranchStatus(deps.client, cwd)
            .then((status) => live && setBranchInfo(status))
            .catch(() => undefined);
        return () => {
            live = false;
        };
    }, [deps.client, cwd, tick]);

    const reload = useCallback(async () => {
        if (!target) {
            setLoading(false);
            return;
        }
        const cacheKey = `${target.host}:${target.path}`;
        const cached = PANEL_CACHE.get(cacheKey);
        if (cached) {
            // 有缓存：先把内容画出来，loading 只表示「正在核对」。
            setRows(cached.rows);
            setOverview(cached.overview);
            setMrForBranch(cached.mrForBranch);
        } else {
            setRows([]);
            setOverview(null);
            setMrForBranch(null);
        }
        setLoading(!cached);
        setError(null);
        try {
            const projectRef = await deps.client.projectRef(target.host, target.path);
            const [mrs, issues, mine, members, facts] = await Promise.all([
                listMergeRequests(deps.client, target.host, target.path, { state: "opened", perPage: 10 }).catch(() => null),
                listIssues(deps.client, target.host, target.path, { state: "opened", perPage: 1, scope: "all" }).catch(() => null),
                listMergeRequests(deps.client, target.host, target.path, { state: "opened", perPage: 1, scope: "assigned_to_me" }).catch(() => null),
                deps.client.api<Array<{ username?: string }>>(`projects/${projectRef}/members/all`, { host: target.host, fields: { per_page: 20 } }).catch(() => []),
                // 分支卡要说「这个分支是往哪个分支提的」，默认分支只能从项目本身读。
                deps.client
            .api<{ default_branch?: string; star_count?: number; forks_count?: number; description?: string | null; language?: string | null; last_activity_at?: string | null }>(
                `projects/${projectRef}`,
                { host: target.host },
            )
            .catch(() => null),
            ]);
            const nextRows: WorkItem[] = [
                ...((mrs?.items ?? []) as MergeRequestRow[]).map((row) => itemFromMr(target.host, target.path, row)),
                ...((issues?.items ?? []) as IssueRow[]).map((row) => itemFromIssue(target.host, target.path, row)),
            ];
            setRows(nextRows);
            const nextMr = mrs?.items[0] ?? null;
            setMrForBranch(nextMr);
            const nextOverview = {
                openMrs: mrs ? (mrs.total ?? mrs.items.length) : null,
                openIssues: issues ? (issues.total ?? issues.items.length) : null,
                assigned: mine ? (mine.total ?? mine.items.length) : null,
                members: (Array.isArray(members) ? members : []).map((member) => member.username ?? "").filter(Boolean),
                defaultBranch: facts?.default_branch ?? null,
                stars: facts?.star_count ?? 0,
                forks: facts?.forks_count ?? 0,
                description: facts?.description ?? null,
                language: facts?.language ?? null,
                lastActivityAt: facts?.last_activity_at ?? null,
            };
            setOverview(nextOverview);
            PANEL_CACHE.set(cacheKey, { rows: nextRows, overview: nextOverview, mrForBranch: nextMr });
        } catch (reason) {
            setError(reason);
        } finally {
            setLoading(false);
        }
    }, [deps.client, target]);

    useEffect(() => {
        void reload();
    }, [reload, tick]);

    // 自动刷新跟随设置里的「后台刷新」间隔；设为关闭就不轮询。
    useEffect(() => {
        if (!active || !target) return;
        const minutes = deps.store.getSettings().pollMinutes;
        if (!minutes) return;
        const timer = setInterval(() => void reload(), minutes * 60_000 || POLL_FALLBACK_MS);
        return () => clearInterval(timer);
    }, [active, reload, target, deps.store]);

    const cacheKey = target ? `${target.host}:${target.path}` : null;
    const cached = cacheKey ? PANEL_CACHE.get(cacheKey) : undefined;
    const shownOverview = overview ?? cached?.overview ?? null;
    const shownMrForBranch = mrForBranch ?? cached?.mrForBranch ?? null;

    if (!cwd) {
        return <EmptyState title={t("repo.noFolder.title")}>{t("repo.noFolder.body")}</EmptyState>;
    }
    if (probe === undefined) {
        return (
            <div className="flex flex-col gap-3 p-3">
                <DetailSkeleton />
                <InboxSkeleton rows={3} />
            </div>
        );
    }
    if (!target) {
        return (
            <EmptyState title={probe?.kind === "git-unavailable" ? t("repo.noGit.title") : t("repo.notRepo.title")}>
                {probe?.kind === "git-unavailable" ? t("repo.noGit.body") : t("repo.notRepo.body")}
            </EmptyState>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col">
            <header className="flex items-center gap-1 px-3 pt-3 pb-2">
                <span aria-hidden="true" className="icon-[solar--folder-with-files-linear] size-3.5 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium" title={`${target.host}:${target.path}`}>
                    {target.path}
                </span>
                <Button variant="ghost" size="icon-xs" aria-label={t("view.refresh")} onClick={() => setTick((value) => value + 1)} disabled={loading}>
                    <span aria-hidden="true" className={`icon-[solar--refresh-linear] size-3.5 ${loading ? "animate-spin" : ""}`} />
                </Button>
                <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t("project.openInWorkbench")}
                    title={t("project.openInWorkbench")}
                    onClick={() => {
                        deps.store.openProject(`${target.host}:${target.path}`);
                        deps.openWorkbench();
                    }}
                >
                    <span aria-hidden="true" className="icon-[solar--maximize-square-2-linear] size-3.5" />
                </Button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
                {error && !shownOverview ? (
                    <p className="m-0 px-2 py-2 text-[11px] text-destructive">{error instanceof Error ? error.message : String(error)}</p>
                ) : (
                    <>
                        {shownOverview ? (
                            <div className="flex flex-col gap-2">
                                <ProjectStatsCard
                                baseUrl={`${webBase(publicHost(target.host, deps.store.getSettings().instances))}/${target.path}`}
                                openMergeRequests={shownOverview.openMrs}
                                assignedToMe={shownOverview.assigned}
                                openIssues={shownOverview.openIssues}
                                members={shownOverview.members}
                                stars={shownOverview.stars}
                                forks={shownOverview.forks}
                                locale={locale}
                                onOpen={deps.openExternal}
                            />
                                <BranchCard deps={deps} target={target} mr={shownMrForBranch} cwd={cwd} defaultBranch={shownOverview.defaultBranch} refreshKey={tick} />
                            </div>
                        ) : (
                            <DetailSkeleton />
                        )}
                        <SectionHeading title={t("repo.items")} />
                        <div className="px-1">
                            <RepoPanel deps={deps} target={target} selectedKey={openItem?.key ?? null} onSelect={setOpenItem} compact refreshKey={tick} filters={repoFilters} />
                        </div>
                    </>
                )}
            </div>

            {openItem ? <ItemPreviewDialog deps={deps} item={openItem} onClose={() => setOpenItem(null)} /> : null}
        </div>
    );
}
