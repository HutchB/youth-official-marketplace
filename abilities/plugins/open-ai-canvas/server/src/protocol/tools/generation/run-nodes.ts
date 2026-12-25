/**
 * run_nodes 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { errorResult, jsonResult } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, deps: ToolDeps): Promise<ToolResult> {
  const nodeIds = Array.isArray(args.node_ids)
    ? args.node_ids.filter((id) => typeof id === "string" && id.length > 0)
    : [];
  if (nodeIds.length === 0) return errorResult("node_ids must contain at least one node id.");
  const timeout = Math.min(600, Math.max(10, Number(args.timeout_seconds) || 120));

  // 默认继续：一个节点没模型 / 超时，不该让后面已经建好的节点停在原地。
  // 需要"失败即停"时显式传 stop_on_error（例如按镜头严格交付）。
  const stopOnError = args.stop_on_error === true;
  const results = [];
  let stoppedAt = null;
  for (let index = 0; index < nodeIds.length; index += 1) {
    const nodeId = nodeIds[index];
    // 逐个跑：并行跑会在画布额度与队列上互相挤压，而这里的价值是“有顺序、可停”。
    const one = await deps.dispatch("run_generation", {
      canvas_id: args.canvas_id,
      node_id: nodeId,
      ...(args.prompt ? { prompt: args.prompt } : {}),
      timeout_seconds: timeout,
    });
    let parsed = null;
    try {
      parsed = JSON.parse(one.content?.[0]?.text ?? "");
    } catch {
      parsed = null;
    }
    const status = String(parsed?.status ?? "").toLowerCase();
    const failed = Boolean(one.isError) || ["failed", "error", "cancelled", "canceled", "timeout"].includes(status);
    results.push({
      node_id: nodeId,
      ok: !failed,
      status: parsed?.status ?? null,
      task_id: parsed?.task_id ?? null,
      result_url: parsed?.result_url ?? null,
      error: failed ? String(one.content?.[0]?.text ?? parsed?.error ?? "").slice(0, 200) : null,
    });
    if (failed && stopOnError) {
      stoppedAt = index;
      break;
    }
  }
  const failedCount = results.filter((item) => !item.ok).length;
  return jsonResult({
    canvas_id: args.canvas_id,
    ran: results.length,
    attempted: nodeIds.length,
    failed: failedCount,
    stopped_at: stoppedAt,
    results,
    note:
      failedCount > 0
        ? `${failedCount} node(s) did not finish; the rest still ran. Fix or configure them and re-run just those.`
        : "All nodes finished.",
  });
}
