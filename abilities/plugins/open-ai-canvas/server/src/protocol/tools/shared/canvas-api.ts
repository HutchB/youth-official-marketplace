/**
 * 画布 API 访问层：会话、信封、工具返回体、文档读取。
 *
 * 从 mcp-protocol-server.ts 抽出（工具实现拆到 tools/ 之后，这一层成了两者共用的地基）。
 * 只做"怎么发一个请求、怎么包一个结果"，不含任何具体工具的业务。
 */
import fs from "node:fs";
import http from "node:http";
import { publicOrigin } from "../../../core/public-origin.ts";
import { SESSION_FILE, SESSION_TOKEN, setSessionToken } from "../../../canvas/canvas-session-store.ts";
import { goPort } from "../../../core/backend-process.ts";

// MCP 工具返回体的最小形状：成功只有 content，失败额外带 isError。
export type ToolResult = {
  content: Array<{ type: string; text: string }>;
  isError?: true;
};

/** 技能库工具的传输端口：技能模块只要求「发一个带会话的请求」。 */
// 技能库工具的传输端口：技能模块只要求「发一个带会话的请求」。
export const SKILL_API_PORT = { request: rawCanvasApi };

export function textResult(text: string): ToolResult {
  return { content: [{ type: "text", text }] };
}

export function jsonResult(data: any): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

export function errorResult(message: string): ToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

// 画布在浏览器里的地址。宿主端口每次都变，所以用它拼出来的链接写进对话、写进收藏
// 之后就会准时失效；改用固定 origin（搬不到时自动退回宿主端口）。。
//
// 地址里不带画布 id：带 id 的话每换一个画布就是另一个 URL，浏览器只能再开一个标签，
// 而且后端没就绪时 `/canvas/<id>` 会直接 502。`/__canvas/open` 是 shim 自己的外壳页，
// 地址固定、能接住未就绪状态，具体展示哪个画布由服务端记住。
export function canvasUrl(canvasId) {
  void canvasId;
  return `${publicOrigin()}/__canvas/open`;
}

// 把后端返回的 {"code":0,"data":{...},"msg":"ok"} 展开，并把画布地址一并给出。
export function withCanvasUrl(result, canvasId) {
  if (!result || result.isError) return result;
  const raw = result.content?.[0]?.text;
  if (typeof raw !== "string") return result;
  try {
    const parsed = JSON.parse(raw);
    const payload = parsed.data && typeof parsed.data === "object" ? parsed.data : parsed;
    payload.url = canvasUrl(canvasId);
    return jsonResult(parsed.data ? parsed : payload);
  } catch {
    return result;
  }
}

export async function callCanvasApi(method: string, pathname: string, body?: any): Promise<ToolResult> {
  if (!SESSION_TOKEN) {
    return errorResult("No active session. Please open the canvas in a browser and log in first. The session is captured automatically after login.");
  }
  // goPort 为空 = 后端还没监听（重启/升级窗口）。不拦的话 http.request 会用
  // 默认端口 80，报出来的就是 `connect ECONNREFUSED 127.0.0.1:80`——用户看到的是
  // 一个根本不存在于本机的地址。
  if (!goPort) return errorResult("The canvas backend is not ready yet. Try again in a moment.");
  if (!SESSION_TOKEN) {
    return errorResult("No active session. Please open the canvas in a browser and log in first. The session is captured automatically after login.");
  }
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: goPort,
        path: pathname,
        method,
        headers: {
          "Content-Type": "application/json",
          Cookie: `open_ai_canvas_session=${SESSION_TOKEN}`,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          if (res.statusCode === 401) {
            setSessionToken(null);
            try { fs.unlinkSync(SESSION_FILE); } catch {}
            resolve(errorResult("Session expired. Please open the canvas in a browser and log in again."));
            return;
          }
          if (res.statusCode && res.statusCode >= 400) {
            resolve(errorResult(`API ${res.statusCode}: ${data || "request failed"}`));
            return;
          }
          resolve({ content: [{ type: "text", text: data || `Status: ${res.statusCode}` }] });
        });
      }
    );
    req.on("error", (err) => {
      resolve(errorResult(`API error: ${err.message}`));
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}
/**
 * 和 callCanvasApi 同样带会话，但把状态码原样交回来。
 *
 * 渠道管理要区分「没登录」和「写失败」：前者该引导用户登录，后者该把画布的原话
 * 报给用户。callCanvasApi 把所有错误压成一句话，这里不够用。
 */
export async function rawCanvasApi(
  method: string,
  pathname: string,
  body?: any,
): Promise<{ status: number; body: any }> {
  if (!SESSION_TOKEN) return { status: 401, body: { code: "canvas-login-required" } };
  // 同上：端口未定时早退，别让 Node 用 80 冒充本机服务。
  if (!goPort) {
    return { status: 503, body: { code: "canvas-unreachable", message: "canvas backend is starting" } };
  }
  return new Promise<{ status: number; body: any }>((resolve) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: goPort,
        path: pathname,
        method,
        headers: { "Content-Type": "application/json", Cookie: `open_ai_canvas_session=${SESSION_TOKEN}` },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          if (res.statusCode === 401) {
            setSessionToken(null);
            try { fs.unlinkSync(SESSION_FILE); } catch {}
            resolve({ status: 401, body: { code: "canvas-login-required" } });
            return;
          }
          let parsed;
          try { parsed = data ? JSON.parse(data) : {}; } catch { parsed = { raw: data }; }
          resolve({ status: res.statusCode || 500, body: parsed });
        });
      }
    );
    req.on("error", (err) => resolve({ status: 502, body: { code: "canvas-unreachable", message: err.message } }));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

