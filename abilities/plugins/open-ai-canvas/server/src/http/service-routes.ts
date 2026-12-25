/**
 * 本机运维路由：状态快照、准备页、载荷残留清理、检查更新
 *
 * 由 server/src/boot.ts 按职责切出。
 */
import fs from "node:fs";
import path from "node:path";
import { MANIFEST, DATA_DIR } from "../core/service-config.ts";
import { STATE, clearFailure, note, progressSnapshot } from "../payload/preparation-state.ts";
import { progressPage } from "../payload/preparation-progress-page.ts";
import { statSize } from "../core/http-transport.ts";
import { prepareRuntime } from "../payload/preparation-orchestrator.ts";
import { checkPayloadUpdate, upgradePayload } from "../payload/payload-update.ts";
import { SESSION_KEY, SESSION_TOKEN } from "../canvas/canvas-session-store.ts";
import { goPort } from "../core/backend-process.ts";
import { seedLocalFeatureDefaults } from "../bridge/feature-defaults.ts";
import { applyLocalDefaults } from "../bridge/local-defaults.ts";
import { LAST_WORKFLOW } from "../canvas/workflow-compiler.ts";
import { MCP_WAIT_MS, handleMcpRequest, rawCanvasApi, waitForBackend } from "../protocol/mcp-protocol-server.ts";
import { publicOrigin } from "../core/public-origin.ts";
import { MCP_TOOLS, MCP_TOOL_GROUPS } from "../protocol/mcp-tool-catalog.ts";
import { AGENT_DIR, PROVISION_DIR } from "../payload/payload-source-resolution.ts";
import { BRIDGE, bridgeExecutorOnline } from "../bridge/host-model-bridge.ts";
import { OVERLAY_PATH, OVERLAY_SCRIPT } from "../agent/agent-overlay-script.ts";
import { OPEN_SHELL_PATH, openShellPage } from "./open-shell-page.ts";
import { canvasPathFor, clearOpenTarget, openTarget } from "../canvas/canvas-open-target.ts";
import {
  activitySummary,
  agentActivityBacklog,
  canvasPageViewerCount,
  publishCanvasCommand,
  subscribeAgentActivity,
  agentIsActive,
  subscribeCanvasCommands,
  resolveCanvasCommandResult,
} from "../agent/agent-activity-hub.ts";

