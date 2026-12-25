/**
 * wait_for_ui 工具实现：等待页面上的元素出现/消失/可用/禁用（按 ref、选择器或可见文字）。
 * 用于点击后的稳定验证，避免连续盲点。
 */
import { errorResult, jsonResult, canvasPageViewerCount, publishCanvasCommandAndWait } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

const STATES = ["visible", "hidden", "enabled", "disabled"];

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const state = typeof args.state === "string" ? args.state : "visible";
  if (!STATES.includes(state)) {
    return errorResult(`state must be one of: ${STATES.join(", ")}`);
  }
  const target: Record<string, string> = {};
  if (typeof args.ref === "string" && args.ref.trim()) target.ref = args.ref.trim();
  else if (typeof args.selector === "string" && args.selector.trim()) target.selector = args.selector.trim();
  else if (typeof args.text === "string" && args.text.trim()) target.text = args.text.trim();
  else return errorResult("Give one of: ref, selector, or text.");

  if (canvasPageViewerCount() === 0) {
    return errorResult("No canvas page is open to wait on.");
  }
  const timeoutMs = Math.max(200, Math.min(30000, Number(args.timeout_ms) || 3000));
  const response = await publishCanvasCommandAndWait(
    { type: "wait", ...target, state: state as "visible" | "hidden" | "enabled" | "disabled", timeoutMs },
    timeoutMs + 1500,
  );
  if (!response.ok) {
    return jsonResult({ satisfied: false, reason: response.error, timeoutMs });
  }
  const result = response.result || {};
  return jsonResult({
    satisfied: result.satisfied !== false,
    matched: Boolean(result.matched),
    timeout: Boolean(result.timeout),
    timeoutMs,
    target: target.ref || target.selector || target.text,
    state,
  });
}
