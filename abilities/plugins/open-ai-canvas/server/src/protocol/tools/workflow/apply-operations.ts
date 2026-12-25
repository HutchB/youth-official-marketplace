/**
 * apply_operations 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, publishCanvasCommand } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const result = await applyCanvasOperations(args.canvas_id, args.operations, args.base_revision);
  if (!result.isError) publishCanvasCommand({ type: "fit", canvasId: args.canvas_id });
  return result;
}