export function sendJson(res, body, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

/**
 * 读一个小 JSON body。
 *
 * 只在界面侧的新路由上用：指令很短，8KB 上限之外的一律拒掉，
 * 免得一个畸形请求把 shim 的堆吃满。
 */
function readJsonBody(req, limit = 8 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("body-too-large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

/** 只接受 focus：界面能下的指令就这一条，别的类型没有调用方，也就不开这个口子。 */
function focusCommandOf(body) {
  if (!body || typeof body !== "object" || body.type !== "focus") return null;
  const text = (value) => (typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined);
  const nodeId = text(body.nodeId);
  const canvasId = text(body.canvasId);
  const label = text(body.label);
  if (!nodeId && !canvasId) return null;
  return {
    type: "focus" as const,
    ...(canvasId ? { canvasId } : {}),
    ...(nodeId ? { nodeId } : {}),
    ...(label ? { label } : {}),
  };
}

/** 目录占用（递归）；算不出来就返回 0，清理不该因为统计失败而中止。 */
function directorySize(dir) {
  let total = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const target = path.join(dir, entry.name);
      total += entry.isDirectory() ? directorySize(target) : statSize(target);
    }
  } catch {
    // 权限/占用：当作 0
  }
  return total;
}

/**
 * 清掉运行残留。
 *
 * 三类东西会越积越多，而且界面上完全看不出来：
 *   1. 下载中间产物（`.partial.zip` / `.partN`）——一次失败下载就是几十上百 MB；
 *   2. 旧版本的已解包运行时目录（`1.7.3.7`、`agent-1.7.3.7`）——升级后没人回扫；
 *   3. 已解包完成的源 zip——解包目录在，它就只剩占位作用。
 *
 * 一律不碰当前正在用的那个版本（`MANIFEST.payloadVersion`）与它的 agent 目录。
 */
export function handlePayloadReset(res) {
  const removed = [];
  let freedBytes = 0;
  const current = String(MANIFEST.payloadVersion || "");
  const versionOf = (name) => name.replace(/^agent-/, "");
  // 版本号可能是四段（画布载荷用过 1.7.3.7），所以不能只写 `\d+.\d+.\d+`：
  // 写死三段就会把真正占空间的旧版本目录当成「不是版本目录」跳过。
  const looksLikeVersionDir = (name) => /^agent-\d+(\.\d+)+$/.test(name) || /^\d+(\.\d+)+$/.test(name);

  const roots = [PROVISION_DIR, AGENT_DIR].filter((dir) => typeof dir === "string" && dir.length > 0);
  for (const dir of roots) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const target = path.join(dir, entry.name);
      // 下载中间产物
      if (entry.isFile() && /\.(partial\.zip|zip\.tmp)(\.part\d+)?$/.test(entry.name)) {
        try {
          freedBytes += statSize(target);
          fs.rmSync(target, { force: true });
          removed.push(entry.name);
        } catch {
          // 删不掉的忽略：下一次下载仍会尝试覆盖
        }
        continue;
      }
      // 旧版本的已解包目录
      if (entry.isDirectory() && looksLikeVersionDir(entry.name) && versionOf(entry.name) !== current) {
        const before = directorySize(target);
        try {
          fs.rmSync(target, { recursive: true, force: true });
          freedBytes += before;
          removed.push(entry.name);
        } catch {
          // 占用中（正在跑）就跳过，下一次清理再试
        }
      }
    }
  }

  // 已解包完成的源 zip：对应目录存在就不再需要它。
  const payloadDir = path.join(DATA_DIR, "payload");
  try {
    for (const entry of fs.readdirSync(payloadDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.zip$/.test(entry.name)) continue;
      const target = path.join(payloadDir, entry.name);
      const match = entry.name.match(/payload-(\d+(?:\.\d+)+)-/);
      const version = match ? match[1] : "";
      const unpacked = version && roots.some((dir) => {
        try {
          return fs.existsSync(path.join(dir, version));
        } catch {
          return false;
        }
      });
      if (!unpacked) continue;
      try {
        freedBytes += statSize(target);
        fs.rmSync(target, { force: true });
        removed.push(entry.name);
      } catch {
        // 同上
      }
    }
  } catch {
    // 没有 payload 目录就是没残留
  }

  if (removed.length > 0) {
    STATE.receivedBytes = 0;
    STATE.totalBytes = 0;
    STATE.chunks = [];
    note(`已清理运行残留 ${removed.length} 项（${(freedBytes / 1048576).toFixed(1)} MB）`);
  }
  sendJson(res, {
    ok: true,
    removed,
    freedBytes,
    message: removed.length > 0 ? `已清理 ${(freedBytes / 1048576).toFixed(1)} MB 下载残留` : "没有需要清理的分片",
  });
}

// /__canvas/state 是插件侧真正的就绪判据：ready 只在后端子进程已报告监听地址时为真。
// 宿主看到的 /api/health/ready 恒 200，不能用来判断画布能不能用。
// origin 由调用方传入：它属于 origin.ts 的绑定结果，routes 只负责展示，不引反向依赖。
export function stateSnapshot(runtime: { origin?: string | null; originPinned?: boolean } = {}) {
  // 首次拿到会话后补一次本机默认值（功能开关、注册可用性、渠道地址）。单次生效、失败不抛：
  // 状态快照是高频轮询路径，不能把写请求的成败变成状态本身的成败。
  void applyLocalDefaults(runtime.origin);
  return {
    ...progressSnapshot(),
    ready: Boolean(goPort) && STATE.phase === "ready",
    backend: Boolean(goPort),
    // 插件视图用它显示「桥在线 / 离线」，没这个字段就只能猜。
    bridge: { executorOnline: bridgeExecutorOnline(), models: BRIDGE.models.length },
    workflow: LAST_WORKFLOW,
    // 地址栏该用的 origin。插件据此打开画布，两个端口不一致时才不用依赖 302。
    origin: runtime.origin ?? null,
    originPinned: Boolean(runtime.originPinned),
    //  兼容节：画布画布版本。载荷里没有 VERSION 文件，发布清单里倒是一直带着
    // upstream.tag/commit，所以说真话的成本为零（MANIFEST 在 resolveRuntimeDir 里总会取一次）。
    canvasVersion: MANIFEST.upstream?.tag || null,
    canvasCommit: MANIFEST.upstream?.commit || null,
    payloadVersion: MANIFEST.payloadVersion || null,
    // ：登录态。required 给视图提示「要重新登录」，storage 让「是否真的加密」可验证。
    session: { present: Boolean(SESSION_TOKEN), storage: SESSION_KEY ? "aes-256-gcm" : "plaintext" },
  };
}

