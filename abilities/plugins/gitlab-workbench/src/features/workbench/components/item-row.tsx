import { useTranslation } from "@vetta-org/plugin-sdk";
import { cn } from "@vetta-org/ui";
import { memo, type ReactElement } from "react";
import type { WorkItem } from "../../../domain/work-item";
import { relativeTime } from "../../../shared/formatters/relative-time";
import { CiBadge, ItemKindIcon, LabelChip } from "../../../shared/components/item-kind-icon";

/**
 * 一行条目。三处列表（收件箱 / 看板 / 仓库）共用。
 *
 * 与 GitHub 插件的行一一对应：图标、标题、右侧 CI 与评论数、下面一行是「编号 · 作者 · 时间 ·
 * 原因 · 标签」。`content-visibility` 让长列表滚动与重渲染都便宜。
 */
export const ItemRow = memo(function ItemRow({
    item,
    selected,
    hideRepo,
    onSelect,
}: {
    item: WorkItem;
    selected: boolean;
    /** 单仓库列表里项目名是噪音，只留 `!12`。 */
    hideRepo?: boolean;
    onSelect: (item: WorkItem) => void;
}): ReactElement {
    const { t, locale } = useTranslation();
    const finished = item.state !== "open";
    const marker = item.kind === "mr" ? `!${item.number}` : `#${item.number}`;
    return (
        <button
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(item)}
            className={cn(
                "flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors [contain-intrinsic-size:auto_56px] [content-visibility:auto]",
                selected ? "bg-accent" : "hover:bg-accent/50",
            )}
        >
            <span className="pt-0.5">
                <ItemKindIcon kind={item.kind} state={item.state} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-start gap-2">
                    <span className={cn("min-w-0 flex-1 text-[13px] leading-snug font-medium", finished ? "text-foreground/75" : "text-foreground")}>{item.title}</span>
                    <span className="flex shrink-0 items-center gap-1.5 pt-0.5">
                        {finished ? null : <CiBadge status={item.ci} />}
                        {item.comments > 0 ? (
                            <span className="flex items-center gap-0.5 text-[11px] text-muted-foreground tabular-nums">
                                <span aria-hidden="true" className="icon-[solar--chat-round-linear] size-3" />
                                {item.comments}
                            </span>
                        ) : null}
                    </span>
                </span>
                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="tabular-nums">{hideRepo ? marker : `${item.repo}${marker}`}</span>
                    {item.author ? <span>· @{item.author}</span> : null}
                    {item.updatedAt ? <span>· {relativeTime(item.updatedAt, locale)}</span> : null}
                    {item.state === "merged" ? <span className="rounded-full bg-violet-500/12 px-1.5 py-px text-violet-600 dark:text-violet-400">{t("mr.state.merged")}</span> : null}
                    {item.state === "closed" ? <span className="rounded-full bg-red-500/12 px-1.5 py-px text-red-600 dark:text-red-400">{t("mr.state.closed")}</span> : null}
                    {item.reason ? <span className="rounded-full bg-primary/12 px-1.5 py-px text-primary">{t(`inbox.group.${item.reason}`)}</span> : null}
                    {item.reminders && item.reminders > 1 ? <span className="tabular-nums">×{item.reminders}</span> : null}
                    {item.labels.slice(0, 3).map((label) => (
                        <LabelChip key={label.name} label={label} />
                    ))}
                </span>
            </span>
        </button>
    );
});
