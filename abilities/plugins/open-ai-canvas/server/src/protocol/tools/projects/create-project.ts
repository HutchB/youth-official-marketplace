/**
 * create_canvas_project 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, withCanvasUrl, crypto } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const canvasId = args.canvas_id || crypto.randomUUID();
  const title = args.title || "Untitled";
  // create_canvas 操作的 id 必须等于 URL 里的画布 id，后端会做一致性校验
  // （写成固定的 "canvas" 会被拒绝：画布创建操作的 ID 与请求路径不一致）。
  const created = await applyCanvasOperations(canvasId, [
    { type: "create_canvas", id: canvasId, patch: { title } },
  ]);
  return withCanvasUrl(created, canvasId);
}
