/**
 * list_assets 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const params = new URLSearchParams();
  if (args.type) params.set("type", args.type);
  if (args.limit) params.set("limit", String(args.limit));
  return callCanvasApi("GET", `/api/resources?${params.toString()}`);
}
