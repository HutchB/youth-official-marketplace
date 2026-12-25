import type { GlabClient } from "./glab-client";
import { projectId } from "./instance";

/**
 * Write actions, one API call each.
 *
 * Every action returns the exact command it will run, so the dialog can show it before the user
 * confirms: a merge or a pipeline retry changes state other people depend on, and "trust me" is not
 * a preview.
 */

export type WriteAction =
    | { kind: "comment"; body: string }
    | { kind: "approve" }
    | { kind: "unapprove" }
    | { kind: "merge"; squash?: boolean; removeSourceBranch?: boolean }
    | { kind: "close" }
    | { kind: "reopen" }
    | { kind: "retry-pipeline"; pipelineId: number }
    | { kind: "cancel-pipeline"; pipelineId: number }
    | { kind: "retry-job"; jobId: number }
    | { kind: "cancel-job"; jobId: number }
    /** 加标签 / 去标签：合并请求与 Issue 同一个端点形状。 */
    | { kind: "add-labels"; labels: string }
    | { kind: "remove-labels"; labels: string }
    /** 编辑 / 删除自己发的评论。`noteId` 是 notes 接口里的 id。 */
    | { kind: "update-note"; noteId: number; body: string }
    | { kind: "delete-note"; noteId: number };

export interface WriteRequest {
    host: string;
    project: string;
    /** Required for merge-request / issue actions. */
    iid?: number;
    /** 默认按合并请求；`issue` 时换成 `/issues/:iid`。 */
    scope?: "mr" | "issue";
}

export interface PlannedWrite {
    method: "POST" | "PUT" | "DELETE";
    path: string;
    fields: Record<string, string>;
    /** Human-readable summary shown in the confirm dialog. */
    title: string;
}

/**
 * Turns an action into the request it will send.
 *
 * Pure on purpose: the dialog, the tests and the client all read the same plan, so a preview can
 * never drift from what actually runs.
 */
export function planWrite(action: WriteAction, request: WriteRequest): PlannedWrite {
    const project = `projects/${projectId(request.project)}`;
    const isIssue = request.scope === "issue";
    const mr = `${project}/${isIssue ? "issues" : "merge_requests"}/${request.iid ?? 0}`;
    switch (action.kind) {
        case "comment":
            return { method: "POST", path: `${mr}/notes`, fields: { body: action.body }, title: "Comment" };
        case "approve":
            return { method: "POST", path: `${mr}/approve`, fields: {}, title: "Approve" };
        case "unapprove":
            return { method: "POST", path: `${mr}/unapprove`, fields: {}, title: "Revoke approval" };
        case "merge": {
            const fields: Record<string, string> = {};
            if (action.squash) fields.squash = "true";
            if (action.removeSourceBranch) fields.should_remove_source_branch = "true";
            return { method: "PUT", path: `${mr}/merge`, fields, title: "Merge" };
        }
        case "close":
            return { method: "PUT", path: mr, fields: { state_event: "close" }, title: "Close" };
        case "reopen":
            return { method: "PUT", path: mr, fields: { state_event: "reopen" }, title: "Reopen" };
        case "update-note":
            return { method: "PUT", path: `${mr}/notes/${action.noteId}`, fields: { body: action.body }, title: "Edit comment" };
        case "delete-note":
            return { method: "DELETE", path: `${mr}/notes/${action.noteId}`, fields: {}, title: "Delete comment" };
        case "add-labels":
            return { method: "PUT", path: mr, fields: { add_labels: action.labels }, title: "Add labels" };
        case "remove-labels":
            return { method: "PUT", path: mr, fields: { remove_labels: action.labels }, title: "Remove labels" };
        case "retry-pipeline":
            return { method: "POST", path: `${project}/pipelines/${action.pipelineId}/retry`, fields: {}, title: "Retry pipeline" };
        case "cancel-pipeline":
            return { method: "POST", path: `${project}/pipelines/${action.pipelineId}/cancel`, fields: {}, title: "Cancel pipeline" };
        case "retry-job":
            return { method: "POST", path: `${project}/jobs/${action.jobId}/retry`, fields: {}, title: "Retry job" };
        case "cancel-job":
            return { method: "POST", path: `${project}/jobs/${action.jobId}/cancel`, fields: {}, title: "Cancel job" };
    }
}

/** Runs a planned write. Returns the parsed body when GitLab sends JSON, raw text otherwise. */
export async function runWrite(client: GlabClient, plan: PlannedWrite, request: WriteRequest): Promise<unknown> {
    // 预览用的是编码路径（planWrite 是纯函数，不能 await）；真正发送前换成实际的项目 id，
    // 否则老版本实例会把 `projects/group%2Fproj/...` 当成未知项目直接 404。
    const resolved = await client.projectRef(request.host, request.project);
    const path = plan.path.replace(/^projects\/[^/?]+/, `projects/${resolved}`);
    const body = await client.apiRaw(path, { host: request.host, method: plan.method, fields: plan.fields });
    return body;
}