export function servePreparation(req, res) {
  // 「一个标签看所有画布」的外壳页：地址永远不变，画布本体在同源 iframe 里。
  // 不开成两个标签的关键就在这里（见 open-shell-page.ts）。
  if (req.method === "GET" && req.url === OPEN_SHELL_PATH) {
    const body = Buffer.from(openShellPage(), "utf8");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(body);
    return;
  }

  // 活动窗口读数（不是工作汇报的数据源）。
  //
  // 汇报由插件侧的按回合账本渲染；这条接口保留给诊断与端到端校验：
  // 它按时间窗返回工具活动，服务端不知道会话边界，所以任何人都不要拿它当「这一轮」。
  if (req.method === "GET" && req.url?.startsWith("/__canvas/agent/summary")) {
    const query = new URLSearchParams(req.url.split("?")[1] ?? "");
    const minutes = Math.min(240, Math.max(1, Number(query.get("minutes")) || 30));
    sendJson(res, activitySummary(minutes * 60 * 1000));
    return;
  }

  /**
   * 界面 → 画布页面。
   *
   * 此前 publishCanvasCommand 只有 MCP 工具在用，会话里的卡片想「定位这个节点」没有
   * 通路。这条路由把它接到界面上，并回传 viewers：0 表示没有页面在收，调用方必须
   * 如实说「指令没人接」，而不是显示成功。
   */
  if (req.method === "POST" && req.url === "/__canvas/agent/command") {
    void readJsonBody(req)
      .then((body) => {
        const command = focusCommandOf(body);
        if (!command) {
          sendJson(res, { ok: false, code: "invalid-command" }, 400);
          return;
        }
        const frame = publishCanvasCommand(command);
        sendJson(res, { ok: true, id: frame.id, viewers: canvasPageViewerCount() });
      })
      .catch((error) => {
        // body 超限时上面已经 destroy 了请求：此时再写响应会得到 write-after-end，
        // 在 shim 日志里留下一条与用户无关的异常。
        if (res.writableEnded || req.destroyed) return;
        sendJson(
          res,
          { ok: false, code: error?.message === "body-too-large" ? "body-too-large" : "invalid-body" },
          400,
        );
      });
    return;
  }

  if (req.method === "GET" && req.url === "/__canvas/open-target") {
    const canvasId = openTarget();
    // origin 一并给出：外壳页据此把自己搬到固定 origin，两处共用一套 localStorage。
    if (!canvasId) {
      sendJson(res, { canvasId: null, path: canvasPathFor(null), origin: publicOrigin() || null });
      return;
    }
    // 目标画布可能已经被删除或属于别的账号：先向后端确认。不确认的话外壳页会一直
    // 切向一个不存在的 /canvas/<id>，前端报 record not found 或被重定向回首页，然后
    // 外壳下次轮询又切回去——表现为页面反复闪烁、画布一直停准备页。
    const cached = openTargetCheck;
    const now = Date.now();
    if (cached.id === canvasId && now - cached.at < 2000) {
      if (cached.ok) sendJson(res, { canvasId, path: canvasPathFor(canvasId), origin: publicOrigin() || null });
      else sendJson(res, { canvasId: null, path: canvasPathFor(null), origin: publicOrigin() || null });
      return;
    }
    void rawCanvasApi("GET", `/api/canvas-projects/${encodeURIComponent(canvasId)}`).then((check) => {
      const ok = check.status < 400 && check.body && check.body.code !== 404 && check.body?.data !== null;
      openTargetCheck = { id: canvasId, ok, at: Date.now() };
      if (!ok) {
        clearOpenTarget();
        sendJson(res, { canvasId: null, path: canvasPathFor(null), origin: publicOrigin() || null, dropped: canvasId });
        return;
      }
      sendJson(res, { canvasId, path: canvasPathFor(canvasId), origin: publicOrigin() || null });
    });
    return;
  }

  // 宿主 Agent 的操作流（SSE）。页面里的 overlay 靠它拿事件；没有它，画布上不会有
  // 任何「智能体正在动」的痕迹。同一 origin，所以不需要 CORS，也不能被缓存。
  if (req.method === "POST" && req.url === "/__canvas/agent/command-result") {
    void readJsonBody(req)
      .then((body: any) => {
        const id = Number(body?.id);
        if (!Number.isFinite(id)) {
          sendJson(res, { ok: false, code: "invalid-id" }, 400);
          return;
        }
        const accepted = resolveCanvasCommandResult(id, body?.result ?? null);
        sendJson(res, { ok: true, accepted });
      })
      .catch(() => sendJson(res, { ok: false, code: "invalid-body" }, 400));
    return;
  }

  // 底部 dock 的「接管 / 交还控制 / 终止任务」：同一个页面的按钮要影响所有页面（活动栏 tab
  // 与外部浏览器看的是同一份事件流），所以在这里广播 control 指令而不是只改本页状态。
  if (req.url === "/__canvas/agent/control" && req.method === "POST") {
    void readJsonBody(req)
      .then((body: any) => {
        const action = String(body?.action || "");
        const mode = action === "stop" ? "stop" : action === "resume" ? "resume" : action === "takeover" ? "takeover" : "";
        if (!mode) {
          sendJson(res, { ok: false, code: "invalid-action" }, 400);
          return;
        }
        publishCanvasCommand({ type: "control", mode } as any);
        sendJson(res, { ok: true, mode });
      })
      .catch(() => sendJson(res, { ok: false, code: "invalid-body" }, 400));
    return;
  }

  if (req.url === "/__canvas/agent/policy") {
    if (req.method === "GET") {
      sendJson(res, { ok: true, ...agentPolicy, active: agentIsActive(), viewers: { ...surfaceCounts } });
      return;
    }
    if (req.method === "POST") {
      void readJsonBody(req)
        .then((body: any) => {
          const next: Record<string, boolean> = {};
          if (typeof body?.controlTab === "boolean") next.controlTab = body.controlTab;
          if (typeof body?.controlExternal === "boolean") next.controlExternal = body.controlExternal;
          const saved = saveAgentPolicy(next);
          // 策略变了立刻广播给所有已打开的页面：底部 dock 与「同时操控」开关要即时生效，
          // 不能等页面各自轮询（旧实现 2 秒一次 fetch，还经常因为缓存看起来"没生效"）。
          publishCanvasCommand({ type: "policy", controlTab: saved.controlTab, controlExternal: saved.controlExternal });
          sendJson(res, { ok: true, ...saved, active: agentIsActive(), viewers: { ...surfaceCounts } });
        })
        .catch(() => sendJson(res, { ok: false, code: "invalid-body" }, 400));
      return;
    }
  }

  if (req.method === "GET" && req.url === "/__canvas/agent/viewers") {
    sendJson(res, { ok: true, ...surfaceCounts });
    return;
  }

  if (req.method === "GET" && req.url === "/__canvas/agent/events") {
    serveAgentEvents(req, res);
    return;
  }

  // overlay 源码：随 shim 发布，不进 web-dist（那是画布载荷，升级会整体覆盖）。
  if ((req.method === "GET" || req.method === "HEAD") && req.url === OVERLAY_PATH) {
    const body = Buffer.from(OVERLAY_SCRIPT, "utf8");
    res.writeHead(200, {
      "Content-Type": "text/javascript; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : body);
    return;
  }

  if (req.method === "GET" && req.url === "/api/health/ready") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ status: STATE.phase === "failed" ? "error" : "preparing", ...progressSnapshot() }));
    return;
  }

  if (req.method === "GET" && req.url === "/__canvas/progress") {
    sendJson(res, progressSnapshot());
    return;
  }

  // 插件视图的工具目录：只给名称、说明和分组，不给 inputSchema。
  // 视图只需要回答「这画布能做什么」，协议声明是 /mcp 的事。
  if (req.method === "GET" && req.url === "/__canvas/tools") {
    sendJson(res, {
      tools: MCP_TOOLS.map((tool) => ({
        name: tool.name,
        description: tool.description,
        group: MCP_TOOL_GROUPS[tool.name] ?? "other",
      })),
    });
    return;
  }

  // 功能开放：只读透传后端 /api/features。侧边栏缺哪几项由这些开关决定，与版本无关，
  // 所以视图必须能读到它们——否则“画布看起来少功能”只会被误诊成“版本滞后”。
  // 不提供写入：开关只能由管理员在画布自己的管理页改，插件不替用户写库。
  if (req.method === "GET" && req.url === "/__canvas/features") {
    void readFeatureSwitches().then(
      (result) => sendJson(res, result),
      (error) => sendJson(res, { ok: false, code: error?.code ?? "features-unavailable" }),
    );
    return;
  }

  // 检查更新：只探测不安装，失败也回 200——「查不到」是常态，不是错误。
  if (req.method === "GET" && req.url === "/__canvas/update-check") {
    void checkPayloadUpdate()
      .then((result) => sendJson(res, { ok: true, ...result }))
      .catch((error) => {
        sendJson(res, { ok: false, code: error?.code ?? "update-check-failed", message: error?.message ?? String(error) });
      });
    return;
  }

  // 升级跑完才回响应：下载 + 校验 + 重启都是分钟级，前端据此把它当成一个长请求。
  if (req.method === "POST" && req.url === "/__canvas/upgrade") {
    void upgradePayload()
      .then((result) => sendJson(res, { ok: true, ...result }))
      .catch((error) => {
        sendJson(res, { ok: false, code: error?.code ?? "payload-upgrade-failed", message: error?.message ?? String(error) });
      });
    return;
  }

  if (req.method === "POST" && req.url === "/__canvas/retry") {
    STATE.phase = "starting";
    STATE.message = "正在重试";
    clearFailure();
    STATE.receivedBytes = 0;
    STATE.totalBytes = 0;
    res.writeHead(202, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    void prepareRuntime();
    return;
  }

  if (req.method === "POST" && req.url === "/mcp") {
    // 后端还没就绪时把 MCP 握手挂住，而不是立刻回 503。多数客户端愿意等，
    // 直接报错会被当成"该服务不支持 MCP"并缓存下来。
    void waitForBackend(MCP_WAIT_MS).then((ready) => {
      if (ready) {
        handleMcpRequest(req, res);
        return;
      }
      res.writeHead(503, { "Content-Type": "application/json", "Retry-After": "10" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32000, message: "Runtime is still preparing" },
        }),
      );
    });
    return;
  }

  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  res.end(progressPage());
}

