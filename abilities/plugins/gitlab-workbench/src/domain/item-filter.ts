import type { GlabClient } from "./glab-client";
import { headerNumber } from "./glab-client";

export type ItemKind = "mr" | "issue";
export type ItemState = "opened" | "merged" | "closed" | "all";

/** 一套筛选，合并请求与 Issue 共用：侧栏里人想的是「有没有需要我动的」。 */
export interface ItemFilter {
    kind: ItemKind;
    state: ItemState;
    search: string;
    /** 逗号分隔的标签名（GitLab 语义：逗号 = 全部满足）。 */
    labels: string;
    /** 负责人用户名；空表示不限。 */
    assignee: string;
    /** 作者用户名；空表示不限。 */
    author: string;
    mine: boolean;
    orderBy: "updated_at" | "created_at";
    sort: "desc" | "asc";
}

export const DEFAULT_ITEM_FILTER: ItemFilter = {
    kind: "mr",
    state: "opened",
    search: "",
    labels: "",
    assignee: "",
    author: "",
    mine: false,
    orderBy: "updated_at",
    sort: "desc",
};

/** 除类型与状态之外还额外生效的筛选数量——用于在按钮上显示「已筛」。 */
export function extraFilterCount(filter: ItemFilter): number {
    return (
        Number(Boolean(filter.labels)) +
        Number(Boolean(filter.assignee)) +
        Number(Boolean(filter.author)) +
        Number(filter.mine) +
        Number(filter.orderBy !== "updated_at" || filter.sort !== "desc")
    );
}

/**
 * 把搜索框里的 `author:` / `assignee:` / `label:` 词法拆出来。
 *
 * GitHub 插件的搜索框就是这种写法（截图里的 `搜索，或 author:alice`）；解析放在这里而不是
 * 组件里，是因为它同时决定「发给 API 的字段」和「已生效筛选数」。
 */
export function parseSearch(input: string): { text: string; author: string; assignee: string; label: string } {
    const parts = input.split(/\s+/).filter(Boolean);
    const kept: string[] = [];
    let author = "";
    let assignee = "";
    let label = "";
    for (const part of parts) {
        const match = /^(author|assignee|label):(.+)$/i.exec(part);
        if (!match) {
            kept.push(part);
            continue;
        }
        const [, key, value] = match;
        if (key.toLowerCase() === "author") author = value;
        else if (key.toLowerCase() === "assignee") assignee = value;
        else label = value;
    }
    return { text: kept.join(" "), author, assignee, label };
}

export interface StateCounts {
    opened: number | null;
    /** 只有合并请求有；Issue 恒为 null。 */
    merged: number | null;
    closed: number | null;
    all: number | null;
}

/** 每种类型该显示哪几个状态分段（GitLab 的 closed 不含 merged，所以要分开列）。 */
export function statesFor(kind: ItemKind): ItemState[] {
    return kind === "mr" ? ["opened", "merged", "closed", "all"] : ["opened", "closed", "all"];
}

/**
 * 每种状态的条数。
 *
 * 一次 `per_page=1` 请求读 `X-Total`，比把整个列表拉下来数快得多；实例不发 `X-Total` 时给
 * `null`（界面显示「—」），不要谎报 0。
 */
export async function fetchStateCounts(client: GlabClient, host: string, path: string, filter: ItemFilter): Promise<StateCounts> {
    const base = filter.kind === "mr" ? "merge_requests" : "issues";
    const project = await client.projectRef(host, path);
    const count = async (state: ItemState): Promise<number | null> => {
        try {
            const { headers } = await client.apiWithHeaders<unknown[]>(`projects/${project}/${base}`, {
                host,
                fields: {
                    state,
                    scope: filter.mine ? "assigned_to_me" : "all",
                    search: filter.search.trim() || undefined,
                    labels: filter.labels || undefined,
                    assignee_username: filter.assignee || undefined,
                    author_username: filter.mine ? undefined : filter.author || undefined,
                    per_page: 1,
                },
            });
            return headerNumber(headers, "x-total");
        } catch {
            return null;
        }
    };
    if (filter.kind === "issue") {
        const [opened, closed, all] = await Promise.all([count("opened"), count("closed"), count("all")]);
        return { opened, merged: null, closed, all };
    }
    const [opened, merged, closed, all] = await Promise.all([count("opened"), count("merged"), count("closed"), count("all")]);
    return { opened, merged, closed, all };
}
