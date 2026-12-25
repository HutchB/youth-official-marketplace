import type { GitlabTodo } from "./gitlab-types";

/**
 * 收件箱的取数层。
 *
 * GitLab 的 To-Do 是跨项目的原生列表：一个 `GET /todos?state=pending` 就是「等我处理的事」，
 * 不需要自己拼多个搜索。代价是它按**实例**划分：`glab` 的凭据是每个 host 各一份，
 * 所以几个实例要各拉一次再合并——合并时 `host` 必须跟着每一条走，否则同一路径会串台。
 */

export interface TodoSource {
    host: string;
    todos: GitlabTodo[];
}

/** 单个实例的待办。`per_page` 上限 100；分页由 `apiAll` 负责，最多 20 页。 */
export async function fetchTodos(client: { apiAll<T>(path: string, options?: unknown): Promise<T[]> }, host: string): Promise<GitlabTodo[]> {
    const todos = await client.apiAll<GitlabTodo>("todos", { host, fields: { state: "pending" } });
    // GitLab 侧理论上已经按实例隔离；这里再按「有没有项目」筛一遍，挡掉实例级公告这类没有
    // 上下文可展示的条目。
    return todos.filter((todo) => typeof todo.project?.path_with_namespace === "string");
}

/** 多个实例的待办并行拉取；某个实例失败不影响其余（返回它的错误，不吞掉）。 */
export async function fetchInboxSources(
    client: { apiAll<T>(path: string, options?: unknown): Promise<T[]> },
    hosts: readonly string[],
): Promise<{ sources: TodoSource[]; failures: Array<{ host: string; error: unknown }> }> {
    const settled = await Promise.all(
        hosts.map(async (host) => {
            try {
                return { ok: true as const, host, todos: await fetchTodos(client, host) };
            } catch (error) {
                return { ok: false as const, host, error };
            }
        }),
    );
    const sources: TodoSource[] = [];
    const failures: Array<{ host: string; error: unknown }> = [];
    for (const entry of settled) {
        if (entry.ok) sources.push({ host: entry.host, todos: entry.todos });
        else failures.push({ host: entry.host, error: entry.error });
    }
    return { sources, failures };
}

/** 项目统计里的计数：`/projects/:id` 自带星标、派生与打开的问题数。 */
export async function fetchProject(
    client: { api<T>(path: string, options?: unknown): Promise<T>; projectRef(host: string, path: string): Promise<string> },
    host: string,
    path: string,
): Promise<unknown> {
    return client.api(`projects/${await client.projectRef(host, path)}`, { host });
}
