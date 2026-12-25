/**
 * focus_canvas_node 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { errorResult, fetchCanvasDocument, jsonResult, canvasGraphOf, canvasPageViewerCount, publishCanvasCommand } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const nodes = payload.nodes || [];
  const node = args.node_id
    ? nodes.find((item) => item.id === args.node_id)
    : args.title
      ? nodes.find((item) => item.title === args.title)
      : undefined;
  if (!node) {
    return errorResult(`Node not found: ${args.node_id || args.title}. Call get_canvas_snapshot to list node ids.`);
  }

  // 先看有没有页面在听：没有页面时回一句“没人看见”，比假装已经展示过要诚实。
  const viewers = canvasPageViewerCount();
  if (viewers > 0) {
    publishCanvasCommand({
      type: "focus",
      canvasId: args.canvas_id,
      nodeId: node.id,
      label: args.label || node.title || node.type,
    });
  }

  return jsonResult({
    canvas_id: args.canvas_id,
    node_id: node.id,
    title: node.title ?? null,
    position: node.position ?? null,
    viewers,
    note:
      viewers > 0
        ? "The open canvas page moved its cursor onto this node and outlined it."
        : "No canvas page is open, so the command was dropped. Open the canvas (activity tab or browser) and call again to make it visible.",
  });
}
