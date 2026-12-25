/**
 * scroll_canvas 工具实现：滚动画布页面或把某个节点/ref 滚进视口。
 */
import { errorResult, jsonResult, canvasPageViewerCount, publishCanvasCommandAndWait } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const command: any = { type: "scroll" };
  if (typeof args.ref === "string" && args.ref.trim()) command.toRef = args.ref.trim();
  else if (typeof args.node_id === "string" && args.node_id.trim()) command.toNodeId = args.node_id.trim();
  else {
    const dx = Number(args.dx);
    const dy = Number(args.dy);
    if (!Number.isFinite(dx) && !Number.isFinite(dy)) {
      return errorResult("Give one of: ref, node_id, or dx/dy.");
    }
    if (Number.isFinite(dx)) command.dx = dx;
    if (Number.isFinite(dy)) command.dy = dy;
  }
  if (canvasPageViewerCount() === 0) {
    return errorResult("No canvas page is open to scroll.");
  }
  const response = await publishCanvasCommandAndWait(command, 4000);
  if (!response.ok) return jsonResult({ ok: false, reason: response.error });
  return jsonResult({ ok: response.result?.ok !== false, ...(response.result || {}) });
}
