/**
 * update_node 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const operation = {
    type: "patch_node",
    id: args.node_id,
    patch: args.patch,
  };
  return applyCanvasOperations(args.canvas_id, [operation], args.base_revision);
}
