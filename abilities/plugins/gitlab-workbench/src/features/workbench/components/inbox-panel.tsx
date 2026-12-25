import { useTranslation } from "@vetta-org/plugin-sdk";
import type { ReactElement } from "react";
import type { WorkItem } from "../../../domain/work-item";
import { EmptyState } from "../../../shared/components/empty-state";
import { ItemRow } from "./item-row";

/**
 * 「需要我」——GitLab 待办按动作分组。
 *
 * 顺序是「要我评审 → 指派给我 → 提到我 → 流水线失败 → 其它」，与 GitHub 插件的分组同构；
 * 组名直接回答「我该做什么」。
 */
export function InboxPanel({
    items,
    selectedKey,
    onSelect,
}: {
    items: WorkItem[];
    selectedKey: string | null;
    onSelect: (item: WorkItem) => void;
}): ReactElement {
    const { t } = useTranslation();
    if (!items.length) {
        return (
            <EmptyState title={t("inbox.empty.title")} tone="neutral">
                {t("inbox.empty.body")}
            </EmptyState>
        );
    }
    const order = ["review", "assigned", "mentions", "failed", "other"];
    const groups = order
        .map((group) => ({ group, rows: items.filter((item) => item.reason === group) }))
        .filter((entry) => entry.rows.length > 0);

    return (
        <div className="flex flex-col">
            {groups.map(({ group, rows }) => (
                <section key={group} aria-label={t(`inbox.group.${group}`)} className="mb-2">
                    <h3 className="m-0 flex items-center gap-2 px-2.5 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                        {t(`inbox.group.${group}`)}
                        <span className="text-[11px] tabular-nums text-muted-foreground/70">{rows.length}</span>
                    </h3>
                    <div className="flex flex-col gap-0.5">
                        {rows.map((item) => (
                            <ItemRow key={item.key} item={item} selected={selectedKey === item.key} onSelect={onSelect} />
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}