/**
 * 把活动流推给页面。
 *
 * 回放只给最近 6 条：EventSource 断线重连是常态（宿主休眠、代理重启），把 24 条全放一遍
 * 会让光标在重连后无端跑一圈。心跳必须发——否则中间任何一层空闲超时会把连接静默掐掉，
 * 而 EventSource 只在写失败时才重连，看起来就是「光标再也不动了」。
 */
// --- 智能体操控策略与页面计数 ---
// controlTab / controlExternal 分别控制活动栏内嵌页与外部浏览器是否执行智能体指令。
// 计数按 SSE 连接的 surface 参数统计，用来避免「只允许内嵌页」时外部浏览器也去点。
const AGENT_POLICY_FILE = path.join(DATA_DIR, "agent-policy.json");
let agentPolicy: { controlTab: boolean; controlExternal: boolean } = { controlTab: true, controlExternal: true };
try {
  const raw = fs.readFileSync(AGENT_POLICY_FILE, "utf8");
  const parsed = JSON.parse(raw);
  if (typeof parsed?.controlTab === "boolean") agentPolicy.controlTab = parsed.controlTab;
  if (typeof parsed?.controlExternal === "boolean") agentPolicy.controlExternal = parsed.controlExternal;
  if (typeof parsed?.controlBoth === "boolean" && parsed.controlTab === undefined && parsed.controlExternal === undefined) {
    agentPolicy.controlTab = parsed.controlBoth;
    agentPolicy.controlExternal = parsed.controlBoth;
  }
} catch {
  // 尚未写入过策略：用默认值
}
const surfaceCounts = { tab: 0, external: 0 };
let openTargetCheck: { id: string | null; ok: boolean; at: number } = { id: null, ok: false, at: 0 };

