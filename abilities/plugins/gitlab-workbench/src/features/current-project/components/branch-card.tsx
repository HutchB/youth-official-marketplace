import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button, cn } from "@vetta-org/ui";
import { useEffect, useState, type ReactElement } from "react";
import { type BranchStatus, type BranchSuggestion, fetchBranchStatus, suggestForBranch } from "../../../domain/local-branch";
import type { MergeRequestRow } from "../../../domain/merge-requests";
import type { RemoteTarget } from "../../../domain/instance";
import { branchStepPrompt, fixPipelinePrompt, reviewPrompt } from "../../../domain/handoff-prompts";
import { StatusPill } from "../../../shared/components/status-pill";
import { relativeTime } from "../../../shared/formatters/relative-time";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";

type Tone = "emerald" | "amber" | "sky" | "violet" | "muted";

const TONE: Record<Tone, string> = {
    emerald: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    amber: "bg-amber-500/14 text-amber-700 dark:text-amber-400",
    sky: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
    violet: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
    muted: "bg-background/70 text-muted-foreground",
};

/** 一个最需要先说的状态：未提交 > 落后 > 没推送 > 待推送 > 已同步。 */
function branchState(status: BranchStatus): { tone: Tone; icon: string; key: string; count?: number } {
    if (status.changed > 0) return { tone: "amber", icon: "icon-[solar--text-cross-square-linear]", key: "branch.state.dirty", count: status.changed };
    if ((status.behind ?? 0) > 0) return { tone: "sky", icon: "icon-[solar--arrow-down-linear]", key: "branch.state.behind", count: status.behind ?? 0 };
    if (status.upstream === null) return { tone: "muted", icon: "icon-[solar--cloud-linear]", key: "branch.state.local" };
    if ((status.ahead ?? 0) > 0) return { tone: "violet", icon: "icon-[solar--arrow-up-linear]", key: "branch.state.ahead", count: status.ahead ?? 0 };
    return { tone: "emerald", icon: "icon-[solar--check-circle-linear]", key: "branch.state.synced" };
}

const SUGGESTION_ICON: Record<BranchSuggestion, string> = {
    "commit-and-mr": "icon-[solar--git-commit-linear]",
    pull: "icon-[solar--download-minimalistic-linear]",
    "push-and-mr": "icon-[solar--cloud-upload-linear]",
    "create-mr": "icon-[solar--git-pull-request-linear]",
    clean: "icon-[solar--check-circle-linear]",
};

/**
 * 工作副本的状态 —— 与 GitHub 插件的 BranchCard 同一外形与同一套结论：
 * 分支名 + 目标分支 + 状态徽标 → 领先/落后/未提交三格 → 最近一次提交 →
 * 「这条分支的 MR」或「下一步该做什么」。
 *
 * 「下一步」是这块的重点：光把三个数字摆出来，用户还得自己想先做什么。结论由
 * `suggestForBranch` 给（纯函数，测试钉住），按钮把带上下文的提示词放进输入框。
 */
