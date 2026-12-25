/**
 * get_account_quota：画布账户的额度/套餐读数（`GET /api/library/info`）。
 *
 * 为什么要它：run_generation / run_nodes 会花用户的额度，而智能体此前无法在动手前
 * 说明"还剩多少"。只读，不扣费。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, _args: any, _deps: ToolDeps): Promise<ToolResult> {
  const result = await callCanvasApi("GET", "/api/library/info");
  if (result.isError) return result;
  return result;
}