function saveAgentPolicy(next) {
  agentPolicy = { ...agentPolicy, ...next } as { controlTab: boolean; controlExternal: boolean };
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(AGENT_POLICY_FILE, JSON.stringify(agentPolicy), "utf8");
  } catch {
    // 写盘失败不阻断本次生效：内存值已经更新
  }
  return agentPolicy;
}

function serveAgentEvents(req, res) {
  const surfaceParam = new URL(req.url || "/", "http://127.0.0.1").searchParams.get("surface");
  const surface = surfaceParam === "external" ? "external" : "tab";
  surfaceCounts[surface] += 1;
  res.on("close", () => {
    surfaceCounts[surface] = Math.max(0, surfaceCounts[surface] - 1);
  });

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 2000\n\n");

  const push = (frame) => {
    try {
      res.write(`data: ${JSON.stringify(frame)}\n\n`);
    } catch {
      // 连接已断：交由 close 事件清理
    }
  };
  const pushActivity = (event, replay = false) =>
    push({ type: "activity", ...event, ...(replay ? { replay: true } : {}) });

  // 回放的积压事件带 replay:true：插件按它区分「历史上发生过」与「现在正在动」，
  // 否则每次切会话/重连都会被旧事件触发一次自动打开面板。
  for (const event of agentActivityBacklog().slice(-6)) pushActivity(event, true);

  const unsubscribe = subscribeAgentActivity((event) => pushActivity(event, false));
  // 指令不积压：页面晚连上来就丢掉，重放会让光标莫名跳一下。
  const unsubscribeCommands = subscribeCanvasCommands(push);
  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      // 同上
    }
  }, 15000);

  const close = () => {
    clearInterval(heartbeat);
    unsubscribe();
    unsubscribeCommands();
  };
  req.on("close", close);
  res.on("close", close);
}

