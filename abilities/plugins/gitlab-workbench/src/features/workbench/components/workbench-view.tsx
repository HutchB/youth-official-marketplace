import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { itemFromInbox, type WorkItem } from "../../../domain/work-item";
import { type RemoteTarget, isHostLike, parseProjectKey } from "../../../domain/instance";
import { EmptyState } from "../../../shared/components/empty-state";
import { InboxSkeleton } from "../../../shared/components/column-skeletons";
import { GitLabMark } from "../../../shared/components/gitlab-mark";
import { TabBar, type TabItem } from "../../../shared/components/tab-bar";
import { relativeTime } from "../../../shared/formatters/relative-time";
import { useStoreState } from "../../../shared/state/use-store-state";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";
import { useProjectProbe } from "../../current-project/hooks/use-project-probe";
import { BoardPanel } from "./board-panel";
import { DetailPane } from "./detail-pane";
import { InboxPanel } from "./inbox-panel";
import { LoginDialog } from "./login-dialog";
import { SettingsDialog } from "./settings-dialog";
import { SelectMenu } from "../../../shared/components/select-menu";
import { RepoToolbar } from "./repo-toolbar";
import { useRepoFilters } from "../hooks/use-repo-filters";
import { listLabels, type LabelRow } from "../../../domain/labels";
import { RepoPanel } from "./repo-panel";

type TabId = "inbox" | "board" | "repo";

/** 数据比这个时间新就不在打开时自动刷新。 */
const FRESH_ON_OPEN_MS = 60_000;

/**
 * GitLab 工作台页 —— 结构与 GitHub 插件一一对应：
 * 顶部标题 + 副标题、pill tab、居中的列表列（选中时变为左侧窄列）、右侧详情栏。
 */
