/**
 * list_connections 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { fetchCanvasDocument, jsonResult, canvasGraphOf } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: stateGraph } = canvasGraphOf(doc);
  const connections = stateGraph.connections || [];
  return jsonResult({ connections });
}
