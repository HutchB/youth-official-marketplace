/**
 * get_canvas_snapshot 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { fetchCanvasDocument, jsonResult, canvasGraphOf, canvasRevisionOf } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const nodes = (payload.nodes || []).map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title ?? null,
    position: item.position ?? null,
    width: item.width ?? null,
    height: item.height ?? null,
  }));
  const byType = {};
  for (const node of nodes) byType[node.type] = (byType[node.type] || 0) + 1;
  return jsonResult({
    canvas_id: args.canvas_id,
    revision: canvasRevisionOf(doc),
    node_count: nodes.length,
    by_type: byType,
    connection_count: (payload.connections || []).length,
    nodes,
  });
}
