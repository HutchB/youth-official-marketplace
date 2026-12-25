#!/usr/bin/env node
/**
 * 用真实 shim 进程验证「画布上的虚拟光标」这条链路。
 *
 * 为什么需要这个脚本：这个能力横跨四处——MCP 工具调用（事件源）、SSE 路由（传输）、
 * index.html 注入（投放）、页面内 overlay（消费）。任何一处断了，用户看到的现象都是
 * 同一句「没有跟随效果」，而代码上却是四个完全不同的原因。所以这里每一处都单独钉住。
 *
 * 做法与 verify-mcp-tools 一致，不假装外部环境：
 * - `VETTA_SERVICE_RUNTIME_DIR` 指向临时目录，里面放假的 `web-dist/`（带 `</head>`
 *   的 index.html）与真的监听端口的假后端；
 * - `CANVAS_PAYLOAD_MANIFEST` 指向只声明本机平台的清单，不碰网络；
 * - 会话用 v1 明文落盘（shim 会就地升级），于是 MCP 工具真的会走到后端。
 */
import { spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path, { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { prepareFakeBackend } from "./lib/fake-backend-windows.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHIM = process.env.CANVAS_SHIM_UNDER_TEST
  ? path.resolve(process.env.CANVAS_SHIM_UNDER_TEST)
  : join(ROOT, "server", "boot.mjs");
const TIMEOUT_MS = 30_000;
const PLATFORM = `${process.platform === "win32" ? "win32" : process.platform}-${process.arch}`;
const SESSION_TOKEN = "verify-agent-overlay-token";
const INDEX_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>canvas</title></head><body><div id="root"></div></body></html>\n`;

const results = [];
function check(name, condition, detail) {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitFor(predicate, label, timeoutMs = TIMEOUT_MS) {
  const started = Date.now();
  let lastError;
  while (Date.now() - started < timeoutMs) {
    try {
      const value = await predicate();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error(`timeout waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`);
}

const FAKE_BACKEND = `#!/usr/bin/env node
const http = require("node:http");
const addr = process.env.CANVAS_BACKEND_ADDR || "127.0.0.1:0";
const port = Number(addr.split(":").pop());
// 1.9.0 的真实形状：节点在 data.project 上，不在 project.payload 上。
// 用真实形状而不是自己想的那种，否则这条链路测的是假接口。
const DOC = {
  code: 0,
  data: { project: {
  revision: 7,
  nodes: [
    { id: "node-a", type: "image", title: "Hero", position: { x: 100, y: 200 }, width: 320, height: 240, metadata: { config: { model: "m-1" } } },
    { id: "node-b", type: "text", title: "Copy", position: { x: 500, y: 200 }, width: 260, height: 180, metadata: {} },
  ],
  connections: [{ id: "edge-1", from: "node-a", to: "node-b" }],
  } },
};
const server = http.createServer((req, res) => {
  const send = (body) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const url = req.url.split("?")[0];

  // 画布模型目录：run_generation 从这里自动挑可用模型（media nodes 必须显式模型）
  if (url.startsWith("/api/model-catalog")) return send({ code: 0, msg: "ok", data: { channels: [
    { id: "CHANNEL_IMAGE", name: "youth-bridge-host-image", models: [
      { modelKey: "host-image::seedream", capability: "image", available: true, displayName: "Seedream" },
    ] },
    { id: "CHANNEL_VIDEO", name: "youth-bridge-host-video", models: [
      { modelKey: "host-video::seedance", capability: "video", available: true, displayName: "Seedance" },
    ] },
  ] } });
  if (req.method === "POST" && url === "/api/tasks") return send({ id: "task-1", status: "queued" });
  if (url.startsWith("/api/tasks/")) return send({ id: url.split("/").pop(), status: "completed", resultUrl: "https://example.com/out.png" });
  if (/^\\/api\\/canvas-projects\\/[^/]+$/.test(url) && req.method === "GET") return send(DOC);
  if (/\\/operations$/.test(url) && req.method === "PATCH") return send({ code: 0, msg: "ok", data: { revision: 8 } });

  return send({ code: 0, msg: "ok", data: { fakeBackend: true, path: url } });
});
server.listen(port, "127.0.0.1", () => {
  process.stdout.write('time=2026-01-01T00:00:00Z level=INFO msg="backend listening" addr=127.0.0.1:' + server.address().port + "\\n");
});
`;

function writeManifest(dir) {
  const manifestPath = join(dir, "payload-manifest.json");
  writeFileSync(
    manifestPath,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        payloadVersion: "verify-agent-overlay",
        upstream: { repository: "ddcat-ai/open-ai-canvas", tag: "v0.0.0-verify", commit: "0".repeat(40) },
        platforms: {
          [PLATFORM]: {
            payload: { file: "payload-verify-agent-overlay.zip", sha256: "0".repeat(64), bytes: 1 },
          },
        },
      },
      null,
      2,
    )}\n`,
  );
  return manifestPath;
}

