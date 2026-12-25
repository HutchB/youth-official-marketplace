/**
 * duplicate_node 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, errorResult, fetchCanvasDocument, jsonResult, canvasGraphOf, crypto } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";
import { defaultNodeSize } from "../../../canvas/canvas-node-contract.ts";
import { findFreePosition, occupiedRects } from "../../../canvas/canvas-auto-layout.ts";

export async function handle(_name: string, args: any, deps: ToolDeps): Promise<ToolResult> {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const source = (payload.nodes || []).find((item) => item.id === args.node_id);
  if (!source) return errorResult(`Node not found: ${args.node_id}. Call get_canvas_snapshot to list node ids.`);

  const offset =
    args.offset && Number.isFinite(args.offset.x) && Number.isFinite(args.offset.y)
      ? args.offset
      : { x: 80, y: 80 };
  const base = source.position || { x: 0, y: 0 };
  const fallbackSize = defaultNodeSize(source.type, source.metadata);
  const size = {
    width: Number.isFinite(Number(source.width)) && Number(source.width) > 0 ? Number(source.width) : fallbackSize.width,
    height: Number.isFinite(Number(source.height)) && Number(source.height) > 0 ? Number(source.height) : fallbackSize.height,
  };
  // 先落在源节点右下；若与既有节点冲突，按真实尺寸挪到最近空位。
  const preferred = { x: base.x + Math.max(Number(offset.x) || 0, size.width + 24), y: base.y + Math.max(Number(offset.y) || 0, 24) };
  const position = findFreePosition(preferred, size, occupiedRects(payload.nodes || []));
  const nodeId = crypto.randomUUID();
  deps.hooks.target?.({ nodeId, title: source.title || source.type });

  const result = await applyCanvasOperations(
    args.canvas_id,
    [
      {
        type: "create_node",
        id: nodeId,
        node: {
          id: nodeId,
          type: source.type,
          title: source.title ?? source.type,
          position,
          ...(source.width !== undefined && { width: source.width }),
          ...(source.height !== undefined && { height: source.height }),
          metadata: source.metadata || {},
        },
      },
    ],
    args.base_revision,
  );
  if (result.isError) return result;
  return jsonResult({
    canvas_id: args.canvas_id,
    source_node_id: args.node_id,
    node_id: nodeId,
    position,
    note: "Edges are not copied; call connect_nodes for the ones you need.",
  });
}
