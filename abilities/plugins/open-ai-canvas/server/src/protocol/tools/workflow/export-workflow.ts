/**
 * export_workflow 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { fetchCanvasDocument, jsonResult, canvasGraphOf } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const nodes = payload.nodes || [];
  const connections = payload.connections || [];
  const keyOf = (node) => node?.metadata?.__key || node.id;
  const workflow = {
    nodes: nodes.map((node) => ({
      key: keyOf(node),
      type: node.type,
      title: node.title,
      position: node.position,
      ...(node.width !== undefined && { width: node.width }),
      ...(node.height !== undefined && { height: node.height }),
      metadata: Object.fromEntries(Object.entries(node.metadata ?? {}).filter(([name]) => name !== "__key")),
    })),
    edges: connections.map((conn) => ({
      from: keyOf(nodes.find((node) => node.id === conn.fromNodeId) ?? { id: conn.fromNodeId }),
      to: keyOf(nodes.find((node) => node.id === conn.toNodeId) ?? { id: conn.toNodeId }),
    })),
  };
  return jsonResult({ revision: payload.revision, workflow });
}
