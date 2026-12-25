/**
 * get_task 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { callCanvasApi, errorResult, jsonResult } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  // run_generation 超时会回 task_id 并让调用方“用 get_task 查”——以前那个工具根本不存在。
  // 缺参时直接拒：否则拼出 /api/tasks/undefined，画布只会回一个含糊的 404。
  if (!args.task_id) return errorResult("task_id is required");
  const res = await callCanvasApi("GET", `/api/tasks/${encodeURIComponent(args.task_id)}`);
  if (res.isError) return res;
  try {
    const t = JSON.parse(res.content[0].text);
    const data = t?.data ?? t;
    return jsonResult({
      task_id: data?.id ?? args.task_id,
      status: data?.status ?? null,
      progress: data?.progress ?? null,
      result_url: data?.outputUrl ?? data?.resultUrl ?? data?.url ?? data?.previewUrl ?? null,
      resource_id: data?.resourceId ?? data?.outputResourceId ?? null,
      ...(data?.error ? { error: String(data.error).slice(0, 200) } : {}),
    });
  } catch {
    return res;
  }
}