export function BranchCard({
    deps,
    target,
    mr,
    cwd,
    defaultBranch,
    refreshKey = 0,
}: {
    deps: WorkbenchDeps;
    target: RemoteTarget;
    mr: MergeRequestRow | null;
    cwd: string;
    defaultBranch?: string | null;
    refreshKey?: number;
}): ReactElement | null {
    const { t, locale } = useTranslation();
    const [status, setStatus] = useState<BranchStatus | null>(null);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        let live = true;
        setLoaded(false);
        void fetchBranchStatus(deps.client, cwd)
            .then((next) => {
                if (live) setStatus(next);
            })
            .catch(() => {
                if (live) setStatus(null);
            })
            .finally(() => {
                if (live) setLoaded(true);
            });
        return () => {
            live = false;
        };
    }, [deps.client, cwd, refreshKey]);

    if (!loaded) {
        // 静态占位而不是无限 animate-pulse：git 被禁用 / 分离头指针时状态是 null，
        // 一直呼吸的骨架会让整个面板看起来在闪。
        return <div className="h-24 rounded-2xl bg-muted/40" aria-hidden />;
    }
    if (!status) return null;

    const hand = (prompt: string) => {
        // 起草 PR 基于当前分支，必须留在当前会话。
        deps.insertPrompt(prompt, { local: true });
        deps.notify(t("handoff.inserted"));
    };

    const base = defaultBranch ?? null;
    const onDefault = base !== null && status.name === base;
    const state = branchState(status);

    return (
        <section aria-label={t("branch.label")} className="flex flex-col gap-3 rounded-2xl bg-muted/50 p-3">
            <header className="flex items-start gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-background">
                    <span aria-hidden="true" className="icon-[solar--git-branch-linear] size-4" />
                </span>
                <div className="min-w-0 flex-1">
                    <p className="m-0 truncate font-mono text-[13px] font-semibold" title={status.name}>
                        {status.name || "—"}
                    </p>
                    <p className="m-0 mt-0.5 flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                        <span aria-hidden="true" className="icon-[solar--arrow-right-linear] size-3 shrink-0" />
                        {onDefault ? t("branch.default") : t("branch.into", { base: base ?? "—" })}
                        {status.upstream ? <span className="truncate font-mono">· {status.upstream}</span> : null}
                    </p>
                </div>
                <span className={cn("flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", TONE[state.tone])}>
                    <span aria-hidden="true" className={cn(state.icon, "size-3")} />
                    {t(state.key, { count: state.count ?? 0 })}
                </span>
            </header>

            <div className="grid grid-cols-3 gap-1.5">
                {[
                    { icon: "icon-[solar--arrow-up-linear]", label: t("branch.ahead"), value: status.ahead, key: "ahead" },
                    { icon: "icon-[solar--arrow-down-linear]", label: t("branch.behind"), value: status.behind, key: "behind" },
                    { icon: "icon-[solar--document-text-linear]", label: t("branch.changed"), value: status.changed, key: "changed" },
                ].map((cell) => (
                    <div key={cell.key} className="flex flex-col items-start gap-0.5 rounded-xl bg-background/70 px-2.5 py-2">
                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                            <span aria-hidden="true" className={`${cell.icon} size-3`} />
                            {cell.label}
                        </span>
                        <span className="text-[15px] leading-tight font-semibold tabular-nums">{cell.value ?? 0}</span>
                    </div>
                ))}
            </div>

            {status.lastCommit ? (
                <p className="m-0 flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                    <span aria-hidden="true" className="icon-[solar--git-commit-linear] size-3.5 shrink-0" />
                    <span className="min-w-0 flex-1 truncate" title={status.lastCommit.subject}>
                        {status.lastCommit.subject}
                    </span>
                    <span className="shrink-0">{relativeTime(status.lastCommit.at, locale)}</span>
                </p>
            ) : null}

            {mr ? (
                <div className="flex flex-col gap-2.5 rounded-xl bg-background p-3">
                    <div className="flex items-start gap-2">
                        <span aria-hidden="true" className="mt-0.5 icon-[solar--git-pull-request-linear] size-4 shrink-0 text-violet-500" />
                        <span className="min-w-0 flex-1 text-[12px] leading-snug font-medium">
                            {mr.title} <span className="font-normal text-muted-foreground">!{mr.iid}</span>
                        </span>
                        {mr.head_pipeline ? <StatusPill tone={mr.head_pipeline.status === "failed" ? "failed" : "ok"} label={t(`pipeline.status.${mr.head_pipeline.status}`)} /> : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pl-6">
                        <Button size="sm" variant="secondary" onClick={() => hand(reviewPrompt({ target, mr, pipeline: mr.head_pipeline ? { id: mr.head_pipeline.id, status: mr.head_pipeline.status } : undefined }))}>
                            {t("branch.action.review")}
                        </Button>
                        {mr.head_pipeline?.status === "failed" ? (
                            <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => hand(fixPipelinePrompt({ target, mr, pipeline: { id: mr.head_pipeline!.id, status: mr.head_pipeline!.status, ref: mr.source_branch }, failedJobs: [] }))}
                            >
                                {t("branch.action.fixPipeline")}
                            </Button>
                        ) : null}
                        {mr.web_url ? (
                            <Button size="sm" variant="ghost" onClick={() => deps.openExternal(mr.web_url!)}>
                                <span aria-hidden="true" className="icon-[solar--arrow-right-up-linear] size-3.5" />
                                {t("common.openInGitlab")}
                            </Button>
                        ) : null}
                    </div>
                </div>
            ) : (
                <NextStep
                    suggestion={suggestForBranch(status, base)}
                    status={status}
                    onInsert={(step) =>
                        hand(
                            branchStepPrompt({
                                step,
                                target,
                                branch: status.name,
                                defaultBranch: base,
                                changed: status.changed,
                                ahead: status.ahead ?? 0,
                                behind: status.behind ?? 0,
                            }),
                        )
                    }
                />
            )}
        </section>
    );
}

function NextStep({
    suggestion,
    status,
    onInsert,
}: {
    suggestion: BranchSuggestion;
    status: BranchStatus;
    onInsert: (step: Exclude<BranchSuggestion, "clean">) => void;
}): ReactElement {
    const { t } = useTranslation();
    const params = { changed: status.changed, behind: status.behind ?? 0, ahead: status.ahead ?? 0 };
    return (
        <div className="flex flex-col gap-2.5 rounded-xl bg-background p-3">
            <div className="flex items-start gap-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                    <span aria-hidden="true" className={cn(SUGGESTION_ICON[suggestion], "size-3.5")} />
                </span>
                <div className="min-w-0">
                    <p className="m-0 text-[12px] font-medium">{t(`branch.next.${suggestion}.title`, params)}</p>
                    <p className="m-0 mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{t(`branch.next.${suggestion}.body`, params)}</p>
                </div>
            </div>
            {suggestion === "clean" ? null : (
                <div className="flex flex-wrap gap-1.5 pl-[38px]">
                    <Button size="sm" variant="primary" onClick={() => onInsert(suggestion)}>
                        <span aria-hidden="true" className="icon-[solar--magic-stick-3-linear] size-3.5" />
                        {t(`branch.next.${suggestion}.action`)}
                    </Button>
                </div>
            )}
        </div>
    );
}
