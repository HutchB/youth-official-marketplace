/**
 * add_node 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, canvasGraphOf, fetchCanvasDocument, normalizeNodeMetadata, crypto } from "../shared/deps.ts";
import { defaultNodeSize } from "../../../canvas/canvas-node-contract.ts";
import { nextFreePosition } from "../../../canvas/canvas-auto-layout.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, deps: ToolDeps): Promise<ToolResult> {
  const nodeId = crypto.randomUUID();
  const metadata = normalizeNodeMetadata(args.type, args.metadata);
  const fallbackSize = defaultNodeSize(args.type, metadata);
  const width = Number.isFinite(Number(args.width)) && Number(args.width) > 0 ? Number(args.width) : fallbackSize.width;
  const height = Number.isFinite(Number(args.height)) && Number(args.height) > 0 ? Number(args.height) : fallbackSize.height;
  const explicit = args.position && Number.isFinite(Number(args.position.x)) && Number.isFinite(Number(args.position.y));
  let position = explicit ? { x: Number(args.position.x), y: Number(args.position.y) } : { x: 0, y: 0 };
  if (!explicit) {
    // 没有指定坐标时按现有节点真实宽高找空位，避免所有新节点都堆在 (0,0)。
    const doc = await fetchCanvasDocument(args.canvas_id);
    if (!doc.isError) {
      const { graph } = canvasGraphOf(doc);
      position = nextFreePosition(graph.nodes || [], { width, height });
    }
  }
  // 节点 id 是在这里生成的，事件流只能在这里知道它——参数里没有。
  deps.hooks.target?.({ nodeId, title: args.title || args.type });
  const operation = {
    type: "create_node",
    id: nodeId,
    node: {
      id: nodeId,
      type: args.type,
      title: args.title || args.type,
      position,
      ...(args.width !== undefined && { width: args.width }),
      ...(args.height !== undefined && { height: args.height }),
      metadata,
    },
  };
  return applyCanvasOperations(args.canvas_id, [operation], args.base_revision);
}
