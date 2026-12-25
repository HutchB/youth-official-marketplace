/**
 * canvas_page_snapshot 工具实现：读取当前可见画布页面的可交互元素列表（带 ref）。
 *
 * 参考浏览器智能体的 snapshot + ref 模型：先拿到稳定引用，再用 ref 点击，
 * 不再靠文本猜控件。ref 只在本次快照有效，页面刷新或下一次快照后重建。
 */
import { jsonResult, errorResult, publishCanvasCommandAndWait, canvasPageViewerCount } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, _args: any, _deps: ToolDeps): Promise<ToolResult> {
  if (canvasPageViewerCount() === 0) {
    return errorResult("No canvas page is open. Open the canvas tab or /__canvas/open, then call again.");
  }
  const response = await publishCanvasCommandAndWait({ type: "snapshot" }, 5000);
  if (!response.ok) {
    return errorResult(
      response.error === "timeout"
        ? "Canvas page did not answer the snapshot in time (is it still loading?)"
        : `Snapshot failed: ${response.error}`,
    );
  }
  const result = response.result || {};
  return jsonResult({
    canvasId: result.canvasId ?? null,
    title: result.title ?? "",
    elements: Array.isArray(result.elements) ? result.elements : [],
    note: "Use click_canvas {ref} with a ref from this list. Call canvas_page_snapshot again after the page changes.",
  });
}
