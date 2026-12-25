import { useTranslation } from "@vetta-org/plugin-sdk";
import type { ReactElement } from "react";
import { compactNumber } from "../../../shared/formatters/compact-number";

interface Metric {
    key: string;
    icon: string;
    value: number;
    label: string;
    /** GitLab 的 `/-/` 路由。本实例把 `/issues` 301 到 `/-/issues`，而经典路由里的
     * stargazers / forks / project_members 已被移除——用不带前缀的地址点开就是 404。 */
    path: string;
}

/**
 * 仓库一眼可见的六个数字 —— 与 GitHub 插件的 RepoStatsCard 同规格：
 * 三列两行、图标 + 标签在上、数字在下、整格可点。
 *
 * 两点与上一版不同：
 * - **0 也显示**。GitHub 那份面板不隐藏 0，隐藏会让人以为「没这项」而不是「就是 0」。
 * - 链接统一走 `/-/` 前缀：本实例已把经典路由重定向到它，而星标 / 派生 / 成员三页在经典
 *   路由下已经不存在（点开 404）。
 */
export function ProjectStatsCard({
    baseUrl,
    openIssues,
    openMergeRequests,
    assignedToMe,
    members,
    stars,
    forks,
    locale,
    onOpen,
}: {
    /** `https://<对外域名>/<group>/<project>` */
    baseUrl: string;
    openIssues: number | null;
    openMergeRequests: number | null;
    assignedToMe: number | null;
    members: string[];
    stars: number | null;
    forks: number | null;
    locale: string;
    onOpen: (url: string) => void;
}): ReactElement {
    const { t } = useTranslation();

    const metrics: Metric[] = [
        { key: "stars", icon: "icon-[solar--star-linear]", value: stars ?? 0, label: t("project.stat.stars"), path: "/-/stargazers" },
        { key: "forks", icon: "icon-[solar--code-square-linear]", value: forks ?? 0, label: t("project.stat.forks"), path: "/-/forks" },
        { key: "members", icon: "icon-[solar--users-group-rounded-linear]", value: members.length, label: t("project.stat.members"), path: "/-/project_members" },
        { key: "issues", icon: "icon-[solar--clipboard-list-linear]", value: openIssues ?? 0, label: t("project.stat.openIssues"), path: "/-/issues" },
        { key: "mrs", icon: "icon-[solar--git-pull-request-linear]", value: openMergeRequests ?? 0, label: t("project.stat.openMrs"), path: "/-/merge_requests" },
        { key: "mine", icon: "icon-[solar--user-check-linear]", value: assignedToMe ?? 0, label: t("project.stat.mine"), path: "/-/merge_requests?scope=assigned_to_me" },
    ];

    return (
        <section aria-label={t("stats.label")} className="rounded-2xl bg-muted/40 p-2">
            <div className="grid grid-cols-3 gap-1.5">
                {metrics.map((metric) => (
                    <button
                        key={metric.key}
                        type="button"
                        title={`${metric.label}: ${metric.value.toLocaleString(locale)}`}
                        onClick={() => onOpen(`${baseUrl}${metric.path}`)}
                        className="flex flex-col items-start gap-1 rounded-xl bg-background/70 px-2.5 py-2.5 text-left transition-colors hover:bg-background"
                    >
                        <span className="flex w-full items-center gap-1 text-[10px] text-muted-foreground">
                            <span aria-hidden="true" className={`${metric.icon} size-3 shrink-0`} />
                            <span className="truncate">{metric.label}</span>
                        </span>
                        <span className="text-[15px] leading-tight font-semibold tabular-nums">{compactNumber(metric.value, locale)}</span>
                    </button>
                ))}
            </div>
        </section>
    );
}
