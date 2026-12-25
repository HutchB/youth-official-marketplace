import { useActiveConversation, useTranslation } from "@vetta-org/plugin-sdk";
import { useEffect, useState } from "react";
import { pipelineTone } from "../../../domain/gitlab-types";
import { listMergeRequests } from "../../../domain/merge-requests";
import { listIssues } from "../../../domain/issues";
import { listProjectPipelines } from "../../../domain/pipelinese";
import { GitLabMark } from "../../../shared/components/gitlab-mark";
import { StatusPill } from "../../../shared/components/status-pill";
import { useProjectProbe } from "../../current-project/hooks/use-project-probe";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";

/**
 * 最新一轮回复下方的项目摘要。
 *
 * 只在当前对话目录属于 GitLab 项目时出现，一行说清「这个项目现在怎么样」：打开中的合并请求数、
 * 指派给我的数量、默认分支最新流水线状态。点一下进工作台。
 */
export function ProjectTurnCard({ deps }: { deps: WorkbenchDeps }) {
    const { t } = useTranslation();
    const { cwd } = useActiveConversation();
    const probe = useProjectProbe(deps.probes, cwd);
    const [summary, setSummary] = useState<{ open: number | null; assigned: number | null; issues: number | null; pipeline: string | null } | null>(null);

    const target = probe?.kind === "project" ? probe.target : null;
    const host = target?.host ?? null;
    const path = target?.path ?? null;

    useEffect(() => {
        if (!host || !path) {
            setSummary(null);
            return;
        }
        let live = true;
        void (async () => {
            try {
                const [mine, all, issues, pipelines] = await Promise.all([
                    listMergeRequests(deps.client, host, path, { scope: "assigned_to_me", state: "opened", perPage: 1 }),
                    listMergeRequests(deps.client, host, path, { state: "opened", perPage: 1 }),
                    listIssues(deps.client, host, path, { scope: "assigned_to_me", state: "opened", perPage: 1 }).catch(() => null),
                    // 走 projectRef：`projects/<path%2F…>` 在部分实例上是 404。
                    listProjectPipelines(deps.client, host, path, { perPage: 1 }).catch(() => null),
                ]);
                if (!live) return;
                setSummary({
                    open: all.total ?? all.items.length,
                    assigned: mine.total ?? mine.items.length,
                    issues: issues ? (issues.total ?? issues.items.length) : null,
                    pipeline: pipelines?.items[0]?.status ?? null,
                });
            } catch {
                if (live) setSummary(null);
            }
        })();
        return () => {
            live = false;
        };
    }, [deps.client, host, path]);

    if (!target || !summary) return null;

    // 一行痕迹：项目 + 待我处理数。按钮交给活动面板，别在两处重复入口。
    return (
        <button
            type="button"
            onClick={() => {
                deps.store.openProject(`${target.host}:${target.path}`);
                deps.openWorkbench();
            }}
            title={t("conversation.projectCard.open")}
            className="my-1.5 flex max-w-full min-w-0 items-center gap-2 rounded-lg border border-border/30 bg-muted/20 px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent/40"
        >
            <GitLabMark className="size-3 shrink-0" />
            <span className="min-w-0 max-w-[15rem] truncate text-foreground">{target.path}</span>
            <span className="shrink-0 tabular-nums">{t("conversation.projectCard.openMrs", { count: summary.open ?? 0 })}</span>
            {summary.assigned ? <span className="shrink-0 tabular-nums">· {t("conversation.projectCard.mine", { count: summary.assigned })}</span> : null}
            <span aria-hidden="true" className="icon-[solar--alt-arrow-right-linear] size-3 shrink-0 opacity-50" />
        </button>
    );
}
