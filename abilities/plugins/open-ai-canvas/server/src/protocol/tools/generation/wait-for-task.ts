/**
 * wait_for_task 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { callCanvasApi, errorResult, jsonResult } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const taskId = typeof args.task_id === "string" ? args.task_id.trim() : "";
  if (!taskId) return errorResult("task_id is required.");
  const budgetMs = Math.min(600, Math.max(5, Number(args.timeout_seconds) || 120)) * 1000;
  const interval = Math.min(10000, Math.max(250, Number(args.poll_interval_ms) || 1500));
  const deadline = Date.now() + budgetMs;
  let last = null;

  for (;;) {
    const res = await callCanvasApi("GET", `/api/tasks/${encodeURIComponent(taskId)}`);
    if (res.isError) return res;
    try {
      last = JSON.parse(res.content[0].text);
    } catch {
      last = null;
    }
    const status = String(last?.status ?? "").toLowerCase();
    if (["succeeded", "completed", "success", "failed", "cancelled", "canceled"].includes(status)) break;
    if (Date.now() >= deadline) {
      return jsonResult({ task_id: taskId, status: last?.status ?? "unknown", timed_out: true, result_url: last?.outputUrl ?? last?.resultUrl ?? last?.url ?? last?.previewUrl ?? null });
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
  return jsonResult({ task_id: taskId, status: last?.status ?? "unknown", timed_out: false, result_url: last?.outputUrl ?? last?.resultUrl ?? last?.url ?? last?.previewUrl ?? null, resource_id: last?.resourceId ?? last?.outputResourceId ?? null });
}
