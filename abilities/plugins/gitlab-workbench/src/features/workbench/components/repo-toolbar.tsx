import { useTranslation } from "@vetta-org/plugin-sdk";
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import type { LabelRow } from "../../../domain/labels";
import { SelectMenu } from "../../../shared/components/select-menu";
import type { RepoFilters } from "../hooks/use-repo-filters";

/**
 * 一行筛选栏：搜索框 + 右侧筛选按钮，下面是「开放 / 已关闭 / 全部」三个玻璃卡。
 *
 * 状态分段从弹层搬到这里：GitHub 插件就是这么放的，不用点开才知道当前在看哪一段。
 * 输入框用深色底（`bg-background/60`）而不是灰底，与两侧卡片同一层次。
 */
export function RepoToolbar({ filters, labels, extra }: { filters: RepoFilters; labels: LabelRow[]; extra?: ReactNode }): ReactElement {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement | null>(null);

    // 点空白处收起：只靠再点一次按钮关，用起来像卡住。
    useEffect(() => {
        if (!open) return;
        const onDown = (event: MouseEvent) => {
            if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const stateOptions = (
        filters.kind === "mr"
            ? ([
                  ["opened", t("mr.state.opened")],
                  ["merged", t("mr.state.merged")],
                  ["closed", t("mr.state.closed")],
                  ["all", t("mr.state.all")],
              ] as const)
            : ([
                  ["opened", t("mr.state.opened")],
                  ["closed", t("mr.state.closed")],
                  ["all", t("mr.state.all")],
              ] as const)
    ).map(([value, label]) => ({ value, label }));

    const sortOptions = (
        [
            ["updated_desc", t("items.sort.updatedDesc")],
            ["updated_asc", t("items.sort.updatedAsc")],
            ["created_desc", t("items.sort.createdDesc")],
        ] as const
    ).map(([value, label]) => ({ value, label }));

    const labelOptions = [{ value: "", label: t("items.filter.anyLabel") }, ...labels.map((entry) => ({ value: entry.name, label: entry.name, dot: entry.color }))];

    return (
        <div className="flex flex-col gap-2">
        <div className="flex min-w-0 items-center gap-2">
            {/* 搜索框与筛选按钮是两个独立控件：按钮在框外，中间留 8px。 */}
            <input
                value={filters.query}
                onChange={(event) => filters.setQuery(event.target.value)}
                placeholder={t("items.searchHint")}
                aria-label={t("items.search")}
                className="h-7 min-w-0 flex-1 rounded-lg border border-border/50 bg-background/60 px-2 text-[12px] text-foreground outline-none backdrop-blur transition-colors placeholder:text-muted-foreground hover:bg-background/80 focus-visible:ring-2 focus-visible:ring-ring"
            />
            <div ref={box} className="relative shrink-0">
                <button
                    type="button"
                    aria-label={t("items.filters")}
                    aria-expanded={open}
                    title={t("items.filters")}
                    onClick={() => setOpen((value) => !value)}
                    className={`flex size-7 items-center justify-center rounded-lg border border-border/50 bg-background/60 backdrop-blur transition-colors hover:bg-background/80 ${
                        open ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                >
                    <span aria-hidden="true" className="icon-[solar--filter-linear] size-3.5" />
                </button>
                {open ? (
                    <div
                        role="dialog"
                        aria-label={t("items.filters")}
                        className="absolute top-full right-0 z-50 mt-1 flex w-64 flex-col gap-1 rounded-xl border border-border/70 bg-popover p-2 shadow-2xl"
                    >
                        <FilterRow label={t("items.filter.kind")}>
                            <SelectMenu
                                label={t("items.filter.kind")}
                                value={filters.kind}
                                options={[
                                    { value: "mr", label: t("items.kind.mr") },
                                    { value: "issue", label: t("items.kind.issue") },
                                ]}
                                onChange={(next) => {
                                    filters.setKind(next as RepoFilters["kind"]);
                                    if (next === "issue" && filters.state === "merged") filters.setState("opened");
                                }}
                            />
                        </FilterRow>
                        <FilterRow label={t("items.filter.state")}>
                            <SelectMenu label={t("items.filter.state")} value={filters.state} options={stateOptions} onChange={(next) => filters.setState(next as RepoFilters["state"])} />
                        </FilterRow>
                        <FilterRow label={t("items.filter.assignee")}>
                            <SelectMenu
                                label={t("items.filter.assignee")}
                                value={filters.assignee}
                                options={[
                                    { value: "", label: t("items.filter.anyone") },
                                    { value: "me", label: t("items.filter.assignedToMe") },
                                    { value: "none", label: t("items.filter.unassigned") },
                                ]}
                                onChange={(next) => filters.setAssignee(next as RepoFilters["assignee"])}
                            />
                        </FilterRow>
                        <FilterRow label={t("items.filter.label")}>
                            <SelectMenu label={t("items.filter.label")} value={filters.label} options={labelOptions} onChange={filters.setLabel} />
                        </FilterRow>
                        <FilterRow label={t("items.filter.sort")}>
                            <SelectMenu label={t("items.filter.sort")} value={filters.sort} options={sortOptions} onChange={(next) => filters.setSort(next as RepoFilters["sort"])} />
                        </FilterRow>
                    </div>
                ) : null}
            </div>
            {extra}
        </div>
        <div role="tablist" aria-label={t("items.filter.state")} className="flex items-center gap-1.5">
            {stateOptions.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={filters.state === option.value}
                    onClick={() => filters.setState(option.value as RepoFilters["state"])}
                    className={`h-7 rounded-lg border px-2.5 text-[11.5px] backdrop-blur transition-colors ${
                        filters.state === option.value
                            ? "border-border/60 bg-accent text-foreground"
                            : "border-border/40 bg-background/50 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                    }`}
                >
                    {option.label}
                </button>
            ))}
        </div>
        </div>
    );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-center gap-2 py-0.5">
            <span className="w-14 shrink-0 text-[11px] text-muted-foreground">{label}</span>
            <span className="min-w-0 flex-1">{children}</span>
        </div>
    );
}
