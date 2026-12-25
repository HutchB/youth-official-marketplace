import { useState } from "react";
import type { ItemKind } from "../../../domain/item-filter";

export type RepoStateFilter = "opened" | "merged" | "closed" | "all";
export type RepoSort = "updated_desc" | "updated_asc" | "created_desc";
export type RepoAssignee = "" | "me" | "none";

export interface RepoFilters {
    kind: ItemKind;
    setKind: (value: ItemKind) => void;
    state: RepoStateFilter;
    setState: (value: RepoStateFilter) => void;
    label: string;
    setLabel: (value: string) => void;
    sort: RepoSort;
    setSort: (value: RepoSort) => void;
    query: string;
    setQuery: (value: string) => void;
    assignee: RepoAssignee;
    setAssignee: (value: RepoAssignee) => void;
}

/**
 * 仓库列表的筛选状态。
 *
 * 提成 hook 是为了让工具栏能放到别处（侧栏与 tab 并排），而列表本身仍然拿到同一份状态——
 * 两个组件各存一份 state 就会出现「改了筛选但列表没变」。
 */
export function useRepoFilters(initial: Partial<Pick<RepoFilters, "kind" | "state">> = {}): RepoFilters {
    const [kind, setKind] = useState<ItemKind>(initial.kind ?? "mr");
    const [state, setState] = useState<RepoStateFilter>(initial.state ?? "opened");
    const [label, setLabel] = useState("");
    const [sort, setSort] = useState<RepoSort>("updated_desc");
    const [query, setQuery] = useState("");
    const [assignee, setAssignee] = useState<RepoAssignee>("");
    return { kind, setKind, state, setState, label, setLabel, sort, setSort, query, setQuery, assignee, setAssignee };
}