function buildRuntime() {
  const dir = mkdtempSync(join(tmpdir(), "verify-agent-overlay-"));
  const runtimeDir = join(dir, "runtime");
  const dataDir = join(dir, "data");
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(runtimeDir, { recursive: true });

  const fake = prepareFakeBackend(runtimeDir, FAKE_BACKEND, join(dir, "fake-backend-preload.cjs"));

  const webDir = join(runtimeDir, "web-dist");
  mkdirSync(join(webDir, "assets"), { recursive: true });
  writeFileSync(join(webDir, "index.html"), INDEX_HTML);
  writeFileSync(join(webDir, "assets", "app-abc123.js"), "console.log('canvas bundle');\n");

  return { dir, runtimeDir, dataDir, webDir, sessionFile: join(dataDir, "session.json"), manifestPath: writeManifest(dir), fakeEnv: fake.env };
}

async function startShim(layout) {
  const port = await freePort();
  const child = spawn(process.execPath, [SHIM], {
    env: {
      ...process.env,
      ...layout.fakeEnv,
      VETTA_SERVICE_PORT: String(port),
      VETTA_SERVICE_DATA_DIR: layout.dataDir,
      VETTA_SERVICE_RUNTIME_DIR: layout.runtimeDir,
      VETTA_SERVICE_SECRET_SESSION_KEY: Buffer.alloc(32, 7).toString("base64url"),
      CANVAS_PAYLOAD_MANIFEST: layout.manifestPath,
      CANVAS_PAYLOAD_BASE_URL: "",
      CANVAS_STABLE_PORTS: "off",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const log = [];
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => log.push(chunk));
  child.stderr.on("data", (chunk) => log.push(chunk));

  const base = `http://127.0.0.1:${port}`;
  try {
    await waitFor(async () => {
      const res = await fetch(`${base}/__canvas/state`);
      if (!res.ok) return null;
      const state = await res.json();
      return state.ready ? state : null;
    }, "shim ready");
  } catch (error) {
    child.kill("SIGTERM");
    console.error("--- shim log ---");
    console.error(log.join("").slice(-4000));
    throw error;
  }
  return { port, base, child, log };
}

async function stopShim(shim) {
  if (!shim) return;
  shim.child.kill("SIGTERM");
  await new Promise((resolve) => {
    shim.child.once("exit", resolve);
    setTimeout(resolve, 4000);
  });
}

async function rpc(base, payload) {
  const res = await fetch(`${base}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

/** MCP 的正文在内层 content[0].text，外面还包着 JSON-RPC 信封。 */
function textOf(result) {
  return result.json?.result?.content?.[0]?.text ?? "";
}

async function callTool(base, name, args = {}) {
  const res = await rpc(base, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  return { ...res, isError: Boolean(res.json?.result?.isError) };
}

/**
 * 订阅 SSE。断言用的是「真实收到的帧」，不是路由内部状态——EventSource 与浏览器之间
 * 那一段（分帧、data: 前缀、keep-alive 头）恰好是最容易写错又最不容易被测到的。
 */
async function openStream(base) {
  const controller = new AbortController();
  const res = await fetch(`${base}/__canvas/agent/events`, {
    signal: controller.signal,
    headers: { Accept: "text/event-stream" },
  });
  const events = [];
  const raw = { text: "" };
  if (res.ok && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    void (async () => {
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          raw.text += chunk;
          buffer += chunk;
          let index;
          while ((index = buffer.indexOf("\n\n")) >= 0) {
            const frame = buffer.slice(0, index);
            buffer = buffer.slice(index + 2);
            const data = frame
              .split("\n")
              .filter((line) => line.startsWith("data: "))
              .map((line) => line.slice(6))
              .join("\n");
            if (!data) continue;
            try {
              events.push(JSON.parse(data));
            } catch {
              // 不是活动帧（例如 prompt 文本），忽略
            }
          }
        }
      } catch {
        // abort 收尾
      }
    })();
  }
  return {
    res,
    events,
    raw,
    close() {
      try {
        controller.abort();
      } catch {
        // 已断开
      }
    },
  };
}

async function main() {
  const layout = buildRuntime();
  writeFileSync(layout.sessionFile, JSON.stringify({ v: 1, token: SESSION_TOKEN }), { mode: 0o600 });

  const shim = await startShim(layout);
  const stream = await openStream(shim.base);
  try {
    // --- 1. index.html 被注入（活动栏 iframe 与外部浏览器用的是同一份页面） ---
    {
      const res = await fetch(`${shim.base}/`, { headers: { Accept: "text/html" } });
      const html = await res.text();
      check("导航到画布返回 200", res.status === 200, `status=${res.status}`);
      check("index.html 里出现 overlay 标记", html.includes("data-open-ai-canvas-agent-overlay"));
      check("index.html 里指向 overlay 路径", html.includes("/__canvas/agent/overlay.js"));
      check(
        "注入发生在 head 内（页面脚本执行前就已登记）",
        html.indexOf("/__canvas/agent/overlay.js") < html.indexOf("</head>"),
        `script@${html.indexOf("/__canvas/agent/overlay.js")} head@${html.indexOf("</head>")}`,
      );
      check(
        "Content-Length 与注入后的实际字节数一致",
        Number(res.headers.get("content-length")) === Buffer.byteLength(html),
        `header=${res.headers.get("content-length")} actual=${Buffer.byteLength(html)}`,
      );

      const again = await (await fetch(`${shim.base}/`, { headers: { Accept: "text/html" } })).text();
      check(
        "重复请求不会叠出第二个 overlay",
        again.split("data-open-ai-canvas-agent-overlay").length - 1 === 1,
        `count=${again.split("data-open-ai-canvas-agent-overlay").length - 1}`,
      );
    }

    // --- 2. 非 HTML 资源不被改写（138 MB 的 web-dist 必须原样流式发出） ---
    {
      const res = await fetch(`${shim.base}/assets/app-abc123.js`);
      const body = await res.text();
      check("静态 JS 原样返回", body === "console.log('canvas bundle');\n", JSON.stringify(body.slice(0, 40)));
      check("静态 JS 没有被注入", !body.includes("agent-overlay"), `len=${body.length}`);
      check("静态资源带长缓存", String(res.headers.get("cache-control")).includes("immutable"), res.headers.get("cache-control"));
    }

    // --- 3. overlay 源码本身 ---
    {
      const res = await fetch(`${shim.base}/__canvas/agent/overlay.js`);
      const js = await res.text();
      check("overlay.js 返回 200", res.status === 200, `status=${res.status}`);
      check(
        "overlay.js 是 JS 而不是 HTML 回退",
        String(res.headers.get("content-type") ?? "").includes("javascript"),
        res.headers.get("content-type"),
      );
      check("overlay 用上游的 data-node-id 定位节点", js.includes("data-node-id=\"") && js.includes("pointFor"));
      check("overlay 按文本查找不触发全页 innerText 布局", js.includes("textContent") && !js.includes("node.innerText"));
      check("overlay waitCondition 不再先全页 querySelectorAll", !js.includes("var nodes = document.querySelectorAll('button, [role=\"button\"], a, [role=\"tab\"], [role=\"menuitem\"], li, span, div');"));
      check("overlay fit 有节流（连续事件不反复重排画布）", js.includes("Date.now() - lastFitAt < 1200"));
      check("overlay 订阅活动流", js.includes("/__canvas/agent/events"));
      check("overlay 自带关闭开关", js.includes("openAiCanvas.agentCursor"));
      // 窄宽防换行：只在真的折行时接管，且放宽后撤回。
      check("overlay 检测真实换行（按行数而不是 overflow）", js.includes("textLineCount") && js.includes("getClientRects"));
      check("overlay 只处理顶部区域", js.includes("rect.top > 180"));
      check("overlay 可撤回窄宽覆盖", js.includes("relaxCompact") && js.includes("data-oac-nowrap"));
      check("overlay 跟随面板宽度变化", js.includes("ResizeObserver") && js.includes("scheduleCompact"));
      check("overlay 有底部 dock（正在控制 + 接管/终止任务）", js.includes("data-takeover") && js.includes("data-stop") && js.includes("正在控制") && js.includes("终止任务"));
      check("overlay 有智能体接管表面与呼吸徽标", js.includes("oac-surface-breathe") && js.includes("影策智能体正在操作"));
      check("overlay 按嵌入/外部区分操控面", js.includes("surface=") && js.includes("canControl"));
      check("overlay 节点不在视口时自动适应画布", js.includes("runFit"));
      check("overlay 支持页面快照与 ref 点击", js.includes("collectInteractive") && js.includes("snapshotNodes") && js.includes("spec.ref"));
      check("overlay 支持等待条件/滚动/键盘", js.includes("waitCondition") && js.includes("doScroll") && js.includes("doKeyboard"));
      check("overlay 通过 command-result 回执", js.includes("/__canvas/agent/command-result") && js.includes("postResult"));
      check("overlay 跟随中锁定人类交互（交互盾 + hitTest 让开）", js.includes("shieldEl") && js.includes("setInteractionLock") && js.includes("hitTest"));
      check("overlay 接管解锁、交还控制重新锁定", js.includes("mode === \"takeover\"") && js.includes("setInteractionLock(false)") && js.includes("mode === \"resume\""));
      check("overlay 光标标签用中文动作名", js.includes("TOOL_LABELS") && js.includes("toolNameZh"));
      check("overlay 点击只触发一次 click", js.includes("typeof target.click === \"function\"") && !js.includes('var types = ["pointerover"'));
      check("overlay.js 不可缓存", String(res.headers.get("cache-control")) === "no-cache", res.headers.get("cache-control"));
    }

    // --- 4. SSE 首帧契约 ---
    {
      await waitFor(() => stream.raw.text.includes("retry:"), "SSE 首帧");
      check("SSE 告知重连间隔", stream.raw.text.startsWith("retry:"), JSON.stringify(stream.raw.text.slice(0, 24)));
      check(
        "SSE 的 content-type 是 event-stream",
        String(stream.res.headers.get("content-type") ?? "").includes("text/event-stream"),
        stream.res.headers.get("content-type"),
      );
    }

    // --- 5. 一次真实工具调用必须产生 start/settle，并带上页面能用的 nodeId ---
    let createdNodeId = null;
    {
      await callTool(shim.base, "add_node", {
        canvas_id: "canvas-verify",
        type: "image",
        title: "验光图",
        position: { x: 120, y: 80 },
      });

      const settle = await waitFor(
        () =>
          stream.events.find(
            (event) => event.tool === "add_node" && event.phase === "settle" && event.canvasId === "canvas-verify",
          ),
        "add_node 的 settle 事件",
      );
      createdNodeId = settle.nodeId;
      check("add_node 的 settle 带上 canvasId", settle.canvasId === "canvas-verify", String(settle.canvasId));
      check("add_node 的 settle 带上节点 id", /^[0-9a-f-]{36}$/.test(String(settle.nodeId)), String(settle.nodeId));
      check("add_node 的 settle 带上标题", settle.title === "验光图", String(settle.title));
      check("add_node 成功时 ok=true", settle.ok === true, String(settle.ok));

      const start = stream.events.find(
        (event) => event.tool === "add_node" && event.phase === "start" && event.canvasId === "canvas-verify",
      );
      check("同一次调用先发 start", Boolean(start), start ? "present" : "missing");
      check("start 早于 settle", start && start.id < settle.id, `start=${start?.id} settle=${settle?.id}`);
    }

    // --- 6. 更新节点时参数里自带的 nodeId 也要落到事件里 ---
    {
      await callTool(shim.base, "update_node", {
        canvas_id: "canvas-verify",
        node_id: createdNodeId,
        patch: { position: { x: 200, y: 160 } },
      });
      const settle = await waitFor(
        () =>
          stream.events.find(
            (event) => event.tool === "update_node" && event.phase === "settle" && event.nodeId === createdNodeId,
          ),
        "update_node 的 settle 事件",
      );
      check("update_node 从参数带出 nodeId", settle.nodeId === createdNodeId, String(settle.nodeId));
    }

    // --- 7. 失败也要落事件：否则界面会在出错时卡在「正在操作」 ---
    {
      await callTool(shim.base, "no_such_tool", {});
      const settle = await waitFor(
        () => stream.events.find((event) => event.tool === "no_such_tool" && event.phase === "settle"),
        "失败工具的 settle 事件",
      );
      check("失败调用落成 ok=false", settle.ok === false, String(settle.ok));
      check("失败调用带上原因", typeof settle.error === "string" && settle.error.length > 0, String(settle.error));
    }

    // --- 8. 实时预览与自动化工具（画布页面上真的看得到的部分） ---
    {
      const snapshot = await callTool(shim.base, "get_canvas_snapshot", { canvas_id: "canvas-verify" });
      const parsed = JSON.parse(textOf(snapshot));
      check("get_canvas_snapshot 给出节点数", parsed.node_count === 2, String(parsed.node_count));
      check("get_canvas_snapshot 按类型汇总", parsed.by_type?.image === 1 && parsed.by_type?.text === 1, JSON.stringify(parsed.by_type));
      check("get_canvas_snapshot 带上 revision", parsed.revision === 7, String(parsed.revision));
      check("get_canvas_snapshot 每项带位置", parsed.nodes?.[0]?.position?.x === 100, JSON.stringify(parsed.nodes?.[0]?.position));
    }

    {
      const drama = await callTool(shim.base, "build_drama_workflow", {
        canvas_id: "canvas-verify",
        style: "写实电影感",
        aspect_ratio: "9:16",
        characters: [{ name: "沈砚", description: "宋代书生" }],
        scenes: [{ name: "州桥夜市", description: "汴京夜景" }],
        shots: [
          { id: "SHOT-01", title: "夜雨入城", prompt: "沈砚走进州桥夜市" },
          { id: "SHOT-02", title: "桥头回望", prompt: "沈砚在桥头回望" },
        ],
      });
      const parsed = JSON.parse(textOf(drama));
      check("build_drama_workflow 一次建出图像与视频节点", parsed.image_nodes === 4 && parsed.video_nodes === 2, JSON.stringify({ i: parsed.image_nodes, v: parsed.video_nodes }));
      check("build_drama_workflow 返回按类型计数", parsed.by_type?.image === 4 && parsed.by_type?.video === 2, JSON.stringify(parsed.by_type));
      check("build_drama_workflow 自动选模型", Array.isArray(parsed.auto_model_selection) && parsed.auto_model_selection.length >= 6, String(parsed.auto_model_selection?.length));
    }

    {
      const focused = await callTool(shim.base, "focus_canvas_node", {
        canvas_id: "canvas-verify",
        node_id: "node-a",
        label: "Hero",
      });
      const parsed = JSON.parse(textOf(focused));
      check("focus_canvas_node 认出页面在线", parsed.viewers === 1, `viewers=${parsed.viewers}`);
      check(
        "focus_canvas_node 说清已经展示给用户",
        /moved its cursor/.test(String(parsed.note)),
        String(parsed.note).slice(0, 60),
      );

      const command = await waitFor(
        () => stream.events.find((frame) => frame.type === "command" && frame.command?.nodeId === "node-a"),
        "focus 指令帧",
      );
      check("指令帧带 type=command", command.type === "command", String(command.type));
      check("指令帧带 focus 类型", command.command?.type === "focus", String(command.command?.type));
      check("指令帧带画布与标签", command.command?.canvasId === "canvas-verify" && command.command?.label === "Hero", JSON.stringify(command.command));
    }

    {
      const missing = await callTool(shim.base, "focus_canvas_node", { canvas_id: "canvas-verify", node_id: "nope" });
      check("focus_canvas_node 对不存在的节点报错", missing.isError === true, textOf(missing).slice(0, 60));
      check("错误里指向 get_canvas_snapshot", /get_canvas_snapshot/.test(textOf(missing)), textOf(missing).slice(0, 80));
    }

    {
      const duplicated = await callTool(shim.base, "duplicate_node", { canvas_id: "canvas-verify", node_id: "node-a" });
      const parsed = JSON.parse(textOf(duplicated));
      check("duplicate_node 生成新节点 id", parsed.node_id && parsed.node_id !== "node-a", String(parsed.node_id));
      check(
        "duplicate_node 默认位置避开源节点（不再固定 +80/+80 重叠）",
        Number.isFinite(parsed.position?.x) && Number.isFinite(parsed.position?.y) && parsed.position.x >= 180 && parsed.position.y >= 280,
        JSON.stringify(parsed.position),
      );
      check("duplicate_node 说明连线要另接", /connect_nodes/.test(String(parsed.note)), String(parsed.note));
    }

    {
      const waited = await callTool(shim.base, "wait_for_task", { task_id: "task-1", timeout_seconds: 5 });
      const parsed = JSON.parse(textOf(waited));
      check("wait_for_task 拿到终态", parsed.timed_out === false && parsed.status === "completed", JSON.stringify({ t: parsed.timed_out, s: parsed.status }));
    }

    {
      const ran = await callTool(shim.base, "run_nodes", {
        canvas_id: "canvas-verify",
        node_ids: ["node-a"],
        prompt: "a poster",
        timeout_seconds: 10,
      });
      const parsed = JSON.parse(textOf(ran));
      check("run_nodes 跑完第一个节点", parsed.ran === 1 && parsed.stopped_at === null, JSON.stringify({ ran: parsed.ran, stop: parsed.stopped_at }));
      check("run_nodes 回报每节点结果", parsed.results?.[0]?.ok === true && parsed.results?.[0]?.task_id === "task-1", JSON.stringify(parsed.results?.[0]));
    }

    // --- 9. 一个标签看完所有画布 + 点击指令 ---
    {
      const shell = await fetch(`${shim.base}/__canvas/open`, { headers: { Accept: "text/html" } });
      const html = await shell.text();
      check("外壳页返回 200", shell.status === 200, `status=${shell.status}`);
      check("外壳页用 iframe 承接画布", html.includes('<iframe id="frame"'), `len=${html.length}`);
      check("外壳页会读服务端记住的目标", html.includes("/__canvas/open-target"), "open-target");

      // 工具一改画布，服务端就把目标挪过去；外壳页下一次轮询就能跟上。
      await callTool(shim.base, "get_canvas_snapshot", { canvas_id: "canvas-target-b" });
      const target = await (await fetch(`${shim.base}/__canvas/open-target`)).json();
      check("工具改画布后目标跟着变", target.canvasId === "canvas-target-b", JSON.stringify(target));
      check("目标路径指向该画布", target.path === "/canvas/canvas-target-b", String(target.path));

      // 非法 id 不该被拼进路径
      await callTool(shim.base, "get_canvas_snapshot", { canvas_id: "../../etc/passwd" });
      const guarded = await (await fetch(`${shim.base}/__canvas/open-target`)).json();
      check("非法画布 id 被丢弃", guarded.canvasId === "canvas-target-b", JSON.stringify(guarded));
    }

    {
      const clicked = await callTool(shim.base, "click_canvas", { canvas_id: "canvas-verify", text: "导出" });
      const parsed = JSON.parse(textOf(clicked));
      check("click_canvas 认为页面在线", parsed.issued === true && parsed.viewers === 1, JSON.stringify({ i: parsed.issued, v: parsed.viewers }));
      const frame = await waitFor(
        () => stream.events.find((item) => item.type === "command" && item.command?.type === "click"),
        "click 指令帧",
      );
      check("click 指令带文字目标", frame.command?.text === "导出", JSON.stringify(frame.command));

      const bad = await callTool(shim.base, "click_canvas", { canvas_id: "canvas-verify" });
      check("click_canvas 缺目标时报错", bad.isError === true, textOf(bad).slice(0, 60));
    }

    // --- 9.2 登录态同源：外壳页必须被钉到固定 origin，iframe 用绝对地址 ---
    {
      const target = await (await fetch(`${shim.base}/__canvas/open-target`)).json();
      check("open-target 回传固定 origin 字段", "origin" in target, JSON.stringify(target).slice(0, 80));

      const policyRes = await fetch(`${shim.base}/__canvas/agent/policy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ controlTab: true, controlExternal: true }),
      });
      check("策略 POST 广播给页面（即时生效）", policyRes.status === 200, `status=${policyRes.status}`);
      const policyBody = await policyRes.json();
      check("策略返回服务端 active 状态", typeof policyBody.active === "boolean", JSON.stringify(policyBody).slice(0, 100));
      const overlayJs = await (await fetch(`${shim.base}/__canvas/agent/overlay.js`)).text();
      check(
        "overlay 支持 policy 指令并显示待命 dock",
        overlayJs.includes('command.type === "policy"') &&
          overlayJs.includes("deactivateAgent") &&
          overlayJs.includes("controlPolicy.active") &&
          overlayJs.includes("max-width:min(460px"),
        "policy+dock-cleanup",
      );

      const control = await fetch(`${shim.base}/__canvas/agent/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "takeover" }),
      });
      const controlBody = await control.json();
      check("dock 接管端点接受 takeover", control.status === 200 && controlBody.ok === true, JSON.stringify(controlBody).slice(0, 80));

      const shell = await (await fetch(`${shim.base}/__canvas/open`)).text();
      check(
        "外壳页用绝对地址装载 iframe（否则 localStorage 分两套）",
        shell.includes("new URL(path, window.location.origin)"),
        "absolute",
      );
      check(
        "外壳页会把自己搬到固定 origin",
        shell.includes("window.location.replace"),
        "origin-pin",
      );
      const overlay = await (await fetch(`${shim.base}/__canvas/agent/overlay.js`)).text();
      check("overlay 调用 requestStorageAccess", overlay.includes("requestStorageAccess"), "storage-access");
      check("只在真实事件里调用", overlay.includes("isTrusted === false"), "trusted-only");
    }

    // --- 9.5 一轮汇总（会话页下方那张卡的数据源）---
    {
      const res = await fetch(`${shim.base}/__canvas/agent/summary?minutes=30`);
      const summary = await res.json();
      check("summary 返回 200", res.status === 200, `status=${res.status}`);
      check("summary 统计到本轮操作", summary.total > 0, `total=${summary.total}`);
      check(
        "summary 只数 settle（start 不重复计）",
        summary.total === summary.ok + summary.failed,
        `total=${summary.total} ok=${summary.ok} failed=${summary.failed}`,
      );
      check("summary 按工具聚合", Array.isArray(summary.byTool) && summary.byTool.length > 0, JSON.stringify(summary.byTool?.slice(0, 3)));
      check("summary 列出被改到的节点", Array.isArray(summary.nodes) && summary.nodes.length > 0, `nodes=${summary.nodes?.length}`);
      check(
        "summary 的节点 id 不重复",
        new Set((summary.nodes ?? []).map((n) => n.nodeId)).size === (summary.nodes ?? []).length,
        `distinct`,
      );
    }

    // --- 10. 逃生门：数据目录里的哨兵文件关掉注入 ---
    {
      writeFileSync(join(layout.dataDir, "no-agent-overlay"), "");
      const html = await (await fetch(`${shim.base}/`, { headers: { Accept: "text/html" } })).text();
      check("no-agent-overlay 哨兵生效", !html.includes("agent-overlay.js") && html === INDEX_HTML, `len=${html.length}`);
    }

    // --- 11. 断线重连不能把陈年事件全放一遍；没页面时必须说没页面 ---
    {
      stream.close();
      // 页面都关了：指令没人收，工具必须如实回 0，而不是谎称“已展示”。
      const orphan = await callTool(shim.base, "focus_canvas_node", { canvas_id: "canvas-verify", node_id: "node-a" });
      const parsed = JSON.parse(textOf(orphan));
      check("没有页面时 viewers=0", parsed.viewers === 0, `viewers=${parsed.viewers}`);
      check("没有页面时说明指令被丢弃", /dropped/.test(String(parsed.note)), String(parsed.note).slice(0, 60));

      const late = await openStream(shim.base);
      await waitFor(() => late.raw.text.includes("retry:"), "重连首帧");
      // 上面已经产生 6 条（3 次调用 × 2 个阶段），回放上限 6 条：不该出现更早的编号。
      check("重连只回放最近几条", late.events.length <= 6, `replayed=${late.events.length}`);
      check(
        "回放的积压帧带 replay 标记（插件据此不误触发自动打开）",
        late.events.length > 0 && late.events.every((item) => item.replay === true),
        `replay=${late.events.filter((item) => item.replay === true).length}/${late.events.length}`,
      );
      late.close();
    }
  } finally {
    stream.close();
    await stopShim(shim);
  }

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) {
    console.error(`FAILED: ${failed.map((item) => item.name).join(" | ")}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