/**
 * 读后端的「功能开放」开关，解成视图能直接用的一层。
 *
 * 两个坑：① 后端所有响应都包在 {code,data,msg} 信封里，开关本体在 data.features；
 * ② 这个端点需登录，未登录回 401——那是“还没登录”，不是“读不到”，界面要给不同的下一步。
 * 画布自己的管理页路径写在回执里，客户端就不必硬编码一个画布路由。
 */
async function readFeatureSwitches() {
  const { status, body } = await rawCanvasApi("GET", "/api/features");
  if (status === 401) return { ok: false, code: "canvas-login-required" };
  if (status !== 200) {
    return { ok: false, code: body?.code ?? "canvas-unreachable", message: body?.message ?? null };
  }
  const features = body?.data?.features;
  if (!features || typeof features !== "object") return { ok: false, code: "features-missing" };
  // 首次读到「从未配置」时补上本地默认值，再以补写结果回执。
  const seeded = await seedLocalFeatureDefaults(features).catch(() => undefined);
  return { ok: true, features: seeded ?? features, settingsPath: "/admin/settings/features" };
}

// --- 模型桥---
// 画布只看见一个 OpenAI 兼容端点；真正的推理在插件运行时里用 ctx.ai 执行。
// 为什么是接力而不是直连：这个 shim 能监听端口但没有 ctx，插件运行时反过来。
// 两端各缺一半，队列拼起来才成立。宿主密钥始终不进这个文件、也不进画布配置。
