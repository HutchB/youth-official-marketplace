/** GitLab's to-do list, and the two status vocabularies that need translating. */

export interface GitlabUser {
    id?: number;
    username: string;
    name?: string;
    avatar_url?: string | null;
}

export interface GitlabProjectRef {
    id?: number;
    name?: string;
    path_with_namespace?: string;
    web_url?: string;
}

/** `GET /todos` 的一条。`target` 在 Issue 与 MR 上字段不同，按 `target_type` 收窄。 */
export interface GitlabTodo {
    id: number;
    action_name: string;
    state: string;
    target_type: string;
    project?: GitlabProjectRef;
    author?: GitlabUser;
    target?: { iid?: number; title?: string; state?: string; web_url?: string } | null;
    target_url?: string;
    body?: string;
    created_at?: string;
    updated_at?: string;
}

const PIPELINE_FAILURE = new Set(["failed", "canceled"]);
const PIPELINE_ACTIVE = new Set(["created", "waiting_for_resource", "preparing", "pending", "running", "scheduled"]);

export type PipelineTone = "ok" | "running" | "failed" | "neutral";

/**
 * 流水线状态 → 界面的四种语气。
 *
 * `manual` / `skipped` 归 `neutral`，不是 `ok`：一个全部手动作业的流水线并没有真的跑过，
 * 画成绿色会让人以为它验证过了。
 */
export function pipelineTone(status: string | null | undefined): PipelineTone {
    if (!status) return "neutral";
    if (PIPELINE_FAILURE.has(status)) return "failed";
    if (PIPELINE_ACTIVE.has(status)) return "running";
    if (status === "success") return "ok";
    return "neutral";
}

/** 这条流水线还会不会变：只有它还会变时轮询才有意义。 */
export function isPipelineActive(status: string | null | undefined): boolean {
    return Boolean(status && PIPELINE_ACTIVE.has(status));
}
