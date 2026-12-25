import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { type IssueRow, fetchIssue } from "../../../domain/issues";
import { type LabelRow, listLabels } from "../../../domain/labels";
import type { RemoteTarget } from "../../../domain/instance";
import { type DiscussionNote, type FileDiff, type MergeRequestDetail, fetchMergeRequestDetail, fetchMergeRequestDiscussions, fetchMergeRequestDiffs, fetchPipeline } from "../../../domain/merge-requests";
import { fixPipelinePrompt, issuePrompt, replyPrompt, reviewPrompt, triagePrompt } from "../../../domain/handoff-prompts";
import type { WorkItem } from "../../../domain/work-item";
import { type WriteAction, planWrite, runWrite } from "../../../domain/write-actions";
import { publicHost, rewriteWebUrl } from "../../../domain/web-links";
import { DetailSkeleton } from "../../../shared/components/column-skeletons";
import { ItemKindIcon, LabelChip } from "../../../shared/components/item-kind-icon";
import { SectionHeading } from "../../../shared/components/section-heading";
import { DiffFile } from "./diff-file";
import { relativeTime } from "../../../shared/formatters/relative-time";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";

/**
 * 选中条目的详情栏 —— 与 GitHub 插件的 DetailPane 同一布局：
 * 头部（图标 / 标题 / 元信息 / 刷新·在 GitLab 打开·关闭）→ 动作行（AI 场景按钮 + 写操作菜单）
 * → 滚动正文（说明 / 流水线 / 讨论 / 变更）。
 */
