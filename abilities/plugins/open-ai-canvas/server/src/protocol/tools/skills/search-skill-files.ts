/**
 * search_skill_files 工具实现。
 *
 * 技能库是**只读投影**：这里只把请求交给画布技能接口，不改包、不缓存。
 */
import { SKILL_API_PORT, callSkillTool } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  return callSkillTool(name, args, SKILL_API_PORT);
}
