/**
 * share_canvas：生成/撤销画布分享链接（`POST /api/canvas-projects/:id/share`）。
 *
 * 分享是明确的对外动作，所以默认只读状态（`revoke` 省略 = 创建）。调用方必须自己
 * 决定要不要把链接给出去——工具不代替人做这个决定。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  if (typeof args.canvas_id !== "string" || !args.canvas_id) {
    return { isError: true, content: [{ type: "text", text: "canvas_id is required." }] };
  }
  const body: Record<string, unknown> = {};
  if (args.revoke === true) body.enabled = false;
  if (typeof args.expires_in_days === "number" && args.expires_in_days > 0) {
    body.expiresInDays = args.expires_in_days;
  }
  return callCanvasApi("POST", `/api/canvas-projects/${encodeURIComponent(args.canvas_id)}/share`, body);
}
