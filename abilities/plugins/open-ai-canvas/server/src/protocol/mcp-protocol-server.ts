/**
 * MCP 协议层（手写 JSON-RPC 2.0）
 *
 * 工具实现已按域拆到 server/src/tools/（registry.ts 做唯一装配）；这里只负责：
 * 协议握手、鉴权外壳、把 tools/call 交给注册表、以及活动流/浏览目标这两条侧信道。
 * 画布 API 访问在 tools/shared/canvas-api.ts。
 */
import { backendReady, goPort } from "../core/backend-process.ts";
import { MCP_TOOLS } from "./mcp-tool-catalog.ts";
import { activityTargetOf, publishAgentActivity } from "../agent/agent-activity-hub.ts";
import { setOpenTarget } from "../canvas/canvas-open-target.ts";
import { TOOL_HANDLERS } from "./tools/registry.ts";
import type { ToolDeps } from "./tools/shared/deps.ts";
import { errorResult, type ToolResult } from "./tools/shared/canvas-api.ts";

export type { ToolResult };
export {
  applyCanvasOperations,
  bridgeAdminChannelModels,
  bridgeAdminChannels,
  callCanvasApi,
  canvasUrl,
  errorResult,
  fetchCanvasDocument,
  inferGenerationMode,
  jsonResult,
  rawCanvasApi,
  readCanvasModelCatalog,
  runtimeNodeTypes,
  textResult,
  withCanvasUrl,
} from "./tools/shared/canvas-api.ts";

/**
 * 精简 tools/list 的返回：去掉 inputSchema 里每个属性的 description（schema 结构、
 * 类型、枚举、required 全部保留），描述压到第一句 ≤72 字符。
 *
 * 为什么：完整目录约 18k 字符，即使宿主按需延迟加载，激活时仍要传全量 schema；
 * 属性描述在人读文档里有用，对模型来自属性名已足够（如 canvas_id/node_id）。
 * 保留顶层描述是因为宿主的延迟索引（tool_search 索引行）从它取第一句。
 */
function compactSchemaNode(node: any): any {
  if (Array.isArray(node)) return node.map(compactSchemaNode);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "description") continue;
    out[key] = compactSchemaNode(value);
  }
  return out;
}

export function compactToolForList(tool: any) {
  const description = String(tool?.description ?? "");
  const first = description.split(/(?<=[.!?。！？])\s/)[0] ?? description;
  const short = first.length > 72 ? `${first.slice(0, 71)}…` : first;
  return {
    name: tool.name,
    description: short,
    ...(tool.inputSchema ? { inputSchema: compactSchemaNode(tool.inputSchema) } : {}),
  };
}

/** 工具分发：查注册表；未注册的工具保持原来的失败形状。 */
export async function handleMcpToolCall(
  name: string,
  args: any,
  hooks: { target?: (next: { nodeId?: string; title?: string }) => void } = {},
): Promise<ToolResult> {
  const handler = TOOL_HANDLERS[name];
  if (!handler) return errorResult(`Unknown tool: ${name}`);
  const deps: ToolDeps = { hooks, dispatch: (next, nextArgs) => handleMcpToolCall(next, nextArgs) };
  // 画布路由上的每条指令都要让浏览器里那张画布跟上（对外壳页生效）。
  return handler(name, args ?? {}, deps);
}

export function handleMcpRequest(req, res) {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", async () => {
    let rpc;
    try {
      rpc = JSON.parse(body);
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error" }, id: null }));
      return;
    }

		const { method, id, params } = rpc;

		// 通知（notifications/initialized、notifications/cancelled…）没有 id，也不需要响应体。
		// 旧实现只认三个方法，其余一律 -32601；宿主的 MCP 客户端把初始化后的
		// notifications/initialized 也当必需步骤，于是整场握手被判失败（"Failed to
		// initialize server"），工具列表自然全空。
		if (typeof method === "string" && method.startsWith("notifications/")) {
			res.writeHead(202, { "Content-Type": "application/json" });
			res.end("");
			return;
		}

		if (method === "ping") {
			res.writeHead(200, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ jsonrpc: "2.0", id, result: {} }));
			return;
		}

		// 客户端会按 capabilities 探测这几个列表；返回空而不是 -32601，否则它会把
		// 整台 server 标成不兼容。
		if (method === "resources/list" || method === "prompts/list") {
			const key = method === "resources/list" ? "resources" : "prompts";
			res.writeHead(200, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ jsonrpc: "2.0", id, result: { [key]: [] } }));
			return;
		}

    if (method === "initialize") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2024-11-05",
            serverInfo: { name: "open-ai-canvas", version: "0.1.0" },
            capabilities: { tools: {} },
          },
        })
      );
      return;
    }

    if (method === "tools/list") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id, result: { tools: MCP_TOOLS.map(compactToolForList) } }));
      return;
    }

    if (method === "tools/call") {
      const { name, arguments: toolArgs } = params || {};
      const args = toolArgs || {};
      // 活动流包在工具层外面：单个 case 里不必各自记一次，也就不存在漏记的工具。
      const target = activityTargetOf(args);
      const hooks = { target: (next) => Object.assign(target, next) };
      // 用户浏览器里那张画布跟着智能体走：它改哪个画布，外壳页就切到哪个。
      if (typeof args.canvas_id === "string") setOpenTarget(args.canvas_id);
      publishAgentActivity({ tool: name, phase: "start", ...target });

      let result;
      try {
        result = await handleMcpToolCall(name, args, hooks);
      } catch (error) {
        publishAgentActivity({
          tool: name,
          phase: "settle",
          ...target,
          ok: false,
          error: String(error?.message ?? error).slice(0, 200),
        });
        throw error;
      }

      publishAgentActivity({
        tool: name,
        phase: "settle",
        ...target,
        ok: !result?.isError,
        error: result?.isError ? String(result?.content?.[0]?.text ?? "").slice(0, 200) : undefined,
      });

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } }));
  });
}

// --- 反向代理壳 ---
// 先监听、再准备：宿主的 /api/health/ready 一连接就能拿到 200，首次启动那 200 MB
// 下载与解包因此不再卡在宿主的健康超时里被反复中止。准备完成前，界面拿到的是
// 插件自己画的进度页，MCP 请求则等后端就绪（最多 90 秒）再交给真实处理器。
export const MCP_WAIT_MS = 90_000;

export function waitForBackend(timeoutMs) {
  if (goPort) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    backendReady.then(() => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

// 本机运维状态都用同一份响应头：不缓存，且允许宿主渲染进程（另一个 origin）读。
// 里面只有准备进度与失败原因，不含会话 token。
