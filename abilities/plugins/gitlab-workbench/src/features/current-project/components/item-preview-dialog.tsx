import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button, Dialog, DialogClose, DialogContent, DialogTitle, cn } from "@vetta-org/ui";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { fetchIssue } from "../../../domain/issues";
import type { RemoteTarget } from "../../../domain/instance";
import { type DiscussionNote, type FileDiff, type MergeRequestDetail, fetchMergeRequestDetail, fetchMergeRequestDiscussions, fetchMergeRequestDiffs, fetchPipeline } from "../../../domain/merge-requests";
import { draftIssuePrompt, fixPipelinePrompt, issuePrompt, replyPrompt, reviewPrompt, triagePrompt } from "../../../domain/handoff-prompts";
import { pipelineTone } from "../../../domain/gitlab-types";
import type { WorkItem } from "../../../domain/work-item";
import { publicHost, rewriteWebUrl } from "../../../domain/web-links";
import { InboxSkeleton } from "../../../shared/components/column-skeletons";
import { ItemKindIcon, LabelChip } from "../../../shared/components/item-kind-icon";
import { relativeTime } from "../../../shared/formatters/relative-time";
import { PLUGIN_SCOPE_PROPS } from "../../../shared/state/plugin-scope";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";
import { DiffFile } from "../../workbench/components/diff-file";

/**
 * 条目详情弹窗 —— 与 GitHub 插件的预览面板同尺寸、同分区。
 *
 * 外壳用宿主的 `Dialog`（遮罩 / 焦点 / Esc 由宿主给，背景是那层模糊），尺寸 `min(64rem)` ×
 * `min(85vh, 800px)`。分区：头部（图标 / 标题 / 元信息 / 分支流向）→ 左内容（描述 · 讨论）
 * → 右栏（检查 · 改动文件 · 链接）→ 页脚（AI 动作 / 刷新 / 在 GitLab 打开 / 在工作台打开）。
 */
