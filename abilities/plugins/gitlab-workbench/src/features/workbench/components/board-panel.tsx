import { useTranslation } from "@vetta-org/plugin-sdk";
import { useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import type { GlabClient } from "../../../domain/glab-client";
import { type GlobalKind, type GlobalState, listGlobal } from "../../../domain/global-items";
import { itemFromGlobal, type WorkItem } from "../../../domain/work-item";
import { EmptyState } from "../../../shared/components/empty-state";
import { InboxSkeleton } from "../../../shared/components/column-skeletons";
import { SelectMenu } from "../../../shared/components/select-menu";
import { ItemRow } from "./item-row";

/**
 * 看板：跨项目的事项流。
 *
 * 对应 GitHub 插件的 board（按仓库分组的一屏 PR/Issue）。数据来自 GitLab 的实例级端点，
 * 所以这里能同时看到所有项目里指派给我的东西。
 */
export function BoardPanel({
    client,
    hosts,
    selectedKey,
    onSelect,
}: {
    client: GlabClient;
    hosts: string[];
    selectedKey: string | null;
    onSelect: (item: WorkItem) => void;
}): ReactElement {
    const { t } = useTranslation();
    const [kind, setKind] = useState<GlobalKind>("mr");
    const [state, setState] = useState<GlobalState>("opened");
    const [query, setQuery] = useState("");
    const [rows, setRows] = useState<WorkItem[]>([]);
    const [total, setTotal] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<unknown>(null);

    const load = useCallback(async () => {
        if (!hosts.length) {
            setRows([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const pages = await Promise.all(hosts.map((host) => listGlobal(client, host, kind, { scope: "assigned_to_me", state, search: query, perPage: 30 }).catch(() => null)));
            const items: WorkItem[] = [];
            let sum = 0;
            let exact = true;
            for (const page of pages) {
                if (!page) continue;
                const host = hosts[0]!;
                items.push(...page.items.map((row) => itemFromGlobal(host, row)));
                if (page.total === null) exact = false;
                else sum += page.total;
            }
            setRows(items);
            setTotal(exact ? sum : null);
        } catch (reason) {
            setError(reason);
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, [client, hosts, kind, state, query]);

    useEffect(() => {
        const timer = setTimeout(() => void load(), query ? 250 : 0);
        return () => clearTimeout(timer);
    }, [load, query]);

    const grouped = useMemo(() => {
        // 服务端只按标题/描述匹配；作者名与项目名要在本地补上，否则「搜得到人、搜不到条目」。
        const needle = query.trim().toLowerCase();
        const visible = needle
            ? rows.filter((row) => row.title.toLowerCase().includes(needle) || (row.author ?? "").toLowerCase().includes(needle) || row.repo.toLowerCase().includes(needle))
            : rows;
        const map = new Map<string, WorkItem[]>();
        for (const row of visible) map.set(row.repo, [...(map.get(row.repo) ?? []), row]);
        return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
    }, [rows, query]);

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5 px-1">
                <div className="flex items-center gap-0.5 rounded-lg bg-muted/50 p-0.5">
                    {(["mr", "issue"] as const).map((value) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={kind === value}
                            onClick={() => {
                                setKind(value);
                                setState(value === "issue" && state === "merged" ? "opened" : state);
                            }}
                            className={`h-6 rounded-md px-2 text-[11px] ${kind === value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                        >
                            {t(value === "mr" ? "items.kind.mr" : "items.kind.issue")}
                        </button>
                    ))}
                </div>
                <div className="w-32">
                    <SelectMenu
                        label={t("items.filter.state")}
                        value={state}
                        options={(kind === "mr" ? (["opened", "merged", "closed"] as const) : (["opened", "closed"] as const)).map((value) => ({
                            value,
                            label: t(`mr.state.${value}`),
                        }))}
                        onChange={(next) => setState(next as GlobalState)}
                    />
                </div>
                <span className="flex-1" />
                {total !== null ? <span className="text-[11px] tabular-nums text-muted-foreground">{total}</span> : null}
                <button type="button" onClick={() => void load()} className="rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground">
                    {t("view.refresh")}
                </button>
            </div>
            <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("items.searchHint")}
                aria-label={t("items.search")}
                className="mx-1 h-7 rounded-md border border-border/40 bg-muted/40 px-2 text-[11px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
            {error ? (
                <p className="m-0 px-2 text-[11px] text-destructive">{error instanceof Error ? error.message : String(error)}</p>
            ) : loading && !rows.length ? (
                <InboxSkeleton rows={6} />
            ) : grouped.length ? (
                grouped.map(([repo, items]) => (
                    <section key={repo} aria-label={repo} className="mb-1">
                        <h3 className="m-0 flex items-center gap-1.5 px-2.5 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                            <span aria-hidden="true" className="icon-[solar--folder-with-files-linear] size-3.5" />
                            <span className="min-w-0 truncate">{repo}</span>
                            <span className="text-[11px] tabular-nums text-muted-foreground/70">{items.length}</span>
                        </h3>
                        <div className="flex flex-col gap-0.5">
                            {items.map((item) => (
                                <ItemRow key={item.key} item={item} selected={selectedKey === item.key} hideRepo onSelect={onSelect} />
                            ))}
                        </div>
                    </section>
                ))
            ) : (
                <EmptyState title={t("global.empty.assigned")}>{t("items.empty.body")}</EmptyState>
            )}
        </div>
    );
}