/**
 * 画布后端自报的节点类型。
 *
 * 画布 GET /api/agent/capabilities 只返回类型名（CloudAgentCapabilitySet.Nodes 是 []string），
 * 没有 per-type schema——所以这里能拿到的是「有哪些类型」，不是「每种类型长什么样」。
 * 拿不到（未登录、后端未就绪、画布版本大旧）返回 null，调用方退回内置表并如实报出。
 */
export async function runtimeNodeTypes() {
  const { status, body } = await rawCanvasApi("GET", "/api/agent/capabilities");
  if (status !== 200) return null;
  const types = body?.nodeTypes;
  if (!Array.isArray(types)) return null;
  return types.filter((name) => typeof name === "string" && name);
}

/**
 * 画布渠道的创建/更新。
 *
 * 渠道是 system scope，密钥入库后不可再读回（publicChannel 对 system scope 只返回
 * "system" 占位），所以更新时把同一个 token 再写一次——它本来就是本地随机串，重写无害。
 */
export async function bridgeAdminChannels(method, channelId, payload) {
  if (method === "GET") {
    const result = await rawCanvasApi("GET", "/api/admin/channels?page=1&limit=100");
    return { status: result.status, body: result.body };
  }
  if (method === "POST") {
    return rawCanvasApi("POST", "/api/admin/channels", payload);
  }
  if (method === "PATCH" && channelId) {
    return rawCanvasApi("PATCH", `/api/admin/channels/${channelId}`, payload);
  }
  return { status: 400, body: { code: "bridge-bad-request", message: "unsupported channel operation" } };
}

/**
 * 画布渠道模型。
 *
 * 为什么不建渠道时一并传 `models`：那条路径落到 `syncInitialChannelModels`，建出来的行是
 * `Enabled: false` / `PriceConfigured: false` / 无能力配置，创作目录直接把它过滤掉。
 * 逐条写 `SaveAdminChannelModel` 才会拿到 `Enabled: true` 的默认值。
 */
export async function bridgeAdminChannelModels(method: string, channelId?: string, modelId?: string, payload?: any) {
  if (!channelId) {
    return { status: 400, body: { code: "bridge-bad-request", message: "channel id is required" } };
  }
  const base = `/api/admin/channels/${channelId}/models`;
  if (method === "GET") return rawCanvasApi("GET", base);
  if (method === "POST") return rawCanvasApi("POST", base, payload);
  if (method === "PATCH" && modelId) return rawCanvasApi("PATCH", `${base}/${modelId}`, payload);
  if (method === "DELETE" && modelId) return rawCanvasApi("DELETE", `${base}/${modelId}`);
  return { status: 400, body: { code: "bridge-bad-request", message: "unsupported channel model operation" } };
}

/**
 * 创作目录读回。
 *
 * 走的是画布 UI 自己那条 `GET /api/model-catalog`：只有这张响应能回答「用户看得见吗」。
 * shim 不在这里判断可不可用——分类留给调用方（`channel-projection.ts`），免得把画布的
 * 过滤规则抄一份到 shim。
 */
export async function readCanvasModelCatalog() {
  return rawCanvasApi("GET", "/api/model-catalog");
}

// 发送画布操作（PATCH /canvas-projects/:id/operations）
export async function applyCanvasOperations(canvasId: string, operations: any[], baseRevision?: any) {
  const body: any = { operations };
  if (baseRevision !== undefined) body.baseRevision = baseRevision;
  body.mutationId = crypto.randomUUID();
  return callCanvasApi("PATCH", `/api/canvas-projects/${canvasId}/operations`, body);
}

// 获取画布完整文档
export async function fetchCanvasDocument(canvasId) {
  const result = await callCanvasApi("GET", `/api/canvas-projects/${canvasId}`);
  if (result.isError) return result;
  try {
    const parsed = JSON.parse(result.content[0].text);
    return parsed;
  } catch {
    return errorResult("Failed to parse canvas project response.");
  }
}

// 从节点类型推断生成 mode
export function inferGenerationMode(nodeType) {
  switch (nodeType) {
    case "image": return "image";
    case "text": return "text";
    case "video": return "video";
    case "audio": return "audio";
    default: return "image";
  }
}

