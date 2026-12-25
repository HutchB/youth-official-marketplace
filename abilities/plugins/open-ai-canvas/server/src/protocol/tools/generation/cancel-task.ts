/**
 * cancel_task：取消一个还在跑的画布任务（`POST /api/tasks/:id/cancel`）。
 *
 * 与 wait_for_task 互补：等不到结果、或者用户改主意时，取消比继续烧额度更划算。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const taskId = typeof args.task_id === "string" ? args.task_id.trim() : "";
  if (!taskId) return { isError: true, content: [{ type: "text", text: "task_id is required." }] };
  return callCanvasApi("POST", `/api/tasks/${encodeURIComponent(taskId)}/cancel`, {});
}
