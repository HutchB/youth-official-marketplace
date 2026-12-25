/**
 * click_canvas 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { errorResult, jsonResult, canvasPageViewerCount, publishCanvasCommandAndWait } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const hasRef = typeof args.ref === "string" && args.ref.trim().length > 0;
  const hasSelector = typeof args.selector === "string" && args.selector.trim().length > 0;
  const hasText = typeof args.text === "string" && args.text.trim().length > 0;
  const hasPoint = Number.isFinite(args.x) && Number.isFinite(args.y);
  if (!hasRef && !hasSelector && !hasText && !hasPoint) {
    return errorResult("Give one of: ref (from canvas_page_snapshot), selector, text, or x+y.");
  }
  const viewers = canvasPageViewerCount();
  if (viewers === 0) {
    return jsonResult({
      issued: false,
      viewers: 0,
      target: hasRef ? args.ref : hasSelector ? args.selector : hasText ? args.text : `${args.x},${args.y}`,
      note: "No canvas page is open, so the click was dropped. Open the canvas tab (or /__canvas/open) and call again.",
    });
  }
  const response = await publishCanvasCommandAndWait(
    {
      type: "click",
      ...(hasRef ? { ref: String(args.ref).trim() } : {}),
      ...(hasSelector ? { selector: String(args.selector).trim() } : {}),
      ...(hasText ? { text: String(args.text).trim() } : {}),
      ...(hasPoint ? { x: Number(args.x), y: Number(args.y) } : {}),
      ...(args.label ? { label: String(args.label) } : {}),
      ...(typeof args.canvas_id === "string" ? { canvasId: args.canvas_id } : {}),
    },
    4000,
  );
  const target = hasRef ? args.ref : hasSelector ? args.selector : hasText ? args.text : `${args.x},${args.y}`;
  if (!response.ok) {
    return jsonResult({
      issued: true,
      viewers,
      target,
      clicked: false,
      reason: response.error === "timeout" ? "page did not acknowledge the click" : response.error,
      note: "The click may not have reached the canvas page; take a snapshot before retrying.",
    });
  }
  const result = response.result || {};
  return jsonResult({
    issued: true,
    viewers,
    target,
    clicked: result.ok !== false,
    point: result.point ?? null,
    clickedLabel: result.target ?? "",
    note: "The click was executed in the canvas page; snapshot again before the next action.",
  });
}
