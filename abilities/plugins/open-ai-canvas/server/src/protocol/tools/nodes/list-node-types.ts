/**
 * list_node_types 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { jsonResult, runtimeNodeTypes, BUILTIN_NODE_TYPES } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, _args: any, _deps: ToolDeps): Promise<ToolResult> {
  // ：类型清单以画布后端为准（GET /api/agent/capabilities 的 nodeTypes）。
  // 旧实现只回内置 18 种，note 却说「运行时通过 get_node_schema 发现」——两头都是错的。
  const runtime = await runtimeNodeTypes();
  const merged = [...new Set([...BUILTIN_NODE_TYPES, ...(runtime ?? [])])];
  return jsonResult({
    // builtin 是插件能给出字段 schema 的那批；runtime 是后端本次自报的完整清单。
    builtin: BUILTIN_NODE_TYPES,
    runtime: runtime ?? [],
    all: merged,
    discovered: runtime !== null,
    note: runtime === null
      ? "The canvas backend did not expose /api/agent/capabilities, so only the builtin list is shown. Node types added by the running canvas are missing here."
      : "`runtime` is the canvas backend's own node-type list; `builtin` is the subset this plugin can describe with a field schema.",
  });
}
