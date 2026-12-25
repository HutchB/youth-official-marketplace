import { projectKey, webUrl } from "./instance";
import type { GitlabTodo, GitlabUser } from "./gitlab-types";

/**
 * 收件箱：GitLab 原生 To-Do 列表 → 一屏能扫的待办行。
 *
 * GitLab 自己维护待办，`action_name` 已经说清了「为什么来找你」，不需要从标题去猜。
 * 所以这里的分组是**按动作**，组名直接回答「我该做什么」。
 */

export type InboxGroup = "review" | "assigned" | "mentions" | "failed" | "other";

export type TodoKind = "mr" | "issue" | "epic" | "other";

export interface InboxItem {
    /** `${host}:${project}:${kind}:${iid}` —— 同一件事在待办里可能出现多次（评论 + 指派）。 */
    key: string;
    host: string;
    project: string;
    kind: TodoKind;
    iid: number | null;
    title: string;
    action: string;
    group: InboxGroup;
    author: GitlabUser | null;
    /** GitLab 上的地址；`target_url` 缺失时由 host + project 拼。 */
    url: string;
    /** 待办的更新时间（不是目标对象的更新时间）。 */
    since: string | null;
    /** 最近一条待办附带的正文（评论内容）。 */
    body: string | null;
    /** 该项目上的待办条数：同一 MR 上三条提醒合成一条，角标仍要说清「攒了几条」。 */
    reminders: number;
    /** 组成这一行的待办 id，用来一次性标记为已处理。 */
    todoIds: number[];
}

/** `action_name` → 分组。GitLab 的值是固定的，未知值落到 `other` 而不是丢。 */
const ACTION_GROUP: Record<string, InboxGroup> = {
    review_requested: "review",
    approval_required: "review",
    unapproved: "review",
    assigned: "assigned",
    directly_addressed: "mentions",
    mentioned: "mentions",
    build_failed: "failed",
    unmergeable: "failed",
};

/** 组内的顺序：先做能解锁别人的事。 */
const GROUP_ORDER: InboxGroup[] = ["review", "failed", "assigned", "mentions", "other"];

export function groupOfAction(action: string): InboxGroup {
    return ACTION_GROUP[action] ?? "other";
}

function kindOf(targetType: string): TodoKind {
    const type = targetType.toLowerCase();
    if (type === "mergerequest") return "mr";
    if (type === "issue") return "issue";
    if (type === "epic") return "epic";
    return "other";
}

/**
 * 一条待办 → 一行。
 *
 * `host` 必须由调用方给：To-Do 的响应里没有实例信息，而同一个路径在不同实例上是两个项目。
 */
export function toInboxItem(todo: GitlabTodo, host: string): InboxItem | null {
    const project = todo.project?.path_with_namespace;
    const target = todo.target ?? {};
    const kind = kindOf(todo.target_type);
    // 没有项目路径的待办（例如实例级公告）在这里没有可展示的上下文。
    if (!project) return null;
    const iid = typeof target.iid === "number" ? target.iid : null;
    const url = todo.target_url ?? target.web_url ?? webUrl(host, project, iid === null ? "" : `/-/${kind === "mr" ? "merge_requests" : "issues"}/${iid}`);
    return {
        key: `${projectKey(host, project)}:${kind}:${iid ?? todo.id}`,
        host,
        project,
        kind,
        iid,
        title: target.title?.trim() || `#${iid ?? todo.id}`,
        action: todo.action_name,
        group: groupOfAction(todo.action_name),
        author: todo.author ?? null,
        url,
        since: todo.updated_at ?? todo.created_at ?? null,
        body: todo.body?.trim() || null,
        reminders: 1,
        todoIds: [todo.id],
    };
}

/**
 * 整个列表 → 去重、分组的行。
 *
 * 同一个 MR 上的三条待办合成一条（保留最新时间、累加 `reminders`、分组取优先级最高的那条）：
 * 一个 MR 让收件箱出现三行，等于把「需要我做什么」这个问题藏起来。
 */
export function buildInbox(todos: readonly GitlabTodo[], host: string): InboxItem[] {
    const byKey = new Map<string, InboxItem>();
    for (const todo of todos) {
        const item = toInboxItem(todo, host);
        if (!item) continue;
        const existing = byKey.get(item.key);
        if (!existing) {
            byKey.set(item.key, item);
            continue;
        }
        const newer = (existing.since ?? "") <= (item.since ?? "") ? item : existing;
        byKey.set(item.key, {
            ...newer,
            reminders: existing.reminders + 1,
            // 分组按「最该做的那件」算：评审请求胜过一条普通提及。
            group: GROUP_ORDER.indexOf(item.group) < GROUP_ORDER.indexOf(existing.group) ? item.group : existing.group,
            body: item.body ?? existing.body,
            todoIds: [...existing.todoIds, ...item.todoIds],
        });
    }
    return sortInbox([...byKey.values()]);
}

/** 分组优先级 → 时间倒序。 */
export function sortInbox(items: InboxItem[]): InboxItem[] {
    return [...items].sort((left, right) => {
        const group = GROUP_ORDER.indexOf(left.group) - GROUP_ORDER.indexOf(right.group);
        if (group !== 0) return group;
        return (right.since ?? "").localeCompare(left.since ?? "");
    });
}

/** 侧栏角标：待办总数（去重前，也就是用户真正要处理的提醒数）。 */
export function inboxCount(items: readonly InboxItem[]): number {
    return items.reduce((total, item) => total + item.reminders, 0);
}