export function DetailPane({ deps, item, onClose }: { deps: WorkbenchDeps; item: WorkItem; onClose: () => void }): ReactElement {
    const { t, locale } = useTranslation();
    const [detail, setDetail] = useState<MergeRequestDetail | null>(null);
    const [issue, setIssue] = useState<{ description?: string | null; notes: Array<{ id: number; body?: string; author?: { username?: string }; created_at?: string }> } | null>(null);
    const [files, setFiles] = useState<FileDiff[]>([]);
    const [notes, setNotes] = useState<DiscussionNote[]>([]);
    const [jobs, setJobs] = useState<Array<{ id: number; name: string; status: string }>>([]);
    const [labels, setLabels] = useState<LabelRow[]>([]);
    const [viewerUsername, setViewerUsername] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<unknown>(null);
    const [tick, setTick] = useState(0);
    const [busy, setBusy] = useState(false);
    const [writeOpen, setWriteOpen] = useState(false);
    const writeBox = useRef<HTMLDivElement | null>(null);
    const [draft, setDraft] = useState<{
        kind: "comment" | "edit-comment" | "add-labels";
        value: string;
        picked: string[];
        initial: string[];
        /** 编辑时目标评论 id；回复时写在正文前面。 */
        noteId?: number;
        replyTo?: string;
    } | null>(null);

    const target: RemoteTarget = useMemo(() => ({ host: item.host, path: item.repo }), [item.host, item.repo]);
    const webUrl = rewriteWebUrl(item.url, publicHost(item.host, deps.store.getSettings().instances));

    useEffect(() => {
        let live = true;
        setLoading(true);
        setError(null);
        // 换条目先清空：上一条的 job / diff 不能留在屏幕上。
        setJobs([]);
        setFiles([]);
        setNotes([]);
        setIssue(null);
        setDetail(null);
        const load = async () => {
            if (item.kind === "issue") {
                const next = await fetchIssue(deps.client, target.host, target.path, item.number);
                if (!live) return;
                setIssue({ description: next.description, notes: next.notes });
                setNotes([]);
                setFiles([]);
                return;
            }
            const project = await deps.client.projectRef(target.host, target.path);
            const [raw, nextDetail, diffs, discussion] = await Promise.all([
                deps.client.api<Record<string, unknown>>(`projects/${project}/merge_requests/${item.number}`, { host: target.host }),
                fetchMergeRequestDetail(deps.client, target.host, target.path, item.number),
                fetchMergeRequestDiffs(deps.client, target.host, target.path, item.number).catch(() => []),
                fetchMergeRequestDiscussions(deps.client, target.host, target.path, item.number).catch(() => []),
            ]);
            if (!live) return;
            setDetail(nextDetail);
            setFiles(diffs);
            setNotes(discussion.filter((note) => !note.system));
            const pipelineId = (raw as { head_pipeline?: { id?: number } }).head_pipeline?.id;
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

    // 当前账号名：只在「能不能改删这条评论」上用到，取不到就只给回复。
    useEffect(() => {
        let live = true;
        void deps.client
            .readUsername?.(item.host)
            .then((name) => live && setViewerUsername(name ?? null))
            .catch(() => undefined);
        return () => {
            live = false;
        };
    }, [deps.client, item.host]);

    // 标签下拉的候选：项目里已有的标签。
    useEffect(() => {
        let live = true;
        void listLabels(deps.client, target.host, target.path)
            .then((rows) => live && setLabels(rows))
            .catch(() => undefined);
        return () => {
            live = false;
        };
    }, [deps.client, target.host, target.path]);

    // 菜单要能被「点空白处」和 Esc 收起：只靠再点一次按钮关，用起来像卡住。
    useEffect(() => {
        if (!writeOpen) return;
        const onDown = (event: MouseEvent) => {
            if (writeBox.current && !writeBox.current.contains(event.target as Node)) setWriteOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") setWriteOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [writeOpen]);

    const failedJobs = jobs.filter((job) => job.status === "failed").map((job) => job.name);
    const hand = (prompt: string) => {
        deps.insertPrompt(prompt);
        deps.notify(t("handoff.inserted"));
    };

    const run = async (action: WriteAction) => {
        setBusy(true);
        try {
            const request = { host: target.host, project: target.path, iid: item.number, scope: item.kind };
            await runWrite(deps.client, planWrite(action, request), request);
            deps.notify(t("dialog.sent"));
            setTick((value) => value + 1);
        } catch (reason) {
            deps.notify(reason instanceof Error ? reason.message : String(reason), reason);
        } finally {
            setBusy(false);
            setDraft(null);
            setWriteOpen(false);
        }
    };

    const aiActions: Array<{ key: string; label: string; prompt: string }> = [];
    if (item.kind === "mr") {
        const mr = { iid: item.number, title: item.title, source_branch: item.sourceBranch ?? "?", target_branch: item.targetBranch ?? "?" };
        aiActions.push({ key: "review", label: t("mr.action.review"), prompt: reviewPrompt({ target, mr, pipeline: item.ci ? { id: 0, status: item.ci } : undefined }) });
        aiActions.push({ key: "triage", label: t("mr.action.triage"), prompt: triagePrompt({ target, mr: { ...mr, head_pipeline: item.ci ? { id: 0, status: item.ci } : null } }) });
        if (failedJobs.length || item.ci === "failed") {
            aiActions.push({
                key: "fix",
                label: t("mr.action.fixPipeline"),
                prompt: fixPipelinePrompt({ target, mr, pipeline: { id: 0, status: item.ci ?? "failed", ref: item.sourceBranch }, failedJobs: failedJobs.map((name) => ({ name, status: "failed" })) }),
            });
        }
    } else {
        aiActions.push({ key: "analyze", label: t("items.action.analyzeIssue"), prompt: issuePrompt({ target, issue: { iid: item.number, title: item.title }, description: issue?.description }) });
    }
    const discussion = item.kind === "issue" ? (issue?.notes ?? []) : notes;
    if (discussion.length) {
        aiActions.push({
            key: "reply",
            label: t("items.action.draftReply"),
            prompt: replyPrompt({ target, item: { iid: item.number, title: item.title }, kind: item.kind, latest: discussion.slice(-2).map((note) => `${note.author?.username ?? "?"}：${(note.body ?? "").slice(0, 120)}`) }),
        });
    }

    return (
        <aside aria-label={t("view.detail")} className="flex h-full min-h-0 flex-col">
            <header className="flex items-start gap-2 px-5 pt-5 pb-3">
                <span className="pt-0.5">
                    <ItemKindIcon kind={item.kind} state={item.state} />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="m-0 mb-1.5 text-[15px] leading-snug font-semibold">{item.title}</h2>
                    <p className="m-0 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span className="tabular-nums">
                            {item.repo}
                            {item.kind === "mr" ? `!${item.number}` : `#${item.number}`}
                        </span>
                        <span>· {t(`mr.state.${item.state === "open" ? "opened" : item.state}`)}</span>
                        {item.author ? <span>· @{item.author}</span> : null}
                        {item.updatedAt ? <span>· {relativeTime(item.updatedAt, locale)}</span> : null}
                    </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                    <Button variant="ghost" size="icon-sm" aria-label={t("detail.refresh")} title={t("detail.refresh")} onClick={() => setTick((value) => value + 1)} disabled={loading}>
                        <span aria-hidden="true" className={`icon-[solar--refresh-linear] size-4 ${loading ? "animate-spin" : ""}`} />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={t("common.openInGitlab")} title={t("common.openInGitlab")} onClick={() => webUrl && deps.openExternal(webUrl)} disabled={!webUrl}>
                        <span aria-hidden="true" className="icon-[solar--square-arrow-right-up-linear] size-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={t("common.close")} title={t("common.close")} onClick={onClose}>
                        <span aria-hidden="true" className="icon-[solar--close-circle-linear] size-4" />
                    </Button>
                </div>
            </header>

            <div className="flex flex-wrap items-center gap-1.5 px-5 pb-3">
                {aiActions.map((action, index) => (
                    <Button key={action.key} size="sm" variant={index === 0 ? "primary" : "secondary"} disabled={busy} title={action.label} onClick={() => hand(action.prompt)}>
                        <span aria-hidden="true" className="icon-[solar--magic-stick-3-linear] size-3.5" />
                        {action.label}
                    </Button>
                ))}
                <div ref={writeBox} className="relative">
                    <Button size="sm" variant="ghost" title={t("write.menu")} onClick={() => setWriteOpen((value) => !value)} disabled={busy}>
                        {t("write.menu")}
                    </Button>
                    {writeOpen ? (
                        <div role="menu" className="absolute left-0 z-30 mt-1 flex w-44 flex-col gap-0.5 rounded-xl border border-border/60 bg-popover/95 p-1 shadow-xl backdrop-blur-xl">
                            <MenuItem label={t("mr.action.comment")} onClick={() => setDraft({ kind: "comment", value: "", picked: [], initial: [] })} />
                            <MenuItem label={t("dialog.addLabels")} onClick={() => setDraft({ kind: "add-labels", value: "", picked: item.labels.map((label) => label.name), initial: item.labels.map((label) => label.name) })} />
                            {item.kind === "mr" && item.state === "open" ? <MenuItem label={t("mr.action.approve")} onClick={() => void run({ kind: "approve" })} /> : null}
                            {item.kind === "mr" && item.state === "open" ? <MenuItem label={t("mr.action.merge")} onClick={() => void run({ kind: "merge" })} /> : null}
                            <MenuItem label={item.state === "open" ? t("mr.action.close") : t("mr.action.reopen")} onClick={() => void run({ kind: item.state === "open" ? "close" : "reopen" })} />
                        </div>
                    ) : null}
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8">
                {loading && !detail && !issue ? (
                    <DetailSkeleton />
                ) : error ? (
                    <p className="m-0 text-[12px] text-destructive">{error instanceof Error ? error.message : String(error)}</p>
                ) : (
                    <div className="flex flex-col gap-1">
                        <details open className="group">
                            <summary className="cursor-pointer list-none">
                                <SectionHeading title={t("dialog.tab.overview")} />
                            </summary>
                            <p className="m-0 px-2 text-[12.5px] leading-relaxed whitespace-pre-wrap text-foreground/85">
                                {(item.kind === "issue" ? issue?.description : detail?.description) || t("dialog.noDescription")}
                            </p>
                        </details>

                        {item.kind === "mr" && jobs.length ? (
                            <details open className="group">
                                <summary className="cursor-pointer list-none">
                                    <SectionHeading title={t("dialog.tab.pipeline")} count={jobs.length} />
                                </summary>
                                <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                                    {jobs.map((job) => (
                                        <li key={job.id} className="flex items-center gap-2 px-2 py-0.5 text-[11.5px]">
                                            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${job.status === "failed" ? "bg-red-500" : job.status === "success" ? "bg-emerald-500" : "bg-amber-500"}`} />
                                            <span className="min-w-0 flex-1 truncate text-foreground/85">{job.name}</span>
                                            <span className="shrink-0 text-[10px] text-muted-foreground">{t(`pipeline.status.${job.status}`) || job.status}</span>
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        ) : null}

                        {discussion.length ? (
                            <details open className="group">
                                <summary className="cursor-pointer list-none">
                                    <SectionHeading title={t("dialog.tab.discussion")} count={discussion.length} />
                                </summary>
                                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                                    {discussion.map((note) => {
                                        // GitLab 只允许作者改删自己的评论；服务端也会拒绝，这里先不给按钮。
                                        const mine = note.author?.username && note.author.username === viewerUsername;
                                        return (
                                            <li key={note.id} className="rounded-lg border border-border/40 bg-card/40 px-2 py-1.5">
                                                <p className="m-0 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                                                    @{note.author?.username ?? "?"}
                                                    {note.created_at ? <span>· {relativeTime(note.created_at, locale)}</span> : null}
                                                    <span className="flex-1" />
                                                    <button
                                                        type="button"
                                                        title={t("comment.reply")}
                                                        onClick={() =>
                                                            setDraft({
                                                                kind: "comment",
                                                                value: `> @${note.author?.username ?? "?"}：${(note.body ?? "").slice(0, 120)}\n\n`,
                                                                picked: [],
                                                                initial: [],
                                                                replyTo: note.author?.username,
                                                            })
                                                        }
                                                        className="rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground"
                                                    >
                                                        {t("comment.reply")}
                                                    </button>
                                                    {mine ? (
                                                        <>
                                                            <button
                                                                type="button"
                                                                title={t("comment.edit")}
                                                                onClick={() => setDraft({ kind: "edit-comment", value: note.body ?? "", picked: [], initial: [], noteId: note.id })}
                                                                className="rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground"
                                                            >
                                                                {t("comment.edit")}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                title={t("comment.delete")}
                                                                disabled={busy}
                                                                onClick={() => void run({ kind: "delete-note", noteId: note.id })}
                                                                className="rounded px-1 text-[10px] text-red-600 hover:bg-red-500/10 dark:text-red-400"
                                                            >
                                                                {t("comment.delete")}
                                                            </button>
                                                        </>
                                                    ) : null}
                                                </p>
                                                <p className="m-0 mt-0.5 text-[12px] whitespace-pre-wrap text-foreground/85">{note.body ?? ""}</p>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </details>
                        ) : null}

                        {files.length ? (
                            <details open>
                                <summary className="cursor-pointer list-none">
                                    <SectionHeading title={t("dialog.tab.changes")} count={files.length} />
                                </summary>
                                <div className="flex flex-col gap-1.5">
                                    {files.map((file) => (
                                        <DiffFile key={`${file.old_path}-${file.new_path}`} file={file} />
                                    ))}
                                </div>
                            </details>
                        ) : null}
                    </div>
                )}
            </div>

            {draft ? (
                <div className="border-t border-border/40 px-4 py-2">
                    {draft.kind !== "add-labels" ? (
                        <textarea
                            value={draft.value}
                            onChange={(event) => setDraft({ ...draft, value: event.target.value })}
                            rows={4}
                            placeholder={t("dialog.commentPlaceholder")}
                            className="w-full resize-y rounded-lg border border-border/50 bg-background/70 p-2 text-[12.5px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                    ) : (
                        <div className="flex flex-col gap-1.5">
                            {/* 预设标签：点一下就选中，不用记名字手打。 */}
                            {labels.length ? (
                                <div className="flex flex-wrap gap-1">
                                    {labels.map((label) => {
                                        const on = draft.picked.includes(label.name);
                                        return (
                                            <button
                                                key={label.name}
                                                type="button"
                                                aria-pressed={on}
                                                title={label.name}
                                                onClick={() =>
                                                    setDraft({
                                                        kind: "add-labels",
                                                        value: draft.value,
                                                        picked: on ? draft.picked.filter((name) => name !== label.name) : [...draft.picked, label.name],
                                                        initial: draft.initial,
                                                    })
                                                }
                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${on ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground hover:bg-accent"}`}
                                            >
                                                <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: label.color ?? "#8b8f9a" }} />
                                                {label.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : null}
                            <input
                                value={draft.value}
                                onChange={(event) => setDraft({ kind: "add-labels", value: event.target.value, picked: draft.picked, initial: draft.initial })}
                                placeholder={t("dialog.labelsPlaceholder")}
                                className="h-8 w-full rounded-lg border border-border/50 bg-background/70 px-2 text-[12.5px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </div>
                    )}
                    <div className="mt-1.5 flex items-center gap-1.5">
                        <Button
                            size="sm"
                            variant="primary"
                            disabled={
                                busy ||
                                (draft.kind !== "add-labels"
                                    ? !draft.value.trim()
                                    : // 标签：只有「选中集合」或输入框与初始状态不同才可提交——
                                      // 取消勾选一个已有标签同样是一次有效的移除。
                                      !draft.value.trim() &&
                                      draft.picked.length === draft.initial.length &&
                                      draft.picked.every((name) => draft.initial.includes(name)))
                            }
                            onClick={() => {
                                if (draft.kind === "edit-comment" && draft.noteId) {
                                    void run({ kind: "update-note", noteId: draft.noteId, body: draft.value.trim() });
                                    return;
                                }
                                if (draft.kind === "comment") {
                                    void run({ kind: "comment", body: draft.value.trim() });
                                    return;
                                }
                                const typed = draft.value.split(",").map((value) => value.trim()).filter(Boolean);
                                const picked = [...draft.picked, ...typed];
                                const added = picked.filter((name) => !draft.initial.includes(name));
                                const removed = draft.initial.filter((name) => !picked.includes(name));
                                void (async () => {
                                    if (added.length) await run({ kind: "add-labels", labels: added.join(",") });
                                    if (removed.length) await run({ kind: "remove-labels", labels: removed.join(",") });
                                    setDraft(null);
                                })();
                            }}
                        >
                            {t("dialog.send")}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                            {t("common.cancel")}
                        </Button>
                    </div>
                </div>
            ) : null}
        </aside>
    );
}

function MenuItem({ label, onClick }: { label: string; onClick: () => void }) {
    return (
        <button type="button" role="menuitem" title={label} onClick={onClick} className="rounded-md px-2 py-1 text-left text-[11.5px] text-foreground hover:bg-accent">
            {label}
        </button>
    );
}
