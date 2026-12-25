import type { GlabClient } from "./glab-client";

/**
 * 标记待办为已处理。
 *
 * GitLab 的待办是「提醒」，处理完就该消失：`POST /todos/:id/mark_as_done`。
 * 一次请求一条（接口不支持批量），所以同一 MR 上攒下的几条要逐条发。
 */
export async function markTodoDone(client: GlabClient, host: string, todoId: number): Promise<void> {
    await client.apiRaw(`todos/${todoId}/mark_as_done`, { host, method: "POST" });
}

/** 批量标记；单条失败不打断其余（返回成功条数）。 */
export async function markTodosDone(client: GlabClient, host: string, todoIds: readonly number[]): Promise<{ done: number; failed: number }> {
    let done = 0;
    let failed = 0;
    for (const id of todoIds) {
        try {
            await markTodoDone(client, host, id);
            done += 1;
        } catch {
            failed += 1;
        }
    }
    return { done, failed };
}
