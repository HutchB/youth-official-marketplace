/**
 * canvas_keyboard 工具实现：向画布页面输入文本或按下一个键。
 * 输入框走原生 setter + input 事件（React 受控组件才会响应），按键同时派发 keydown/keyup。
 */
import { errorResult, jsonResult, canvasPageViewerCount, publishCanvasCommandAndWait } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const mode = args.mode === "type" ? "type" : "press";
  if (mode === "type") {
    if (typeof args.text !== "string") return errorResult("text is required when mode=type.");
  } else if (typeof args.key !== "string" || !args.key.trim()) {
    return errorResult("key is required when mode=press (e.g. Enter, Escape, Delete).");
  }
  if (canvasPageViewerCount() === 0) return errorResult("No canvas page is open.");
  const command: any = { type: "keyboard", mode };
  if (mode === "type") command.text = String(args.text);
  else command.key = String(args.key).trim();
  const targetKey = ["ref", "selector"].find((key) => typeof args[key] === "string" && args[key].trim());
  if (targetKey) command[targetKey] = String(args[targetKey]).trim();

  const response = await publishCanvasCommandAndWait(command, 4000);
  if (!response.ok) return jsonResult({ ok: false, reason: response.error });
  return jsonResult({ ok: response.result?.ok !== false, mode, ...(response.result || {}) });
}