export function WorkbenchView({ deps }: { deps: WorkbenchDeps }): ReactElement {
    const { t, locale } = useTranslation();
    const { store } = deps;
    const state = useStoreState(store);
    const probe = useProjectProbe(deps.probes, null);
    const [tab, setTab] = useState<TabId>("inbox");
    const [selected, setSelected] = useState<WorkItem | null>(null);

    // 切换 tab 必须丢掉上一条选中：否则「仓库」页右侧仍挂着看板里点开的条目，看起来就像两个页面串了。
    const changeTab = (next: TabId) => {
        setTab(next);
        setSelected(null);
    };
    const [loginHost, setLoginHost] = useState<string | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    /** 用户在仓库页手动选的仓库：优先于探测与最近项目。 */
    const [repoPick, setRepoPick] = useState<RemoteTarget | null>(null);
    const repoFilters = useRepoFilters();
    const [repoLabels, setRepoLabels] = useState<LabelRow[]>([]);
    const [, setTick] = useState(0);

    useEffect(() => {
        void store.load().then(() => {
            const snapshot = store.getState().snapshot;
            if (!snapshot || Date.now() - snapshot.fetchedAt > FRESH_ON_OPEN_MS) void store.refresh();
        });
        // 「3 分钟前更新」要保持诚实。
        const timer = setInterval(() => setTick((value) => value + 1), 30_000);
        return () => clearInterval(timer);
    }, [store]);

    const snapshot = state.snapshot;
    const attention = useMemo(() => (snapshot ? snapshot.items.map((row) => itemFromInbox(row)).filter((row): row is WorkItem => row !== null) : []), [snapshot]);
    const hosts = useMemo(() => {
        const list = [...state.settings.instances, ...(state.connection.kind === "ready" ? state.connection.hosts : [])].filter((host) => Boolean(host) && isHostLike(host));
        return [...new Set(list)];
    }, [state.settings.instances, state.connection]);

    /** 仓库页看的项目：当前克隆 → 最近打开。 */
    const target = useMemo(() => {
        if (repoPick) return repoPick;
        if (probe?.kind === "project") return probe.target;
        const recent = state.settings.recentProjects.map((key) => parseProjectKey(key)).find((entry) => entry !== null);
        return recent ?? null;
    }, [probe, state.settings.recentProjects, repoPick]);

    /** 仓库切换候选：最近打开＋已映射的本地克隆，去重后按「项目」展示。 */
    const repoOptions = useMemo(() => {
        const keys = [...state.settings.recentProjects, ...Object.keys(state.settings.projectPaths)];
        const seen = new Set<string>();
        const list: Array<{ value: string; label: string }> = [];
        for (const key of keys) {
            const target = parseProjectKey(key);
            if (!target) continue;
            const value = `${target.host}:${target.path}`;
            if (seen.has(value)) continue;
            seen.add(value);
            list.push({ value, label: `${target.path} · ${target.host}` });
        }
        return list;
    }, [state.settings.recentProjects, state.settings.projectPaths]);

    useEffect(() => {
        if (!target) {
            setRepoLabels([]);
            return;
        }
        let live = true;
        void listLabels(deps.client, target.host, target.path)
            .then((rows) => live && setRepoLabels(rows))
            .catch(() => live && setRepoLabels([]));
        return () => {
            live = false;
        };
    }, [deps.client, target?.host, target?.path]);

    useEffect(() => {
        deps.setHeader({
            right: (
                <div className="no-drag flex items-center gap-1">
                    {snapshot ? <span className="mr-1 text-[11px] text-muted-foreground">{t("view.updated", { time: relativeTime(new Date(snapshot.fetchedAt).toISOString(), locale) })}</span> : null}
                    <Button variant="ghost" size="icon-sm" aria-label={t("view.refresh")} title={t("view.refresh")} onClick={() => void store.refresh()} disabled={state.refreshing}>
                        <span aria-hidden="true" className={`icon-[solar--refresh-linear] size-4 ${state.refreshing ? "animate-spin" : ""}`} />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={t("settings.title")} title={t("settings.title")} onClick={() => setSettingsOpen(true)}>
                        <span aria-hidden="true" className="icon-[solar--settings-linear] size-4" />
                    </Button>
                </div>
            ),
        });
        // 只在页头真正依赖的状态变化时同步。没有依赖数组时每次渲染都写入新对象，
        // 会驱动宿主页头跟着重渲染，整页看起来一直在闪。
    }, [deps, snapshot, state.refreshing, store, t, locale]);
    useEffect(() => () => deps.setHeader(null), [deps]);

    const needsConnect =
        state.connection.kind === "not-installed" || state.connection.kind === "not-authenticated" || state.connection.kind === "token-invalid" || state.connection.kind === "command-disabled";

    const tabs: TabItem<TabId>[] = [
        { id: "inbox", label: t("tab.inbox"), count: attention.length },
        { id: "board", label: t("tab.board") },
        { id: "repo", label: t("tab.repo") },
    ];

    let body: ReactElement;
    if (needsConnect) {
        // 三步引导不再铺满整页（下面会显得空荡），收成一行提示 + 两个动作；
        // 完整的安装/登录引导在设置里。等连上之后这里自然会消失。
        const kind = state.connection.kind;
        body = (
            <div className="mx-auto flex w-full max-w-3xl flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-xl bg-muted/50">
                    <GitLabMark className="size-5" />
                </span>
                <div>
                    <h2 className="m-0 text-[15px] font-semibold">
                        {kind === "not-authenticated"
                            ? t("connect.not-authenticated.title", { host: state.settings.instances[0] ?? "" })
                            : kind === "token-invalid"
                              ? t("connect.token-invalid.title", { host: state.settings.instances[0] ?? "" })
                              : t("connect.not-installed.title", { host: state.settings.instances[0] ?? "" })}
                    </h2>
                    <p className="m-0 mt-1 text-[11.5px] text-muted-foreground">{t("connect.compact.body")}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <Button variant="primary" size="sm" onClick={() => setSettingsOpen(true)}>
                        {t("settings.title")}
                    </Button>
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                            deps.client.forgetExecutable();
                            void deps.store.refresh();
                        }}
                    >
                        {t("connect.retry")}
                    </Button>
                </div>
            </div>
        );
    } else if (!snapshot) {
        body = (
            <div className="mx-auto w-full max-w-3xl px-6 pt-8">
                <div className="mb-5 flex flex-col gap-2" aria-hidden>
                    <div className="h-5 w-40 animate-pulse rounded-full bg-muted" />
                    <div className="h-3 w-56 animate-pulse rounded-full bg-muted/70" />
                </div>
                <InboxSkeleton rows={7} />
            </div>
        );
    } else {
        body = (
            <div className="flex min-h-0 flex-1">
                <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${selected ? "max-w-xl" : "mx-auto max-w-3xl"}`}>
                    <div className="flex items-center gap-3 px-6 pt-5 pb-2">
                        <div className="min-w-0 flex-1">
                            <h1 className="m-0 text-lg font-semibold">{t("view.title")}</h1>
                            <p className="m-0 mt-0.5 truncate text-xs text-muted-foreground">
                                {target ? `${target.path} · ` : ""}
                                {t("view.subtitle")}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 px-6 pb-1">
                        <TabBar tabs={tabs} active={tab} onChange={changeTab} label={t("view.title")} />
                        {tab === "repo" && target ? (
                            <div className="min-w-0 flex-1">
                                <RepoToolbar filters={repoFilters} labels={repoLabels} />
                            </div>
                        ) : null}
                    </div>
                    {/* 仓库页要给「这是哪个仓库、怎么换」——没有它，看板和仓库的区别就只剩筛选条件。 */}
                    {tab === "repo" && target ? (
                        <div className="flex flex-wrap items-center gap-1.5 px-6 pb-2">
                            <span className="text-[11px] text-muted-foreground">{t("repo.current")}</span>
                            <div className="w-64">
                                <SelectMenu
                                    label={t("repo.switch")}
                                    value={`${target.host}:${target.path}`}
                                    options={repoOptions}
                                    onChange={(next) => {
                                        const at = next.indexOf(":");
                                        setRepoPick({ host: next.slice(0, at), path: next.slice(at + 1) });
                                        setSelected(null);
                                    }}
                                />
                            </div>
                        </div>
                    ) : null}
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8">
                        {tab === "inbox" ? (
                            <InboxPanel items={attention} selectedKey={selected?.key ?? null} onSelect={setSelected} />
                        ) : tab === "board" ? (
                            <BoardPanel client={deps.client} hosts={hosts} selectedKey={selected?.key ?? null} onSelect={setSelected} />
                        ) : target ? (
                            <RepoPanel deps={deps} target={target} selectedKey={selected?.key ?? null} onSelect={setSelected} filters={repoFilters} hideToolbar />
                        ) : (
                            <EmptyState title={t("project.pick.title")}>{t("project.pick.body")}</EmptyState>
                        )}
                    </div>
                </div>
                {selected ? (
                    <div className="min-h-0 min-w-0 flex-1 bg-muted/30">
                        <DetailPane deps={deps} item={selected} onClose={() => setSelected(null)} />
                    </div>
                ) : null}
            </div>
        );
    }

    return (
        <div className="relative flex h-full min-h-0 flex-col bg-background text-foreground">
            {body}
            {settingsOpen ? <SettingsDialog deps={deps} onClose={() => setSettingsOpen(false)} /> : null}
            {loginHost !== null ? (
                <LoginDialog
                    deps={deps}
                    host={loginHost}
                    onClose={() => setLoginHost(null)}
                    onSuccess={() => {
                        setLoginHost(null);
                        void deps.store.refresh();
                    }}
                />
            ) : null}
        </div>
    );
}
