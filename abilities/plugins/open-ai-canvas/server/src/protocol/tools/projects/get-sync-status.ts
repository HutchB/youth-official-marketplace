/**
 * get_sync_status：画布的同步状态（`GET /api/canvas-projects/:id/sync-status`）。
 *
 * 回答"我读到的版本就是库里那一版吗"。revision 冲突之前先看这个，比盲目重试便宜。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  if (typeof args.canvas_id !== "string" || !args.canvas_id) {
    return { isError: true, content: [{ type: "text", text: "canvas_id is required." }] };
  }
  return callCanvasApi("GET", `/api/canvas-projects/${encodeURIComponent(args.canvas_id)}/sync-status`);
}
