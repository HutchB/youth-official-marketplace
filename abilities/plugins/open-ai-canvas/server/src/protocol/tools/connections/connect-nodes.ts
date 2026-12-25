/**
 * connect_nodes 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, crypto } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const connectionId = crypto.randomUUID();
  return applyCanvasOperations(args.canvas_id, [
    {
      type: "create_connection",
      id: connectionId,
      connection: {
        id: connectionId,
        fromNodeId: args.from_node_id,
        toNodeId: args.to_node_id,
        ...(args.from_handle && { fromHandleId: args.from_handle }),
        ...(args.to_handle && { toHandleId: args.to_handle }),
      },
    },
  ], args.base_revision);
}
