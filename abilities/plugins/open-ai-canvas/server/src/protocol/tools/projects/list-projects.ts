/**
 * list_canvas_projects 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const params = new URLSearchParams();
  if (args.page) params.set("page", String(args.page));
  if (args.page_size) params.set("pageSize", String(args.page_size));
  return callCanvasApi("GET", `/api/canvas-projects?${params.toString()}`);
}
