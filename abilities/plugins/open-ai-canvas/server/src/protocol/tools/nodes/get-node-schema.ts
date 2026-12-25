/**
 * get_node_schema 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { jsonResult, runtimeNodeTypes, NODE_SCHEMAS } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const schema = NODE_SCHEMAS[args.node_type];
  if (schema) return jsonResult({ node_type: args.node_type, source: "builtin", available: true, ...schema });
  // 后端只暴露类型名，没有 per-type schema 接口（ 的 fallback 情形），
  // 所以对运行时节点只能回答「它存在，但 schema 拿不到」，不能编一个出来。
  const runtime = await runtimeNodeTypes();
  const registered = Array.isArray(runtime) && runtime.includes(args.node_type);
  return jsonResult({
    node_type: args.node_type,
    available: false,
    registered,
    source: registered ? "runtime" : "none",
    note: registered
      ? "This node type is registered by the canvas runtime, but the backend exposes no per-type field schema. Read an existing node of this type (get_canvas_project) to see its shape."
      : "Unknown node type: neither in the builtin schema set nor reported by the canvas backend.",
  });
}