export function ItemPreviewDialog({ deps, item, onClose }: { deps: WorkbenchDeps; item: WorkItem; onClose: () => void }): ReactElement {
    const { t, locale } = useTranslation();
    const [detail, setDetail] = useState<MergeRequestDetail | null>(null);
    const [issue, setIssue] = useState<{ description?: string | null; notes: Array<{ id: number; body?: string; author?: { username?: string }; created_at?: string }> } | null>(null);
    const [notes, setNotes] = useState<DiscussionNote[]>([]);
    const [files, setFiles] = useState<FileDiff[]>([]);
    const [jobs, setJobs] = useState<Array<{ id: number; name: string; status: string }>>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<unknown>(null);
    const [tick, setTick] = useState(0);

    const target: RemoteTarget = useMemo(() => ({ host: item.host, path: item.repo }), [item.host, item.repo]);
    const webUrl = rewriteWebUrl(item.url, publicHost(item.host, deps.store.getSettings().instances));
    const marker = item.kind === "mr" ? `!${item.number}` : `#${item.number}`;

    useEffect(() => {
        let live = true;
        setLoading(true);
        setError(null);
        const load = async () => {
            if (item.kind === "issue") {
                const next = await fetchIssue(deps.client, target.host, target.path, item.number);
                if (!live) return;
                setIssue({ description: next.description, notes: next.notes });
                return;
            }
            const project = await deps.client.projectRef(target.host, target.path);
            const [raw, nextDetail, diffs, discussion] = await Promise.all([
                deps.client.api<Record<string, unknown>>(`projects/${project}/merge_requests/${item.number}`, { host: target.host }).catch(() => null),
                fetchMergeRequestDetail(deps.client, target.host, target.path, item.number).catch(() => null),
                fetchMergeRequestDiffs(deps.client, target.host, target.path, item.number).catch(() => []),
                fetchMergeRequestDiscussions(deps.client, target.host, target.path, item.number).catch(() => []),
            ]);
            if (!live) return;
            setDetail(nextDetail);
            setFiles(diffs);
            setNotes(discussion.filter((note) => !note.system));
            const pipelineId = (raw as { head_pipeline?: { id?: number } } | null)?.head_pipeline?.id;
            if (pipelineId) {
                const snapshot = await fetchPipeline(deps.client, target.host, target.path, pipelineId).catch(() => null);
                if (live) setJobs((snapshot?.jobs ?? []).map((job) => ({ id: job.id, name: job.name, status: job.status })));
            }
        };
        void load()
            .catch((reason: unknown) => live && setError(reason))
            .finally(() => live && setLoading(false));
        return () => {
            live = false;
        };
    }, [deps.client, target.host, target.path, item.kind, item.number, tick]);

    const totals = useMemo(() => {
        let added = 0;
        let removed = 0;
        for (const file of files) {
            for (const line of file.diff.split("\n")) {
                if (line.startsWith("+") && !line.startsWith("+++")) added += 1;
                else if (line.startsWith("-") && !line.startsWith("---")) removed += 1;
            }
        }
        return { added, removed };
    }, [files]);

    const failedJobs = jobs.filter((job) => job.status === "failed").map((job) => job.name);
    const discussion = item.kind === "issue" ? (issue?.notes ?? []) : notes;
    const hand = (prompt: string) => {
        deps.insertPrompt(prompt);
        deps.notify(t("handoff.inserted"));
    };

    const mr = { iid: item.number, title: item.title, source_branch: item.sourceBranch ?? "?", target_branch: item.targetBranch ?? "?" };

    // 页脚动作：与 GitHub 插件一致，顺序固定，且「起草回复 / 起草 Issue」始终在。
    const actions: Array<{ key: string; label: string; onClick: () => void; primary?: boolean }> = [];
    if (item.kind === "mr") {
        actions.push({ key: "review", label: t("mr.action.review"), primary: true, onClick: () => hand(reviewPrompt({ target, mr, pipeline: item.ci ? { id: 0, status: item.ci } : undefined })) });
        actions.push({ key: "triage", label: t("mr.action.triage"), onClick: () => hand(triagePrompt({ target, mr: { ...mr, head_pipeline: item.ci ? { id: 0, status: item.ci } : null } })) });
        if (failedJobs.length || item.ci === "failed") {
            actions.push({
                key: "fix",
                label: t("mr.action.fixPipeline"),
                onClick: () => hand(fixPipelinePrompt({ target, mr, pipeline: { id: 0, status: item.ci ?? "failed", ref: item.sourceBranch }, failedJobs: failedJobs.map((name) => ({ name, status: "failed" })) })),
            });
        }
    } else {
        actions.push({
            key: "analyze",
            label: t("items.action.analyzeIssue"),
            primary: true,
            onClick: () => hand(issuePrompt({ target, issue: { iid: item.number, title: item.title }, description: issue?.description })),
        });
    }
    // 起草回复：没有讨论也保留——用户会想先起草再发。
    actions.push({
        key: "reply",
        label: t("items.action.draftReply"),
        onClick: () =>
            hand(
                replyPrompt({
                    target,
                    item: { iid: item.number, title: item.title },
                    kind: item.kind,
                    latest: discussion.slice(-2).map((note) => `${note.author?.username ?? "?"}：${(note.body ?? "").slice(0, 120)}`),
                }),
            ),
    });
    // 起草 Issue：从这条条目出发提一个新问题（原本在面板标题旁，移到这里更贴合「读完再说」）。
    actions.push({ key: "draft-issue", label: t("panel.draftIssue"), onClick: () => hand(draftIssuePrompt({ target, context: `${item.title}${discussion[0]?.body ? `\n\n${String(discussion[0].body).slice(0, 400)}` : ""}` })) });

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent
                showCloseButton={false}
                aria-describedby={undefined}
                style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 0,
                    padding: 0,
                    overflow: "hidden",
                    width: "100%",
                    maxWidth: "min(90rem, calc(100vw - 3rem))",
                    height: "min(88vh, 900px)",
                }}
            >
                <div {...PLUGIN_SCOPE_PROPS} style={{ display: "flex", flexDirection: "column", flex: "1 1 auto", minHeight: 0, minWidth: 0 }}>
                    <header className="flex shrink-0 items-start gap-3 px-6 pt-5 pb-4">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                            <ItemKindIcon kind={item.kind} state={item.state} />
                        </span>
                        <div className="min-w-0 flex-1 pr-8">
                            <DialogTitle className="text-[15px] leading-snug font-semibold">
                                {item.title}
                                <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">{marker}</span>
                            </DialogTitle>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted-foreground">
                                <span className="truncate">{item.repo}</span>
                                {item.author ? <span>@{item.author}</span> : null}
                                {item.updatedAt ? <span>{relativeTime(item.updatedAt, locale)}</span> : null}
                                {/* 第二行右端：总的改动量，GitHub 也是在标题区给这个数。 */}
                                {files.length ? (
                                    <span className="ml-auto flex shrink-0 items-center gap-1.5 tabular-nums">
                                        <span>{t("preview.fileCount", { count: files.length })}</span>
                                        <span className="text-emerald-600 dark:text-emerald-400">+{totals.added}</span>
                                        <span className="text-red-600 dark:text-red-400">−{totals.removed}</span>
                                    </span>
                                ) : null}
                            </div>
                            {item.sourceBranch && item.targetBranch ? (
                                <p className="m-0 mt-1.5 flex flex-wrap items-center gap-1 font-mono text-[11px] text-muted-foreground">
                                    <span className="inline-flex items-center gap-1 rounded bg-muted px-1 py-px text-foreground">
                                        {item.sourceBranch}
                                        <button
                                            type="button"
                                            aria-label={`在 GitLab 中打开 ${item.sourceBranch}`}
                                            title={`在 GitLab 中打开 ${item.sourceBranch}`}
                                            onClick={() => webUrl && deps.openExternal(`${webUrl.replace(/\/merge_requests\/.*$/, "")}/-/tree/${encodeURIComponent(item.sourceBranch!)}`)}
                                            className="inline-flex size-3.5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                                        >
                                            <span aria-hidden="true" className="icon-[solar--square-arrow-right-up-linear] size-2.5" />
                                        </button>
                                    </span>
                                    <span aria-hidden="true">→</span>
                                    <span className="inline-flex items-center gap-1 rounded bg-muted px-1 py-px">
                                        {item.targetBranch}
                                        <button
                                            type="button"
                                            aria-label={`在 GitLab 中打开 ${item.targetBranch}`}
                                            title={`在 GitLab 中打开 ${item.targetBranch}`}
                                            onClick={() => webUrl && deps.openExternal(`${webUrl.replace(/\/merge_requests\/.*$/, "")}/-/tree/${encodeURIComponent(item.targetBranch!)}`)}
                                            className="inline-flex size-3.5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                                        >
                                            <span aria-hidden="true" className="icon-[solar--square-arrow-right-up-linear] size-2.5" />
                                        </button>
                                    </span>
                                </p>
                            ) : null}
                            {/* 状态胶囊：不同状态用不同辅助色，包裹主文字。 */}
                            <p className="m-0 mt-2">
                                <span
                                    className={cn(
                                        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                                        item.state === "merged"
                                            ? "bg-violet-500/12 text-violet-600 dark:text-violet-400"
                                            : item.state === "closed"
                                              ? "bg-red-500/12 text-red-600 dark:text-red-400"
                                              : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
                                    )}
                                >
                                    <span aria-hidden="true" className="icon-[solar--git-pull-request-linear] size-3" />
                                    {t(`mr.state.${item.state === "open" ? "opened" : item.state}`)}
                                    {item.ci ? <span className="opacity-70">· {t(`pipeline.status.${item.ci}`)}</span> : null}
                                </span>
                            </p>
                        </div>
                        <DialogClose asChild>
                            <Button variant="ghost" size="icon-sm" className="absolute top-4 right-4" aria-label={t("common.close")} title={t("common.close")}>
                                <span aria-hidden="true" className="icon-[solar--close-circle-linear] size-4" />
                            </Button>
                        </DialogClose>
                    </header>

                    <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                        {error ? <p className="m-0 rounded-xl bg-destructive/10 px-3 py-2 text-[12px] text-destructive">{error instanceof Error ? error.message : String(error)}</p> : null}
                        {loading && !detail && !issue ? <InboxSkeleton rows={5} /> : null}

                        <div className="grid grid-cols-1 gap-4 rounded-2xl bg-muted/30 p-4 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.35fr)]">
                            {/* 左：描述与讨论 */}
                            <div className="flex min-w-0 flex-col gap-4">
                                <section aria-label={t("dialog.tab.overview")}>
                                    <h4 className="m-0 mb-1.5 text-[10.5px] font-medium tracking-wide text-muted-foreground uppercase">{t("dialog.tab.overview")}</h4>
                                    <p className="m-0 text-[12.5px] leading-[1.65] whitespace-pre-wrap text-foreground/90">
                                        {(item.kind === "issue" ? issue?.description : detail?.description) || t("dialog.noDescription")}
                                    </p>
                                    {item.labels.length ? (
                                        <p className="m-0 mt-2 flex flex-wrap gap-1">
                                            {item.labels.slice(0, 6).map((label) => (
                                                <LabelChip key={label.name} label={label} />
                                            ))}
                                        </p>
                                    ) : null}
                                </section>

                                {discussion.length ? (
                                    <section aria-label={t("dialog.tab.discussion")}>
                                        <h4 className="m-0 mb-1.5 text-[10.5px] font-medium tracking-wide text-muted-foreground uppercase">
                                            {t("dialog.tab.discussion")} · {discussion.length}
                                        </h4>
                                        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                                            {discussion.map((note) => (
                                                <li key={note.id} className="rounded-xl bg-muted/40 px-3 py-2">
                                                    <p className="m-0 text-[10.5px] text-muted-foreground">
                                                        @{note.author?.username ?? "?"}
                                                        {note.created_at ? ` · ${relativeTime(note.created_at, locale)}` : ""}
                                                    </p>
                                                    <p className="m-0 mt-1 text-[12.5px] leading-[1.6] whitespace-pre-wrap text-foreground/90">{(note.body ?? "").slice(0, 1200)}</p>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                ) : null}
                            </div>

                            {/* 右：检查 / 改动文件 / 链接 */}
                            <aside aria-label={t("preview.meta")} className="flex min-w-0 flex-col gap-4">
                                <section>
                                    <h4 className="m-0 mb-1.5 text-[10.5px] font-medium tracking-wide text-muted-foreground uppercase">{t("dialog.tab.checks")}</h4>
                                    {jobs.length ? (
                                        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[11.5px]">
                                            {jobs.slice(0, 10).map((job) => (
                                                <li key={job.id} className="flex items-center gap-1.5">
                                                    <span
                                                        aria-hidden="true"
                                                        className={cn(
                                                            "size-1.5 shrink-0 rounded-full",
                                                            job.status === "failed" ? "bg-red-500" : job.status === "success" ? "bg-emerald-500" : "bg-amber-500",
                                                        )}
                                                    />
                                                    <span className="min-w-0 truncate text-muted-foreground" title={job.name}>
                                                        {job.name}
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="m-0 text-[11.5px] text-muted-foreground">{t("dialog.noPipeline")}</p>
                                    )}
                                </section>

                                <section>
                                    <h4 className="m-0 mb-1.5 text-[10.5px] font-medium tracking-wide text-muted-foreground uppercase">
                                        {t("dialog.tab.changes")}
                                        {files.length ? <span className="ml-1 font-normal normal-case">· {files.length}</span> : null}
                                    </h4>
                                    {files.length ? (
                                        <div className="flex flex-col gap-1">
                                            {files.slice(0, 40).map((file) => (
                                                <DiffFile
                                                    key={`${file.old_path}-${file.new_path}`}
                                                    file={file}
                                                    onOpen={(path) => webUrl && deps.openExternal(`${webUrl}/diffs?file_path=${encodeURIComponent(path)}`)}
                                                />
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="m-0 text-[11.5px] text-muted-foreground">{t("mr.noChanges")}</p>
                                    )}
                                </section>

                            </aside>
                        </div>
                    </div>

                    <footer className="flex shrink-0 flex-wrap items-center gap-2 bg-muted/40 px-6 py-3">
                        {actions.map((action) => (
                            <Button key={action.key} size="sm" variant={action.primary ? "primary" : "secondary"} title={action.label} onClick={action.onClick}>
                                <span aria-hidden="true" className="icon-[solar--magic-stick-3-linear] size-3.5" />
                                {action.label}
                            </Button>
                        ))}
                        <div className="ml-auto flex items-center gap-1.5">
                            <Button size="sm" variant="ghost" aria-label={t("view.refresh")} title={t("view.refresh")} onClick={() => setTick((value) => value + 1)} disabled={loading}>
                                <span aria-hidden="true" className={cn("icon-[solar--refresh-linear] size-3.5", loading && "animate-spin")} />
                            </Button>
                            {webUrl ? (
                                <Button size="sm" variant="secondary" title={t("common.openInGitlab")} onClick={() => deps.openExternal(webUrl)}>
                                    {t("common.openInGitlab")}
                                </Button>
                            ) : null}
                            <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                    deps.store.openProject(`${item.host}:${item.repo}`);
                                    deps.openWorkbench();
                                    onClose();
                                }}
                            >
                                {t("preview.openInWorkbench")}
                            </Button>
                        </div>
                    </footer>
                </div>
            </DialogContent>
        </Dialog>
    );
}
