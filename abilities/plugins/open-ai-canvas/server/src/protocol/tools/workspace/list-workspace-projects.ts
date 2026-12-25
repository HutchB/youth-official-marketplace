/**
 * list_workspace_projects 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const query = new URLSearchParams();
  query.set("page", String(args.page ?? 1));
  query.set("pageSize", String(args.page_size ?? 50));
  // 画布只有 GET /api/projects（列表）与 POST /api/projects（新建），没有单条详情路由，
  // 所以这里只做列表，不造一个画布没有的 get_project。
  return callCanvasApi("GET", `/api/projects?${query.toString()}`);
}
