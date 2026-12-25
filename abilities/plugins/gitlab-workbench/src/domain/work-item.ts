import type { IssueRow } from "./issues";
import type { MergeRequestRow } from "./merge-requests";
import type { InboxItem } from "./inbox";
import type { GlobalRow } from "./global-items";

/**
 * 统一的行模型。
 *
 * 面板、看板、仓库三处列表用的是同一种渲染（图标 + 标题 + 元信息 + CI/评论/标签），所以先把
 * 三种数据源都收敛成这一个形状——否则每加一个入口就要再写一遍行组件，样式必然走形。
 */
export type ItemKind = "mr" | "issue";
export type ItemState = "open" | "merged" | "closed";

export interface CiState {
    status: string;
}

export interface WorkItem {
    key: string;
    kind: ItemKind;
    number: number;
    title: string;
    state: ItemState;
    /** `group/sub/project` */
    repo: string;
    host: string;
    author?: string;
    updatedAt?: string;
    comments: number;
    ci?: string;
    labels: Array<{ name: string; color?: string }>;
    url?: string;
    sourceBranch?: string;
    targetBranch?: string;
    /** 收件箱用：为什么来找你。 */
    reason?: string;
    /** 收件箱用：同一条目上的待办条数。 */
    reminders?: number;
}

function toState(raw: string | undefined): ItemState {
    if (raw === "merged") return "merged";
    if (raw === "closed") return "closed";
    return "open";
}

function labelsOf(raw: unknown): Array<{ name: string; color?: string }> {
    if (!Array.isArray(raw)) return [];
    return raw
        .map((entry) => (typeof entry === "string" ? { name: entry } : { name: String((entry as { name?: string }).name ?? ""), color: (entry as { color?: string }).color }))
        .filter((label) => label.name !== "");
}

export function itemFromMr(host: string, project: string, row: MergeRequestRow): WorkItem {
    return {
        key: `${host}:${project}:mr:${row.iid}`,
        kind: "mr",
        number: row.iid,
        title: row.title,
        state: toState(row.state),
        repo: project,
        host,
        author: row.author?.username,
        updatedAt: row.updated_at,
        // 列表接口不返回评论数（详情里有），这里留 0，不用假数据充数。
        comments: 0,
        ci: row.head_pipeline?.status,
        labels: labelsOf(row.labels),
        url: row.web_url,
        sourceBranch: row.source_branch,
        targetBranch: row.target_branch,
    };
}

export function itemFromIssue(host: string, project: string, row: IssueRow): WorkItem {
    return {
        key: `${host}:${project}:issue:${row.iid}`,
        kind: "issue",
        number: row.iid,
        title: row.title,
        state: toState(row.state),
        repo: project,
        host,
        author: row.author?.username,
        updatedAt: row.updated_at,
        comments: row.user_notes_count ?? 0,
        labels: labelsOf(row.labels),
        url: row.web_url,
    };
}

export function itemFromGlobal(host: string, row: GlobalRow): WorkItem {
    return {
        key: `${host}:${row.project}:${row.project.includes("/") ? "" : ""}${row.iid}`,
        kind: row.project === "" ? "issue" : "mr",
        number: row.iid,
        title: row.title,
        state: toState(row.state),
        repo: row.project,
        host,
        author: row.author,
        updatedAt: row.updated_at,
        comments: 0,
        ci: row.pipeline?.status,
        labels: (row.labels ?? []).map((name) => ({ name })),
        url: row.web_url,
    };
}

/** 收件箱条目 → 行。GitLab 的待办里 kind 可能是 epic/other，这里只保留 MR 与 Issue。 */
export function itemFromInbox(todo: InboxItem): WorkItem | null {
    if (todo.iid === null) return null;
    if (todo.kind !== "mr" && todo.kind !== "issue") return null;
    return {
        key: todo.key,
        kind: todo.kind,
        number: todo.iid,
        title: todo.title,
        state: "open",
        repo: todo.project,
        host: todo.host,
        author: todo.author?.username,
        updatedAt: todo.since ?? undefined,
        comments: 0,
        labels: [],
        url: todo.url,
        reason: todo.group,
        reminders: todo.reminders,
    };
}
