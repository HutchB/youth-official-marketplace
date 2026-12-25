/**
 * list_workspace_units：作品下的单元（`GET /api/projects/:id/units`）。
 *
 * 「作品 → 单元 → 镜头」是画布短剧/电商的主线；MCP 侧此前只能看到作品这一层，
 * 于是智能体没法把工作落到具体单元上。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  if (typeof args.project_id !== "string" || !args.project_id) {
    return { isError: true, content: [{ type: "text", text: "project_id is required (from list_workspace_projects)." }] };
  }
  return callCanvasApi("GET", `/api/projects/${encodeURIComponent(args.project_id)}/units`);
}
