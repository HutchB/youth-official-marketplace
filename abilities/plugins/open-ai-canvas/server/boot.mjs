// 生成物：不要直接编辑。源在 server/src/，构建命令 `npm run build:boot`。
// 单文件是硬约束——宿主只下载并执行这一个 entry。

// server/src/http/stable-origin-binding.ts
import http4 from "node:http";
import net3 from "node:net";
import fs13 from "node:fs";
import path15 from "node:path";

// server/src/core/service-config.ts
import path from "node:path";
import { fileURLToPath } from "node:url";
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var HOST_PORT = Number(process.env.VETTA_SERVICE_PORT);
var DATA_DIR = process.env.VETTA_SERVICE_DATA_DIR;
var RUNTIME_DIR = process.env.VETTA_SERVICE_RUNTIME_DIR || __dirname;
if (!HOST_PORT || !DATA_DIR) {
  console.error("[open-ai-canvas] Missing VETTA_SERVICE_PORT or VETTA_SERVICE_DATA_DIR");
  process.exit(1);
}
var STABLE_ORIGIN_PORTS = [47810, 47811, 47812, 47813];
var ORIGIN_FILE = path.join(DATA_DIR, "browser-origin.json");
var OFFICIAL_BASE = "https://github.com/HutchB/youth-official-marketplace/releases/download/plugin-open-ai-canvas-payloads";
var DEFAULT_MIRROR_PREFIXES = ["https://ghfast.top/", "https://gh-proxy.com/"];
var PAYLOAD_BASE_URL = process.env.CANVAS_PAYLOAD_BASE_URL || OFFICIAL_BASE;
var GITHUB_REPO = "HutchB/youth-official-marketplace";
var RELEASE_TAG = "plugin-open-ai-canvas-payloads";
var MANIFEST_ASSET = "payload-manifest.json";
var TARGET_PLATFORMS = ["win32-x64", "darwin-x64", "darwin-arm64", "linux-x64", "linux-arm64"];
var PLATFORM = `${process.platform}-${process.arch}`;
var BINARY_NAME = `yingce-backend${process.platform === "win32" ? ".exe" : ""}`;
var NODE_BINARY_NAME = process.platform === "win32" ? "node.exe" : "node";
var BUNDLED_DIR = RUNTIME_DIR;
var MANIFEST = { payloadVersion: "", upstream: null, platforms: {}, source: "" };
function supportedPlatforms() {
  const fromManifest = Object.keys(MANIFEST.platforms);
  return (fromManifest.length > 0 ? fromManifest : TARGET_PLATFORMS).sort();
}

// server/src/core/public-origin.ts
var origin = `http://127.0.0.1:${HOST_PORT}`;
var port = 0;
function publicOrigin() {
  return origin;
}
function stablePort() {
  return port;
}
function assignPublicOrigin(next, nextPort) {
  origin = next;
  port = nextPort;
}

// server/src/canvas/canvas-session-store.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path2 from "node:path";
var SESSION_FILE = path2.join(DATA_DIR, "session.json");
var SESSION_KEY = (() => {
  const raw = process.env.VETTA_SERVICE_SECRET_SESSION_KEY;
  if (!raw) return null;
  try {
    const key = Buffer.from(raw, "base64url");
    return key.length === 32 ? key : null;
  } catch {
    return null;
  }
})();
function sealSession(token) {
  if (!SESSION_KEY) return JSON.stringify({ v: 1, token });
  const iv = crypto2.randomBytes(12);
  const cipher = crypto2.createCipheriv("aes-256-gcm", SESSION_KEY, iv);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return JSON.stringify({
    v: 2,
    alg: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64")
  });
}
function openSession(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data?.token === "string") return data.token;
  if (data?.v !== 2 || !SESSION_KEY) return null;
  try {
    const decipher = crypto2.createDecipheriv("aes-256-gcm", SESSION_KEY, Buffer.from(data.iv, "base64"));
    decipher.setAuthTag(Buffer.from(data.tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data.data, "base64")), decipher.final()]).toString("utf8");
  } catch (err) {
    console.error("[open-ai-canvas] Failed to decrypt session:", err.message);
    return null;
  }
}
function loadSession() {
  try {
    const token = openSession(fs.readFileSync(SESSION_FILE, "utf8"));
    if (token && SESSION_KEY) saveSession(token);
    return token;
  } catch {
    return null;
  }
}
function saveSession(token) {
  try {
    fs.writeFileSync(SESSION_FILE, sealSession(token), { mode: 384 });
  } catch (err) {
    console.error("[open-ai-canvas] Failed to save session:", err.message);
  }
}
var SESSION_TOKEN = loadSession();
function setSessionToken(token) {
  SESSION_TOKEN = token;
}
function currentSessionToken() {
  return SESSION_TOKEN;
}

// server/src/core/backend-process.ts
import net2 from "node:net";
import fs3 from "node:fs";
import { spawn } from "node:child_process";

// server/src/core/http-transport.ts
import http from "node:http";
import net from "node:net";
import tls from "node:tls";
import fs2 from "node:fs";
import path3 from "node:path";
import { execFileSync } from "node:child_process";
import { PassThrough } from "node:stream";
function hasPayload(dir) {
  try {
    return fs2.statSync(path3.join(dir, BINARY_NAME)).isFile();
  } catch {
    return false;
  }
}
var DOWNLOAD_CHUNKS = 8;
var CHUNK_ATTEMPTS = 3;
var PLUGIN_USER_AGENT = "open-ai-canvas-plugin";
var REDIRECT_CODES = [301, 302, 303, 307, 308];
function parseProxySpec(value) {
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : `http://${value}`);
    const port2 = Number(url.port) || 8080;
    return url.hostname && port2 ? { host: url.hostname, port: port2 } : null;
  } catch {
    return null;
  }
}
function detectSystemProxy() {
  const fromEnv = parseProxySpec(process.env.HTTPS_PROXY) || parseProxySpec(process.env.https_proxy) || parseProxySpec(process.env.HTTP_PROXY) || parseProxySpec(process.env.http_proxy) || parseProxySpec(process.env.ALL_PROXY) || parseProxySpec(process.env.all_proxy);
  if (fromEnv) return { ...fromEnv, source: "env" };
  if (process.platform === "darwin") {
    try {
      const out = execFileSync("scutil", ["--proxy"], { encoding: "utf8", timeout: 3e3 });
      const host = /HTTPSProxy\s*:\s*(\S+)/.exec(out)?.[1];
      const port2 = Number(/HTTPSPort\s*:\s*(\d+)/.exec(out)?.[1] || 0);
      if (/HTTPSEnable\s*:\s*1/.test(out) && host && port2) return { host, port: port2, source: "scutil" };
    } catch {
    }
  }
  if (process.platform === "win32") {
    try {
      const key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";
      const out = execFileSync("reg", ["query", key], { encoding: "utf8", timeout: 3e3 });
      if (/ProxyEnable\s+REG_DWORD\s+0x1/.test(out)) {
        const server = /ProxyServer\s+REG_SZ\s+(\S+)/.exec(out)?.[1] || "";
        const parsed = parseProxySpec(/https=([^;\s]+)/.exec(server)?.[1] || server);
        if (parsed) return { ...parsed, source: "registry" };
      }
    } catch {
    }
  }
  return null;
}
var PROXY_RESOLVED = false;
var ACTIVE_PROXY = null;
function systemProxy() {
  if (!PROXY_RESOLVED) {
    PROXY_RESOLVED = true;
    ACTIVE_PROXY = detectSystemProxy();
    if (ACTIVE_PROXY) note(`检测到系统代理 ${ACTIVE_PROXY.host}:${ACTIVE_PROXY.port}（来源 ${ACTIVE_PROXY.source}）`);
    else note("未检测到系统代理，下载直连");
  }
  return ACTIVE_PROXY;
}
function dropProxy(reason) {
  if (!ACTIVE_PROXY) return;
  note(`系统代理不可用（${reason}），改为直连`);
  ACTIVE_PROXY = null;
}
function connectDirect(hostname, port2, isTls) {
  return new Promise((resolve, reject) => {
    const socket = isTls ? tls.connect({ host: hostname, port: port2, servername: hostname, ALPNProtocols: ["http/1.1"] }) : net.connect({ host: hostname, port: port2 });
    socket.setTimeout(12e3, () => socket.destroy(new Error("连接超时")));
    socket.once(isTls ? "secureConnect" : "connect", () => resolve(socket));
    socket.once("error", reject);
  });
}
function connectTunnel(proxy, hostname, port2) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: proxy.host,
      port: proxy.port,
      method: "CONNECT",
      path: `${hostname}:${port2}`,
      timeout: 12e3
    });
    req.on("connect", (res, socket, head) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        dropProxy(`CONNECT ${res.statusCode}`);
        reject(new Error(`代理 CONNECT ${res.statusCode}`));
        return;
      }
      if (head && head.length) socket.unshift(head);
      const secure = tls.connect({ socket, servername: hostname, ALPNProtocols: ["http/1.1"] });
      secure.setTimeout(2e4, () => secure.destroy(new Error("TLS 握手超时")));
      secure.once("secureConnect", () => resolve(secure));
      secure.once("error", reject);
    });
    req.on("timeout", () => {
      req.destroy();
      dropProxy("连接超时");
      reject(new Error("代理连接超时"));
    });
    req.on("error", (err) => {
      dropProxy(err.message);
      reject(err);
    });
    req.end();
  });
}
function openSocket(hostname, port2, isTls) {
  const proxy = isTls ? systemProxy() : null;
  return proxy ? connectTunnel(proxy, hostname, port2) : connectDirect(hostname, port2, isTls);
}
function readHead(socket) {
  return new Promise((resolve, reject) => {
    let buffer2 = Buffer.alloc(0);
    const finish = () => {
      const end = buffer2.indexOf("\r\n\r\n");
      if (end === -1) {
        if (buffer2.length > 65536) reject(new Error("响应头过长"));
        return false;
      }
      const lines = buffer2.subarray(0, end).toString("latin1").split("\r\n");
      const status = Number(/^HTTP\/\d(?:\.\d)?\s+(\d{3})/.exec(lines[0])?.[1] || 0);
      const headers = {};
      for (const line of lines.slice(1)) {
        const at = line.indexOf(":");
        if (at > 0) headers[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim();
      }
      cleanup();
      resolve({ statusCode: status, headers, rest: buffer2.subarray(end + 4) });
      return true;
    };
    const onData = (chunk) => {
      buffer2 = buffer2.length ? Buffer.concat([buffer2, chunk]) : chunk;
      finish();
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
    };
    socket.on("data", onData);
    socket.on("error", onError);
  });
}
function pumpBody(socket, head) {
  const body = new PassThrough();
  const originalDestroy = body.destroy.bind(body);
  body.statusCode = head.statusCode;
  body.headers = head.headers;
  body.bytesRead = 0;
  body.destroy = (err) => {
    socket.destroy();
    originalDestroy(err);
    return body;
  };
  const originalPush = body.push.bind(body);
  body.push = (chunk, encoding) => {
    if (chunk) body.bytesRead += chunk.length;
    return originalPush(chunk, encoding);
  };
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    body.end();
    socket.destroy();
  };
  socket.on("close", () => {
    if (finished) return;
    finished = true;
    if (Number.isFinite(declared) && body.bytesRead < declared) body.emit("aborted");
    body.end();
  });
  socket.on("error", () => {
    if (finished) return;
    finished = true;
    body.destroy();
  });
  const declared = Number(head.headers["content-length"]);
  const chunked = /chunked/i.test(head.headers["transfer-encoding"] || "");
  if (chunked) {
    let buffer2 = head.rest;
    let remaining = null;
    socket.on("data", (chunk) => {
      buffer2 = buffer2.length ? Buffer.concat([buffer2, chunk]) : chunk;
      for (; ; ) {
        if (remaining === null) {
          const lineEnd = buffer2.indexOf("\r\n");
          if (lineEnd === -1) return;
          const size = parseInt(buffer2.subarray(0, lineEnd).toString("latin1").split(";")[0], 16);
          buffer2 = buffer2.subarray(lineEnd + 2);
          if (!Number.isFinite(size)) {
            body.emit("aborted");
            done();
            return;
          }
          if (size === 0) {
            done();
            return;
          }
          remaining = size;
        }
        if (buffer2.length < remaining + 2) return;
        body.write(buffer2.subarray(0, remaining));
        buffer2 = buffer2.subarray(remaining + 2);
        remaining = null;
      }
    });
    return body;
  }
  if (Number.isFinite(declared) && declared >= 0) {
    let sent = 0;
    const push = (chunk) => {
      if (finished) return;
      const room = declared - sent;
      if (room <= 0) return;
      const slice = chunk.length > room ? chunk.subarray(0, room) : chunk;
      sent += slice.length;
      if (!body.write(slice)) socket.pause();
      if (sent >= declared) done();
    };
    body.on("drain", () => socket.resume());
    if (head.rest.length) push(head.rest);
    socket.on("data", push);
    return body;
  }
  if (head.rest.length) body.write(head.rest);
  body.on("drain", () => socket.resume());
  socket.on("data", (chunk) => {
    if (finished) return;
    if (!body.write(chunk)) socket.pause();
  });
  return body;
}
async function requestStream(url, { headers = {}, timeout = 45e3 } = {}) {
  const target2 = new URL(url);
  const isTls = target2.protocol !== "http:";
  const port2 = Number(target2.port) || (isTls ? 443 : 80);
  const socket = await openSocket(target2.hostname, port2, isTls);
  const merged = {
    Host: target2.host,
    "User-Agent": PLUGIN_USER_AGENT,
    Accept: "*/*",
    "Accept-Encoding": "identity",
    Connection: "close",
    ...headers
  };
  const lines = [`GET ${target2.pathname}${target2.search} HTTP/1.1`];
  for (const [key, value] of Object.entries(merged)) lines.push(`${key}: ${value}`);
  socket.write(`${lines.join("\r\n")}\r
\r
`);
  let timer;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`请求超时（${timeout} ms）`));
    }, timeout);
  });
  try {
    const head = await Promise.race([readHead(socket), guard]);
    return pumpBody(socket, head);
  } finally {
    clearTimeout(timer);
  }
}
async function httpRequest(url, { headers = {}, redirects = 5, timeout = 6e4 } = {}) {
  let current = url;
  let response = await requestStream(current, { headers, timeout });
  for (let hop = 0; hop < redirects; hop += 1) {
    const location = response.headers.location;
    if (!REDIRECT_CODES.includes(response.statusCode) || !location) break;
    response.destroy();
    current = new URL(location, current).toString();
    response = await requestStream(current, { headers, timeout });
  }
  return response;
}
async function payloadSize(url, { attempts = 2, timeout = 1e4 } = {}) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await httpRequest(url, {
        headers: { Range: "bytes=0-0", Accept: "application/octet-stream" },
        timeout
      });
      const total = /\/(\d+)$/.exec(res.headers["content-range"] || "");
      const length = Number(res.headers["content-length"]) || 0;
      const status = res.statusCode;
      res.destroy();
      if (total) return Number(total[1]);
      if (status === 200 && length > 0) return length;
    } catch {
    }
    await new Promise((resolve) => setTimeout(resolve, 1e3 * attempt));
  }
  return 0;
}
function partPath(archive, index) {
  return `${archive}.part${index}`;
}
function statSize(file) {
  try {
    return fs2.statSync(file).size;
  } catch {
    return 0;
  }
}

// server/src/payload/preparation-state.ts
function note(message) {
  console.log(`[open-ai-canvas] ${message}`);
  pushLog(message);
}
var STATE_LOG_LIMIT = 10;
var STATE = {
  phase: "starting",
  stage: "启动",
  message: "正在检查运行时",
  fileName: "",
  source: "",
  endpoint: "",
  receivedBytes: 0,
  totalBytes: 0,
  speed: 0,
  attempts: 0,
  retries: 0,
  startedAt: Date.now(),
  sampledAt: 0,
  sampledBytes: 0,
  log: [],
  // 逐片进度：卡住时要能定位到具体分片，而不是只看到一个总百分比。
  chunks: [],
  error: null,
  // 机器可读的失败原因（/__canvas/state 的 code）。文案会变，code 不变：
  // 界面据此选提示、构建期据此断言，不要靠中文子串匹配。
  code: null
};
function pushLog(text2) {
  const trimmed2 = String(text2 ?? "").trim();
  if (!trimmed2) return;
  if (STATE.log[STATE.log.length - 1]?.text === trimmed2) return;
  STATE.log.push({ at: Date.now(), text: trimmed2 });
  if (STATE.log.length > STATE_LOG_LIMIT) STATE.log.splice(0, STATE.log.length - STATE_LOG_LIMIT);
}
function setStage(phase, stage, message) {
  STATE.phase = phase;
  STATE.stage = stage;
  if (message) STATE.message = message;
  pushLog(message || stage);
}
function fail(code, message, stage = "启动") {
  STATE.phase = "failed";
  STATE.code = code;
  STATE.stage = stage;
  STATE.message = message;
  STATE.error = message;
  pushLog(message);
}
function clearFailure() {
  STATE.code = null;
  STATE.error = null;
}
function resetTransfer(fileName, approximateBytes) {
  STATE.fileName = fileName;
  STATE.receivedBytes = 0;
  STATE.totalBytes = approximateBytes || 0;
  STATE.speed = 0;
  STATE.sampledAt = 0;
  STATE.sampledBytes = 0;
  STATE.attempts = 0;
  STATE.chunks = [];
}
function transferSpeed() {
  const now = Date.now();
  if (!STATE.sampledAt) {
    STATE.sampledAt = now;
    STATE.sampledBytes = STATE.receivedBytes;
    return STATE.speed;
  }
  const seconds = (now - STATE.sampledAt) / 1e3;
  if (seconds < 0.5) return STATE.speed;
  const delta = STATE.receivedBytes - STATE.sampledBytes;
  if (delta >= 0) STATE.speed = delta / seconds;
  STATE.sampledAt = now;
  STATE.sampledBytes = STATE.receivedBytes;
  return STATE.speed;
}
function progressSnapshot() {
  transferSpeed();
  const percent = STATE.totalBytes > 0 ? Math.min(100, STATE.receivedBytes / STATE.totalBytes * 100) : 0;
  const remaining = STATE.totalBytes > 0 ? Math.max(0, STATE.totalBytes - STATE.receivedBytes) : 0;
  return {
    phase: STATE.phase,
    code: STATE.code,
    platform: PLATFORM,
    supported: supportedPlatforms(),
    payloadVersion: MANIFEST.payloadVersion || null,
    upstream: MANIFEST.upstream?.tag ?? null,
    stage: STATE.stage,
    message: STATE.message,
    fileName: STATE.fileName,
    source: ACTIVE_PROXY ? `${ACTIVE_PROXY.host}:${ACTIVE_PROXY.port}` : "直连",
    endpoint: STATE.endpoint,
    receivedBytes: STATE.receivedBytes,
    totalBytes: STATE.totalBytes,
    percent: Math.round(percent * 10) / 10,
    speed: Math.round(STATE.speed),
    etaSeconds: STATE.speed > 0 ? Math.round(remaining / STATE.speed) : 0,
    elapsedSeconds: Math.max(0, Math.round((Date.now() - STATE.startedAt) / 1e3)),
    attempts: STATE.attempts,
    retries: STATE.retries,
    log: STATE.log.map((entry) => ({ at: entry.at, text: entry.text })),
    chunks: STATE.chunks.map((item) => ({ index: item.index, received: item.received, expected: item.expected })),
    error: STATE.error
  };
}

// server/src/core/runtime-paths.ts
var SERVER_DIR = null;
var GO_BINARY = null;
var WEB_DIST = null;
var PI_RUNTIME = null;
var NODE_BIN = "";
var PLUGIN_PACKAGES = null;
function setRuntimePaths(next) {
  if (next.serverDir !== void 0) SERVER_DIR = next.serverDir;
  if (next.goBinary !== void 0) GO_BINARY = next.goBinary;
  if (next.webDist !== void 0) WEB_DIST = next.webDist;
  if (next.piRuntime !== void 0) PI_RUNTIME = next.piRuntime;
  if (next.nodeBin !== void 0) NODE_BIN = next.nodeBin;
  if (next.pluginPackages !== void 0) PLUGIN_PACKAGES = next.pluginPackages;
}

// server/src/core/backend-process.ts
var BACKEND_PORT = 0;
var goProcess = null;
function corsOrigins() {
  const ports = [.../* @__PURE__ */ new Set([stablePort() || HOST_PORT, HOST_PORT])];
  return [...new Set(ports.flatMap((port2) => [`http://127.0.0.1:${port2}`, `http://localhost:${port2}`]))].join(",");
}
function backendEnv() {
  return {
    ...process.env,
    CANVAS_BACKEND_ADDR: `127.0.0.1:${BACKEND_PORT}`,
    CANVAS_BACKEND_DATA_DIR: DATA_DIR,
    // 画布发布 tag 的后端没有静态承载代码，这个变量会被忽略；留着是为了将来载荷换成
    // 带 CANVAS_STATIC_DIR 支持的构建时不用再改这里。静态文件始终由 shim 先服务。
    CANVAS_STATIC_DIR: WEB_DIST,
    // 两个 origin 都要放行：稳定 origin 是页面真正的来源，宿主端口留给探针与旧标签页。
    CANVAS_CORS_ORIGINS: corsOrigins(),
    CANVAS_EXIT_WITH_PARENT: "true",
    CANVAS_PARENT_PID: String(process.pid),
    GIN_MODE: "release",
    // 公开资源基址：上传到本地存储的文件要拼出一个浏览器能取回的绝对地址，
    // 后端在它为空时直接拒绝（资源接口返回「尚未配置服务器访问地址」）。
    //  之前这里写的是宿主端口，于是落库的图片地址在下次启动就全部失活；
    // 现在用固定 origin，旧资源地址也不会跟着端口漂。
    CANVAS_PUBLIC_BASE_URL: publicOrigin(),
    ...NODE_BIN ? { CANVAS_NODE_BIN: NODE_BIN } : {},
    ...fs3.existsSync(PI_RUNTIME) ? { CANVAS_PI_RUNTIME_DIR: PI_RUNTIME } : {},
    CANVAS_RUNTIME_AUTO_INSTALL: "false",
    // ：画布渠道要指回本机回环上的模型桥（/bridge/v1），而后端默认把
    // 回环/私网地址当作 SSRF 风险拒掉。只放行回环字面量，不放宽成整段私网。
    CANVAS_ALLOWED_PRIVATE_UPSTREAM_HOSTS: "127.0.0.1,localhost",
    CANVAS_OFFICIAL_PLUGIN_DIR: PLUGIN_PACKAGES,
    // 桌面端是单用户本地实例：注册必须开着，否则首次进入画布只会得到「不能注册」的登录页
    // （画布默认 false，见 backend/internal/auth/registration.go:registrationEnabledFromEnvironment）。
    CANVAS_REGISTRATION_ENABLED: "true",
    // 画布只有这个开关为 true 时才加载 manifest 里的协议插件（128 个 provider）。
    // 关着时画布侧栏「插件中心」里一个渠道都看不到，看起来就像「新功能没构建出来」。
    ...PLUGIN_PACKAGES ? { ENABLE_PROVIDER_PLUGINS: "true" } : {}
  };
}
async function reserveBackendPort() {
  await new Promise((resolve, reject) => {
    const probe = net2.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      BACKEND_PORT = probe.address().port;
      probe.close(resolve);
    });
  });
}
function watchBackendOutput(chunk, sink) {
  const text2 = chunk.toString();
  sink.write(text2);
  if (goPort) return;
  const match = text2.match(/addr=(?:127\.0\.0\.1|\[::1\]|localhost):(\d+)/);
  if (!match || Number(match[1]) === 0) return;
  goPort = Number(match[1]);
  console.log(`[open-ai-canvas] Backend listening on port ${goPort}`);
  STATE.phase = "ready";
  clearFailure();
  STATE.message = "运行时已就绪";
  onBackendReady();
  flushBackendPortWaiters(true);
}
var restarting = false;
var backendPortWaiters = /* @__PURE__ */ new Set();
function flushBackendPortWaiters(ready) {
  for (const waiter of [...backendPortWaiters]) waiter(ready);
  backendPortWaiters.clear();
}
function waitForBackendPort(timeoutMs) {
  if (goPort) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (ready) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      backendPortWaiters.delete(finish);
      resolve(ready);
    };
    timer = setTimeout(() => finish(Boolean(goPort)), timeoutMs);
    timer.unref?.();
    backendPortWaiters.add(finish);
  });
}
function stopBackend(timeoutMs = 5e3) {
  const child = goProcess;
  goProcess = null;
  goPort = null;
  if (!child || child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
      }
      finish();
    }, timeoutMs);
    child.once("exit", finish);
    try {
      child.kill("SIGTERM");
    } catch {
      finish();
    }
  });
}
async function restartBackend() {
  restarting = true;
  try {
    await stopBackend();
    clearFailure();
    STATE.phase = "starting-backend";
    STATE.message = "正在启动新运行时";
    await reserveBackendPort();
    startBackend();
  } catch (error) {
    fail("backend-spawn-failed", `后端重启失败：${error?.message ?? String(error)}`, "后端重启");
    throw error;
  } finally {
    restarting = false;
  }
}
function startBackend() {
  console.log(`[open-ai-canvas] Starting backend: ${GO_BINARY}`);
  goProcess = spawn(GO_BINARY, [], {
    env: backendEnv(),
    cwd: SERVER_DIR,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });
  goProcess.stdout.on("data", (chunk) => watchBackendOutput(chunk, process.stdout));
  goProcess.stderr.on("data", (chunk) => watchBackendOutput(chunk, process.stderr));
  goProcess.on("error", (error) => {
    fail("backend-spawn-failed", `后端子进程拉起失败：${error.message}`, "后端启动");
    console.error(`[open-ai-canvas] Failed to spawn backend: ${error.message}`);
  });
  goProcess.on("exit", (code, signal) => {
    console.log(`[open-ai-canvas] Backend exited: code=${code} signal=${signal}`);
    if (restarting) return;
    if (shuttingDown) {
      process.exit(0);
    }
    if (!goPort) {
      fail("backend-exited", `后端在启动阶段退出（code=${code} signal=${signal}）`, "后端启动");
      flushBackendPortWaiters(false);
      return;
    }
    process.exit(code ?? 1);
  });
}
var goPort = null;
var backendReadyResolve = null;
var backendReady = new Promise((resolve) => {
  backendReadyResolve = resolve;
});
function onBackendReady() {
  if (backendReadyResolve) backendReadyResolve();
  backendReadyResolve = null;
}
var shuttingDown = false;
function forwardSignal(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (!goProcess || goProcess.killed) {
    process.exit(0);
  }
  try {
    goProcess.kill(signal);
  } catch {
    process.exit(0);
  }
  const force = setTimeout(() => process.exit(0), 3e3);
  force.unref?.();
}
process.on("SIGTERM", () => forwardSignal("SIGTERM"));
process.on("SIGINT", () => forwardSignal("SIGINT"));

// server/src/protocol/mcp-tool-catalog.ts
var MCP_TOOLS = [
  // --- 画布项目管理 ---
  {
    name: "list_canvas_projects",
    description: "List canvas projects (id, title, updated).",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        page_size: { type: "number", description: "Items per page (default 20)" }
      }
    }
  },
  {
    name: "get_canvas_project",
    description: "Full project document: nodes, connections, revision.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" }
      },
      required: ["canvas_id"]
    }
  },
  {
    name: "create_canvas_project",
    description: "Create a canvas; returns id + the URL to open it.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Canvas title (default: 'Untitled')" },
        canvas_id: { type: "string", description: "Optional canvas ID (UUID). If omitted, server generates one." }
      }
    }
  },
  {
    name: "delete_canvas_project",
    description: "Delete a canvas by id.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" }
      },
      required: ["canvas_id"]
    }
  },
  // --- 节点操作 ---
  {
    name: "add_node",
    description: "Add a node. Call get_node_schema first for its metadata fields.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        type: { type: "string", description: "Node type (e.g. image, text, config, video)" },
        title: { type: "string", description: "Node display title" },
        position: {
          type: "object",
          properties: { x: { type: "number" }, y: { type: "number" } },
          description: "Node position on canvas (default {x:0,y:0})"
        },
        width: { type: "number", description: "Node width in px" },
        height: { type: "number", description: "Node height in px" },
        metadata: { type: "object", description: "Node-specific metadata (call get_node_schema for the schema)" },
        base_revision: { type: "number", description: "Expected canvas revision for conflict detection (optional)" }
      },
      required: ["canvas_id", "type"]
    }
  },
  {
    name: "update_node",
    description: "Patch one node (deep-merge the given fields).",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node ID to update" },
        patch: { type: "object", description: "Fields to patch (title, position, width, height, metadata, etc.)" },
        base_revision: { type: "number", description: "Expected canvas revision for conflict detection (optional)" }
      },
      required: ["canvas_id", "node_id", "patch"]
    }
  },
  {
    name: "delete_node",
    description: "Delete a node.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node ID to delete" },
        base_revision: { type: "number", description: "Expected canvas revision for conflict detection (optional)" }
      },
      required: ["canvas_id", "node_id"]
    }
  },
  {
    name: "list_node_types",
    description: "Node types this canvas supports (builtin + runtime).",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "get_node_schema",
    description: "Get the metadata schema for a given node type, so you know what fields to pass to add_node.",
    inputSchema: {
      type: "object",
      properties: {
        node_type: { type: "string", description: "Node type (e.g. image, text, config)" }
      },
      required: ["node_type"]
    }
  },
  // --- 连接操作 ---
  {
    name: "connect_nodes",
    description: "Connect two nodes.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        from_node_id: { type: "string", description: "Source node ID" },
        to_node_id: { type: "string", description: "Target node ID" },
        from_handle: { type: "string", description: "Source handle ID (optional)" },
        to_handle: { type: "string", description: "Target handle ID (optional)" },
        base_revision: { type: "number", description: "Expected canvas revision (optional)" }
      },
      required: ["canvas_id", "from_node_id", "to_node_id"]
    }
  },
  {
    name: "delete_connection",
    description: "Delete a connection.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        connection_id: { type: "string", description: "Connection ID to delete" },
        base_revision: { type: "number", description: "Expected canvas revision (optional)" }
      },
      required: ["canvas_id", "connection_id"]
    }
  },
  {
    name: "list_connections",
    description: "List all connections.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" }
      },
      required: ["canvas_id"]
    }
  },
  // --- 生成与资源 ---
  {
    name: "run_generation",
    description: "Generate one node. Auto-selects a canvas model when the node has none. Text nodes are written free; media spends quota.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node ID to generate from" },
        prompt: { type: "string", description: "Generation prompt" },
        timeout_seconds: { type: "number", description: "Max wait time in seconds (default 120)" }
      },
      required: ["canvas_id", "node_id", "prompt"]
    }
  },
  {
    name: "list_assets",
    description: "List assets in the resource library.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", description: "Filter by type: image, video, audio (optional)" },
        limit: { type: "number", description: "Max items (default 50)" }
      }
    }
  },
  {
    name: "get_canvas_state",
    description: "Full canvas state: revision, nodes, connections.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" }
      },
      required: ["canvas_id"]
    }
  },
  // --- 实时预览与自动化 ---
  {
    name: "focus_canvas_node",
    description: "Move the cursor to a node and outline it. Returns viewers (0 = no page open).",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node to focus (optional if title is given)" },
        title: { type: "string", description: "Node title to look up when node_id is unknown" },
        label: { type: "string", description: "Short text shown next to the cursor (default: node title)" }
      },
      required: ["canvas_id"]
    }
  },
  {
    name: "click_canvas",
    description: "Click inside the open canvas page (selector, visible text, or x,y) with cursor feedback.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID (keeps the open tab on this canvas)" },
        selector: { type: "string", description: "CSS selector of the element to click" },
        text: { type: "string", description: "Visible label to match when you do not know the DOM" },
        x: { type: "number", description: "Viewport x when clicking a bare coordinate" },
        y: { type: "number", description: "Viewport y when clicking a bare coordinate" },
        label: { type: "string", description: "Short Chinese action label shown in the cursor HUD and bottom dock, e.g. 点击 时间线" }
      },
      required: []
    }
  },
  {
    name: "canvas_page_snapshot",
    description: "Snapshot the open canvas page: returns visible interactive elements with stable refs (ref, role, name, rect). Use the ref with click_canvas {ref} instead of guessing text. Call again after the page changes.",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "wait_for_ui",
    description: "Wait until an element on the canvas page becomes visible/hidden/enabled/disabled. Pass ref (from canvas_page_snapshot), selector, or visible text. Use after a click or action to verify the page actually changed before the next step.",
    inputSchema: {
      type: "object",
      properties: {
        ref: { type: "string", description: "Ref from canvas_page_snapshot" },
        selector: { type: "string", description: "CSS selector" },
        text: { type: "string", description: "Visible label text" },
        state: { type: "string", enum: ["visible", "hidden", "enabled", "disabled"], description: "State to wait for (default visible)" },
        timeout_ms: { type: "number", description: "Timeout in ms (default 3000, max 30000)" }
      },
      required: []
    }
  },
  {
    name: "scroll_canvas",
    description: "Scroll the open canvas page, or bring a ref/node into view. Use dx/dy for wheel-style scroll (positive dy scrolls down), or ref/node_id to center that element.",
    inputSchema: {
      type: "object",
      properties: {
        dx: { type: "number", description: "Horizontal scroll delta" },
        dy: { type: "number", description: "Vertical scroll delta (positive scrolls down)" },
        ref: { type: "string", description: "Ref from canvas_page_snapshot to bring into view" },
        node_id: { type: "string", description: "Canvas node id to bring into view" }
      },
      required: []
    }
  },
  {
    name: "canvas_keyboard",
    description: "Send keyboard input to the open canvas page: mode=type writes text into the focused (or targeted) input, mode=press sends a single key such as Enter, Escape, Delete. Optionally target by ref or selector.",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["type", "press"], description: "type text or press one key" },
        text: { type: "string", description: "Text to type (mode=type)" },
        key: { type: "string", description: "Key to press, e.g. Enter, Escape, ArrowDown (mode=press)" },
        ref: { type: "string", description: "Optional ref to focus first" },
        selector: { type: "string", description: "Optional CSS selector to focus first" }
      },
      required: ["mode"]
    }
  },
  {
    name: "get_canvas_snapshot",
    description: "Compact view of one canvas: revision, node counts by type, and each node's id/type/title/position/size. Use it instead of get_canvas_state when you only need to orient yourself or pick a target — the full document is much larger.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" }
      },
      required: ["canvas_id"]
    }
  },
  {
    name: "duplicate_node",
    description: "Copy a node to an offset position (edges not copied).",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node to copy" },
        offset: {
          type: "object",
          description: "Offset from the original position (default {x:80,y:80})",
          properties: { x: { type: "number" }, y: { type: "number" } }
        }
      },
      required: ["canvas_id", "node_id"]
    }
  },
  {
    name: "run_nodes",
    description: "Run several nodes in order; failures do not stop the rest unless stop_on_error.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_ids: { type: "array", items: { type: "string" }, description: "Nodes to run, in order" },
        prompt: { type: "string", description: "Prompt applied to every node (optional)" },
        timeout_seconds: { type: "number", description: "Per-node wait budget (default 120)" },
        stop_on_error: { type: "boolean", description: "Stop at the first failure (default false: keep going)" }
      },
      required: ["canvas_id", "node_ids"]
    }
  },
  {
    name: "wait_for_task",
    description: "Block until a task finishes; use after a generation timeout.",
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "Task ID returned by run_generation" },
        timeout_seconds: { type: "number", description: "How long to wait (default 120, max 600)" },
        poll_interval_ms: { type: "number", description: "Poll interval (default 1500)" }
      },
      required: ["task_id"]
    }
  },
  // --- 批量操作 ---
  {
    name: "apply_operations",
    description: "Raw batch of canvas operations.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        operations: {
          type: "array",
          description: "Array of CanvasOperation objects (create_node, patch_node, remove_node, create_connection, remove_connection, set_field, etc.)",
          items: { type: "object" }
        },
        base_revision: { type: "number", description: "Expected canvas revision for conflict detection (optional)" }
      },
      required: ["canvas_id", "operations"]
    }
  },
  // --- 声明式编排---
  {
    name: "apply_workflow",
    description: "Apply nodes+edges in one request (auto layout, idempotent by key). Media nodes auto-pick a model; run=true generates them.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        base_revision: { type: "number", description: "Expected canvas revision; mismatches return revision_conflict instead of overwriting" },
        run: { type: "boolean", description: "Run generation for nodes marked {run:true} after applying (default false — generating costs money)" },
        workflow: {
          type: "object",
          description: "{ nodes: [{key, type, title?, position?, width?, height?, metadata?, depends_on?, run?}], edges: [{from, to, kind?}] }",
          properties: {
            nodes: { type: "array", items: { type: "object" } },
            edges: { type: "array", items: { type: "object" } }
          },
          required: ["nodes"]
        }
      },
      required: ["canvas_id", "workflow"]
    }
  },
  {
    name: "build_drama_workflow",
    description: "Build a complete short-drama workflow in one call: style text, character/scene image assets, one image node and one video node per shot, all connected and auto-selected to available models. Use this instead of writing only text/script nodes for drama production.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        style: { type: "string", description: "Visual style and global art direction text" },
        aspect_ratio: { type: "string", description: "Default aspect ratio (default 9:16)" },
        duration_seconds: { type: "number", description: "Default video duration per shot (default 5)" },
        characters: {
          type: "array",
          description: "[{name, description?, prompt?}] → one character image node each",
          items: { type: "object" }
        },
        scenes: {
          type: "array",
          description: "[{name, description?, prompt?}] → one scene concept image node each",
          items: { type: "object" }
        },
        shots: {
          type: "array",
          description: "[{id?, title?, prompt, imagePrompt?, videoPrompt?, durationSeconds?, aspectRatio?}] → one image + one video node each",
          items: { type: "object" }
        },
        run: { type: "boolean", description: "true also submits all media nodes for generation (costs quota)" }
      },
      required: ["canvas_id", "shots"]
    }
  },
  {
    name: "export_workflow",
    description: "Read a canvas back as an apply_workflow payload.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" }
      },
      required: ["canvas_id"]
    }
  },
  // --- 媒体与额度（画布自己的目录与账户读数）---
  {
    name: "list_canvas_models",
    description: "Models the canvas itself can run (kind/operations/available).",
    inputSchema: {
      type: "object",
      properties: { kind: { type: "string", description: "Filter: image / video / text / audio" } }
    }
  },
  {
    name: "get_account_quota",
    description: "Canvas account quota/plan readout. Read-only.",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "cancel_task",
    description: "Cancel a running canvas task.",
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string", description: "Task id from run_generation" } },
      required: ["task_id"]
    }
  },
  {
    name: "get_sync_status",
    description: "Canvas sync status for one canvas.",
    inputSchema: {
      type: "object",
      properties: { canvas_id: { type: "string", description: "Canvas project ID" } },
      required: ["canvas_id"]
    }
  },
  {
    name: "share_canvas",
    description: "Create or revoke a canvas share link. External action — confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        revoke: { type: "boolean", description: "true disables the existing share" },
        expires_in_days: { type: "number", description: "Optional expiry in days" }
      },
      required: ["canvas_id"]
    }
  },
  {
    name: "list_workspace_units",
    description: "Units inside one workspace project.",
    inputSchema: {
      type: "object",
      properties: { project_id: { type: "string", description: "Workspace project id" } },
      required: ["project_id"]
    }
  },
  {
    name: "list_workspace_projects",
    description: "List the workspace-level projects (GET /api/projects) — the container a canvas can belong to, distinct from the canvas list itself.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        page_size: { type: "number", description: "Items per page (default 50)" }
      }
    }
  },
  {
    name: "get_task",
    description: "Read one generation task by ID: status, progress and result URL. Use it to continue polling after run_generation times out.",
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "Task ID returned by run_generation" }
      },
      required: ["task_id"]
    }
  },
  // --- 技能库---
  {
    name: "list_skills",
    description: "Browse the canvas skill library.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        page_size: { type: "number", description: "Items per page (default 20, max 80)" },
        scope: {
          type: "string",
          enum: ["public", "mine", "created", "favorites"],
          description: "Whose skills: public catalogue (default), added to my library, created by me, or favourited"
        },
        tag: {
          type: "string",
          enum: ["drama", "ecommerce", "creative", "social", "others"],
          description: "Category filter. Any other value is silently dropped by the canvas, not an error"
        },
        sort: { type: "string", enum: ["popular", "new", "updated"], description: "Sort order (default popular)" },
        search: { type: "string", description: "Free-text search over name and description" }
      }
    }
  },
  {
    name: "get_skill",
    description: "Read one skill: metadata plus its SKILL.md instructions, which is the actual procedure the agent should follow. Long instructions are truncated and flagged; fetch the rest with read_skill_file.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills (the database key, not the readable folder name)" },
        max_chars: { type: "number", description: "Instruction characters to return (default 20000, 0 = whole file)" }
      },
      required: ["skill_id"]
    }
  },
  {
    name: "list_skill_files",
    description: "List the files inside one skill package: SKILL.md, its reference cards under cards/, and any assets. Use it before read_skill_file when you do not know the path.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills" }
      },
      required: ["skill_id"]
    }
  },
  {
    name: "read_skill_file",
    description: "Read one text file from a skill package, for example SKILL.md or cards/shot-grammar.md. Binary files come back as metadata only.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills" },
        path: { type: "string", description: "Package-relative path, e.g. SKILL.md or cards/example.md" }
      },
      required: ["skill_id", "path"]
    }
  },
  {
    name: "search_skill_files",
    description: "Search inside one skill package.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills" },
        query: { type: "string", description: "Search text, 1-120 characters" }
      },
      required: ["skill_id", "query"]
    }
  },
  {
    name: "list_added_skills",
    description: "Skills the user already added.",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "set_skill_added",
    description: "Add a skill to the account library or remove it. Adding changes what the user sees in the canvas, so ask before calling it unless the user already said to.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills" },
        added: { type: "boolean", description: "true to add (default), false to remove" }
      },
      required: ["skill_id"]
    }
  },
  {
    name: "list_skill_presets",
    description: "List scene presets: a plain-language task (e.g. a 15-second product film) mapped to the skill IDs that cover it, with a rationale. Good first call when the user describes a goal instead of naming a skill.",
    inputSchema: { type: "object", properties: {} }
  }
];
var MCP_TOOL_GROUPS = {
  list_canvas_projects: "projects",
  get_canvas_project: "projects",
  create_canvas_project: "projects",
  delete_canvas_project: "projects",
  add_node: "nodes",
  update_node: "nodes",
  delete_node: "nodes",
  list_node_types: "nodes",
  get_node_schema: "nodes",
  connect_nodes: "connections",
  delete_connection: "connections",
  list_connections: "connections",
  run_generation: "generation",
  list_assets: "generation",
  cancel_task: "generation",
  get_canvas_state: "preview",
  list_canvas_models: "media",
  get_account_quota: "media",
  share_canvas: "projects",
  get_sync_status: "projects",
  focus_canvas_node: "preview",
  click_canvas: "preview",
  canvas_page_snapshot: "preview",
  wait_for_ui: "preview",
  scroll_canvas: "preview",
  canvas_keyboard: "preview",
  get_canvas_snapshot: "preview",
  duplicate_node: "nodes",
  run_nodes: "automation",
  wait_for_task: "automation",
  apply_operations: "batch",
  apply_workflow: "batch",
  build_drama_workflow: "batch",
  export_workflow: "batch",
  list_workspace_projects: "workspace",
  list_workspace_units: "workspace",
  get_task: "workspace",
  list_skills: "skills",
  get_skill: "skills",
  list_skill_files: "skills",
  read_skill_file: "skills",
  search_skill_files: "skills",
  list_added_skills: "skills",
  set_skill_added: "skills",
  list_skill_presets: "skills"
};

// server/src/agent/agent-activity-hub.ts
var BUFFER_LIMIT = 24;
var sequence = 0;
var activeCalls = 0;
var lastActivityAt = 0;
var buffer = [];
var listeners = /* @__PURE__ */ new Set();
var commandListeners = /* @__PURE__ */ new Set();
function trimmed(value) {
  if (typeof value !== "string") return void 0;
  const text2 = value.trim();
  return text2.length > 0 ? text2 : void 0;
}
function activityTargetOf(args) {
  const source = args && typeof args === "object" ? args : {};
  let nodeId = trimmed(source.node_id) ?? trimmed(source.to_node_id) ?? trimmed(source.from_node_id);
  if (!nodeId && Array.isArray(source.node_ids)) {
    const first = source.node_ids.map(trimmed).find(Boolean);
    if (first) nodeId = first;
  }
  if (!nodeId && Array.isArray(source.operations)) {
    const op = source.operations.find(
      (item) => item && typeof item === "object" && typeof item.id === "string" && (item.type === "create_node" || item.type === "patch_node" || item.type === "remove_node")
    );
    nodeId = trimmed(op?.id);
  }
  return {
    canvasId: trimmed(source.canvas_id),
    nodeId,
    title: trimmed(source.title)
  };
}
function publishAgentActivity(input) {
  sequence += 1;
  const event = {
    id: sequence,
    at: Date.now(),
    tool: input.tool,
    phase: input.phase,
    ...input.canvasId ? { canvasId: input.canvasId } : {},
    ...input.nodeId ? { nodeId: input.nodeId } : {},
    ...input.title ? { title: input.title } : {},
    ...input.phase === "settle" ? { ok: input.ok !== false } : {},
    ...input.error ? { error: input.error } : {}
  };
  if (event.phase === "start") activeCalls += 1;
  else activeCalls = Math.max(0, activeCalls - 1);
  lastActivityAt = event.at;
  buffer.push(event);
  if (buffer.length > BUFFER_LIMIT) buffer.splice(0, buffer.length - BUFFER_LIMIT);
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
    }
  }
  return event;
}
function activitySummary(sinceMs = 10 * 60 * 1e3) {
  const since = Date.now() - sinceMs;
  const settles = buffer.filter((event) => event.phase === "settle" && event.at >= since);
  const toolCounts = /* @__PURE__ */ new Map();
  const canvasNodes = /* @__PURE__ */ new Map();
  const nodes = [];
  const seen = /* @__PURE__ */ new Set();
  let ok2 = 0;
  let failed = 0;
  for (const event of settles) {
    toolCounts.set(event.tool, (toolCounts.get(event.tool) ?? 0) + 1);
    if (event.ok === false) failed += 1;
    else ok2 += 1;
    if (event.canvasId) {
      const set = canvasNodes.get(event.canvasId) ?? /* @__PURE__ */ new Set();
      if (event.nodeId) set.add(event.nodeId);
      canvasNodes.set(event.canvasId, set);
    }
    if (event.nodeId && !seen.has(event.nodeId)) {
      seen.add(event.nodeId);
      nodes.push({
        nodeId: event.nodeId,
        ...event.title ? { title: event.title } : {},
        ...event.canvasId ? { canvasId: event.canvasId } : {},
        tool: event.tool,
        at: event.at
      });
    }
  }
  return {
    since,
    total: settles.length,
    ok: ok2,
    failed,
    byTool: [...toolCounts.entries()].map(([tool, count]) => ({ tool, count })).sort((a, b) => b.count - a.count),
    canvases: [...canvasNodes.entries()].map(([canvasId, set]) => ({ canvasId, nodes: set.size })),
    nodes: nodes.slice(-24),
    lastAt: settles.length > 0 ? settles[settles.length - 1].at : null
  };
}
function agentIsActive(recentMs = 2500) {
  return activeCalls > 0 || lastActivityAt > 0 && Date.now() - lastActivityAt < recentMs;
}
function agentActivityBacklog() {
  return buffer.slice();
}
function subscribeAgentActivity(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function publishCanvasCommand(command) {
  sequence += 1;
  const frame = { type: "command", id: sequence, at: Date.now(), command };
  for (const listener of commandListeners) {
    try {
      listener(frame);
    } catch {
    }
  }
  return frame;
}
function subscribeCanvasCommands(listener) {
  commandListeners.add(listener);
  return () => {
    commandListeners.delete(listener);
  };
}
var pendingCommandResults = /* @__PURE__ */ new Map();
function publishCanvasCommandAndWait(command, timeoutMs = 5e3) {
  if (canvasPageViewerCount() === 0) {
    return Promise.resolve({ ok: false, error: "no-viewer" });
  }
  const frame = publishCanvasCommand(command);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingCommandResults.delete(frame.id);
      resolve({ ok: false, error: "timeout" });
    }, timeoutMs);
    pendingCommandResults.set(frame.id, {
      timer,
      resolve: (result) => resolve({ ok: true, result })
    });
  });
}
function resolveCanvasCommandResult(id, result) {
  const pending = pendingCommandResults.get(id);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingCommandResults.delete(id);
  pending.resolve(result);
  return true;
}
function canvasPageViewerCount() {
  return listeners.size;
}

// server/src/canvas/canvas-open-target.ts
var target = null;
function setOpenTarget(canvasId) {
  if (typeof canvasId !== "string") return;
  const trimmed2 = canvasId.trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(trimmed2)) return;
  target = trimmed2;
}
function openTarget() {
  return target;
}
function clearOpenTarget() {
  target = null;
}
function canvasPathFor(canvasId) {
  return canvasId ? `/canvas/${canvasId}` : "/";
}

// server/src/protocol/tools/shared/canvas-api.ts
import fs4 from "node:fs";
import http2 from "node:http";
var SKILL_API_PORT = { request: rawCanvasApi };
function jsonResult(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}
function errorResult(message) {
  return { isError: true, content: [{ type: "text", text: message }] };
}
function canvasUrl(canvasId) {
  void canvasId;
  return `${publicOrigin()}/__canvas/open`;
}
function withCanvasUrl(result, canvasId) {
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
async function callCanvasApi(method, pathname, body) {
  if (!SESSION_TOKEN) {
    return errorResult("No active session. Please open the canvas in a browser and log in first. The session is captured automatically after login.");
  }
  if (!goPort) return errorResult("The canvas backend is not ready yet. Try again in a moment.");
  if (!SESSION_TOKEN) {
    return errorResult("No active session. Please open the canvas in a browser and log in first. The session is captured automatically after login.");
  }
  return new Promise((resolve) => {
    const req = http2.request(
      {
        hostname: "127.0.0.1",
        port: goPort,
        path: pathname,
        method,
        headers: {
          "Content-Type": "application/json",
          Cookie: `open_ai_canvas_session=${SESSION_TOKEN}`
        }
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => data += chunk);
        res.on("end", () => {
          if (res.statusCode === 401) {
            setSessionToken(null);
            try {
              fs4.unlinkSync(SESSION_FILE);
            } catch {
            }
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
async function rawCanvasApi(method, pathname, body) {
  if (!SESSION_TOKEN) return { status: 401, body: { code: "canvas-login-required" } };
  if (!goPort) {
    return { status: 503, body: { code: "canvas-unreachable", message: "canvas backend is starting" } };
  }
  return new Promise((resolve) => {
    const req = http2.request(
      {
        hostname: "127.0.0.1",
        port: goPort,
        path: pathname,
        method,
        headers: { "Content-Type": "application/json", Cookie: `open_ai_canvas_session=${SESSION_TOKEN}` }
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => data += chunk);
        res.on("end", () => {
          if (res.statusCode === 401) {
            setSessionToken(null);
            try {
              fs4.unlinkSync(SESSION_FILE);
            } catch {
            }
            resolve({ status: 401, body: { code: "canvas-login-required" } });
            return;
          }
          let parsed;
          try {
            parsed = data ? JSON.parse(data) : {};
          } catch {
            parsed = { raw: data };
          }
          resolve({ status: res.statusCode || 500, body: parsed });
        });
      }
    );
    req.on("error", (err) => resolve({ status: 502, body: { code: "canvas-unreachable", message: err.message } }));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}
async function runtimeNodeTypes() {
  const { status, body } = await rawCanvasApi("GET", "/api/agent/capabilities");
  if (status !== 200) return null;
  const types = body?.nodeTypes;
  if (!Array.isArray(types)) return null;
  return types.filter((name) => typeof name === "string" && name);
}
async function bridgeAdminChannels(method, channelId, payload) {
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
async function bridgeAdminChannelModels(method, channelId, modelId, payload) {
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
async function readCanvasModelCatalog() {
  return rawCanvasApi("GET", "/api/model-catalog");
}
async function applyCanvasOperations(canvasId, operations, baseRevision) {
  const body = { operations };
  if (baseRevision !== void 0) body.baseRevision = baseRevision;
  body.mutationId = crypto.randomUUID();
  return callCanvasApi("PATCH", `/api/canvas-projects/${canvasId}/operations`, body);
}
async function fetchCanvasDocument(canvasId) {
  const result = await callCanvasApi("GET", `/api/canvas-projects/${canvasId}`);
  if (result.isError) return result;
  try {
    const parsed = JSON.parse(result.content[0].text);
    return parsed;
  } catch {
    return errorResult("Failed to parse canvas project response.");
  }
}
function inferGenerationMode(nodeType) {
  switch (nodeType) {
    case "image":
      return "image";
    case "text":
      return "text";
    case "video":
      return "video";
    case "audio":
      return "audio";
    default:
      return "image";
  }
}

// server/src/canvas/canvas-document.ts
function canvasGraphOf(parsed) {
  const project = parsed?.data?.project ?? parsed?.project ?? parsed ?? {};
  const graph = project?.payload && typeof project.payload === "object" ? project.payload : project;
  return { project, graph };
}
function canvasRevisionOf(parsed) {
  const { project, graph } = canvasGraphOf(parsed);
  return graph?.revision ?? project?.revision ?? null;
}

// server/src/canvas/canvas-node-contract.ts
function normalizeNodeMetadata(type, metadata) {
  const md = { ...metadata ?? {} };
  const text2 = typeof md.content === "string" && md.content.length > 0 ? md.content : typeof md.text === "string" && md.text.length > 0 ? md.text : void 0;
  if (type === "script") {
    if (text2 !== void 0 && !md.composerContent) md.composerContent = text2;
  } else if (type === "text" || type === "markdown" || type === "html" || type === "svg") {
    if (text2 !== void 0 && !md.content) md.content = text2;
    if (text2 !== void 0 && !md.prompt) md.prompt = text2;
  } else if (text2 !== void 0 && !md.prompt) {
    md.prompt = text2;
  }
  return md;
}
var BUILTIN_NODE_TYPES = [
  "image",
  "text",
  "drawing",
  "script",
  "skill",
  "config",
  "video",
  "audio",
  "frame",
  "markdown",
  "svg",
  "html",
  "panorama",
  "compare",
  "chart",
  "colorgrade",
  "media-conversion",
  "batch-table"
];
var NODE_SCHEMAS = {
  image: { fields: ["content", "storageKey", "prompt", "model", "parameters", "generationTaskId"], description: "Image generation node." },
  text: { fields: ["content", "prompt", "model"], description: "Text generation node." },
  config: { fields: ["model", "parameters", "provider"], description: "Generation configuration node. Connect to image/text/video nodes to set their model." },
  video: { fields: ["content", "storageKey", "prompt", "model", "referenceImages"], description: "Video generation node." },
  audio: { fields: ["content", "storageKey", "prompt", "model"], description: "Audio generation node." },
  // 实测（1.9.0 真实画布）：正文在 composerContent，分镜表在 storyboard，没有 content 字段。
  // 早先写成 shots/title，agent 照着写 content，节点建出来是空的。
  script: {
    fields: ["composerContent", "storyboard", "title", "status"],
    description: "Storyboard script node. Body text goes in metadata.composerContent; the shot table in metadata.storyboard."
  },
  frame: { fields: ["image", "duration"], description: "Timeline frame node." },
  markdown: { fields: ["content"], description: "Markdown text node." },
  svg: { fields: ["content"], description: "SVG vector node." },
  html: { fields: ["content"], description: "HTML embed node." },
  drawing: { fields: ["content", "storageKey"], description: "Drawing canvas node." },
  skill: { fields: ["skillId", "config"], description: "Skill node." },
  panorama: { fields: ["content", "storageKey"], description: "Panorama image node." },
  compare: { fields: ["images"], description: "Image comparison node." },
  chart: { fields: ["config", "data"], description: "Chart node." },
  colorgrade: { fields: ["lut", "intensity"], description: "Color grading node." },
  "media-conversion": { fields: ["format", "input"], description: "Media format conversion node." },
  "batch-table": { fields: ["rows", "columns"], description: "Batch processing table node." }
};
var LAYOUT_STEP_X = 520;
var LAYOUT_STEP_Y = 360;
function defaultNodeSize(type, metadata) {
  metadata = metadata || {};
  const ratioText = typeof metadata?.aspectRatio === "string" ? metadata.aspectRatio : typeof metadata?.size === "string" ? metadata.size : "";
  const match = /^(\d+(?:\.\d+)?)\s*[:x×]\s*(\d+(?:\.\d+)?)$/.exec(ratioText);
  const ratio = match ? Number(match[1]) / Number(match[2]) : 0;
  if (type === "image") {
    if (ratio > 0 && ratio < 1) return { width: 292.5, height: 520 };
    if (ratio > 1) return { width: 520, height: 292.5 };
    return { width: 360, height: 360 };
  }
  if (type === "video") {
    if (ratio > 0 && ratio < 1) return { width: 405, height: 720 };
    if (ratio > 1) return { width: 720, height: 405 };
    return { width: 420, height: 320 };
  }
  if (type === "audio") return { width: 360, height: 120 };
  if (type === "script") return { width: 420, height: 480 };
  if (type === "markdown") return { width: 460, height: 360 };
  if (type === "text") return { width: 360, height: 240 };
  return { width: 320, height: 240 };
}

// server/src/canvas/workflow-compiler.ts
import crypto3 from "node:crypto";

// server/src/payload/payload-source-resolution.ts
import fs6 from "node:fs";
import path5 from "node:path";

// server/src/payload/payload-download.ts
import fs5 from "node:fs";
import path4 from "node:path";
var CHUNK_STALL_MS = 3e4;
var TRANSFER_DEADLINE_MS = 20 * 6e4;
async function downloadChunk(url, file, start, end) {
  const expected = end - start + 1;
  let have = statSize(file);
  if (have === expected) return;
  if (have > expected) {
    fs5.rmSync(file, { force: true });
    have = 0;
  }
  let lastError;
  let stalled = false;
  for (let attempt = 1; attempt <= CHUNK_ATTEMPTS; attempt += 1) {
    let response;
    let sink;
    let stallTimer;
    const from = start + have;
    try {
      response = await httpRequest(url, {
        headers: { Range: `bytes=${from}-${end}`, Accept: "application/octet-stream" },
        timeout: 45e3
      });
      if (response.statusCode !== 206) {
        response.resume();
        throw new Error(`HTTP ${response.statusCode}（不支持分段或链接已失效）`);
      }
      sink = fs5.createWriteStream(file, { flags: have > 0 ? "a" : "w" });
      await new Promise((resolve, reject) => {
        const arm = () => {
          if (stallTimer) clearTimeout(stallTimer);
          stallTimer = setTimeout(() => {
            stalled = true;
            reject(new Error(`分片停滞 ${CHUNK_STALL_MS / 1e3}s（已落盘 ${statSize(file)}/${expected}）`));
          }, CHUNK_STALL_MS);
        };
        arm();
        sink.on("finish", resolve);
        sink.on("error", reject);
        response.on("data", arm);
        response.on("error", reject);
        response.on("aborted", () => reject(new Error("连接中断")));
        response.on("end", () => {
          if (sink) sink.end();
        });
        response.pipe(sink);
      });
      const written = statSize(file);
      if (written !== expected) throw new Error(`字节不足 ${written}/${expected}`);
      return;
    } catch (err) {
      lastError = err;
      if (sink && !sink.closed) sink.destroy();
      have = statSize(file);
      if (have > expected) {
        fs5.rmSync(file, { force: true });
        have = 0;
      }
      note(`分片 ${start}-${end} 失败：${err.message}（已落盘 ${have}/${expected}）`);
      STATE.retries += 1;
      if (stalled) throw new Error(`分片下载反复停滞，放弃分片模式：${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1e3 * attempt));
    } finally {
      if (stallTimer) clearTimeout(stallTimer);
      if (response) response.destroy();
    }
  }
  throw lastError;
}
async function mergeParts(archive, parts) {
  const sink = fs5.createWriteStream(archive);
  const finished = new Promise((resolve, reject) => {
    sink.on("finish", resolve);
    sink.on("error", reject);
  });
  try {
    for (const part of parts) {
      await new Promise((resolve, reject) => {
        const source = fs5.createReadStream(part);
        source.on("error", reject);
        source.on("end", resolve);
        source.pipe(sink, { end: false });
      });
    }
  } finally {
    sink.end();
  }
  await finished;
}
function downloadChunked(url, archive, size) {
  const chunk = Math.ceil(size / DOWNLOAD_CHUNKS);
  const ranges = [];
  for (let index = 0; index < DOWNLOAD_CHUNKS; index += 1) {
    const start = index * chunk;
    const end = Math.min(size - 1, start + chunk - 1);
    if (start <= end) ranges.push({ index, start, end });
  }
  STATE.totalBytes = size;
  setStage("downloading", "下载中", `正在下载 ${STATE.fileName}（${(size / 1048576).toFixed(0)} MB，${ranges.length} 片）`);
  STATE.chunks = ranges.map((range) => ({ index: range.index, received: statSize(partPath(archive, range.index)), expected: range.end - range.start + 1 }));
  const tick = setInterval(() => {
    let total = 0;
    for (const item of STATE.chunks) {
      item.received = statSize(partPath(archive, item.index));
      total += item.received;
    }
    STATE.receivedBytes = total;
  }, 300);
  let deadlineTimer;
  const deadline = new Promise((_resolve, reject) => {
    deadlineTimer = setTimeout(() => {
      const stuck = STATE.chunks.filter((item) => item.received < item.expected).map((item) => `#${item.index} ${item.received}/${item.expected}`);
      reject(new Error(`下载超过 ${Math.round(TRANSFER_DEADLINE_MS / 6e4)} 分钟未完成，卡在：${stuck.join("、") || "未知分片"}`));
    }, TRANSFER_DEADLINE_MS);
  });
  const settled = Promise.race(
    [
      Promise.all(ranges.map((range) => downloadChunk(url, partPath(archive, range.index), range.start, range.end))),
      deadline
    ]
  ).finally(() => {
    clearInterval(tick);
    clearTimeout(deadlineTimer);
  });
  return settled.then(async () => {
    STATE.receivedBytes = size;
    await mergeParts(
      archive,
      ranges.map((range) => partPath(archive, range.index))
    );
    for (const range of ranges) fs5.rmSync(partPath(archive, range.index), { force: true });
  });
}
async function downloadPayload(url, archive) {
  STATE.attempts += 1;
  setStage("connecting", "连接下载源", `正在查询 ${STATE.fileName || path4.basename(archive)} 的大小（第 ${STATE.attempts} 次）`);
  const size = await payloadSize(url);
  if (size > 0 && statSize(archive) === size) {
    note(`归档已在本地（${size} 字节），跳过下载`);
    STATE.receivedBytes = size;
    return;
  }
  if (process.env.CANVAS_DOWNLOAD_DEBUG) note(`载荷字节数 ${size}，分 ${DOWNLOAD_CHUNKS} 片`);
  if (size > 0) {
    try {
      await downloadChunked(url, archive, size);
      if (fs5.statSync(archive).size === size) return;
      throw new Error("分片下载长度不符");
    } catch (err) {
      note(`分片下载失败（${err.message}），改用单连接重试`);
    }
  }
  note("改用单连接下载");
  const existing = statSize(archive);
  const res = await httpRequest(
    url,
    existing > 0 ? { headers: { Range: `bytes=${existing}-` } } : {}
  );
  if (res.statusCode !== 200 && res.statusCode !== 206) {
    res.resume();
    throw new Error(`运行时载荷下载失败：HTTP ${res.statusCode}（${url}）`);
  }
  const offset = res.statusCode === 206 ? existing : 0;
  const out = fs5.createWriteStream(archive, { flags: offset > 0 ? "r+" : "w", start: offset });
  let lastActivity = Date.now();
  const watchdog = setInterval(() => {
    if (Date.now() - lastActivity > 6e4) res.destroy(new Error("下载停滞"));
  }, 5e3);
  res.on("data", () => {
    lastActivity = Date.now();
    if (size > 0) STATE.receivedBytes = Math.min(size, offset + res.bytesRead);
  });
  try {
    res.pipe(out);
    await new Promise((resolve, reject) => {
      out.on("finish", resolve);
      out.on("error", reject);
      res.on("error", reject);
      res.on("aborted", () => reject(new Error("连接中断")));
    });
  } finally {
    clearInterval(watchdog);
    res.destroy();
  }
}

// server/src/payload/payload-source-resolution.ts
var PREFERRED_BASE = null;
var PROVISION_DIR = null;
var AGENT_DIR = null;
var ASSET_CACHE = /* @__PURE__ */ new Map();
var NETWORK_FAILURE = /超时|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|EPIPE|socket hang up|TLS|停滞|连接中断/i;
function endpointOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
function readTextResponse(res, limit = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let text2 = "";
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(text2);
    };
    res.setEncoding("utf8");
    res.on("data", (chunk) => {
      text2 += chunk;
      if (text2.length > limit) {
        res.destroy();
        finish();
      }
    });
    res.on("end", finish);
    res.on("close", finish);
    res.on("error", reject);
    res.on("aborted", finish);
  });
}
async function resolveAssetUrl(fileName) {
  if (ASSET_CACHE.has(fileName)) return ASSET_CACHE.get(fileName);
  let resolved = null;
  const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/releases/tags/${RELEASE_TAG}`;
  try {
    const res = await httpRequest(apiUrl, {
      headers: { Accept: "application/vnd.github+json" },
      timeout: 12e3
    });
    if (res.statusCode === 200) {
      const payload = JSON.parse(await readTextResponse(res));
      const asset = (payload.assets || []).find((item) => item?.name === fileName);
      if (asset?.id) {
        resolved = `https://api.github.com/repos/${GITHUB_REPO}/releases/assets/${asset.id}`;
      } else {
        note(`Release ${RELEASE_TAG} 中没有 ${fileName}`);
      }
    } else {
      res.destroy();
      note(`解析下载地址失败：HTTP ${res.statusCode}`);
    }
  } catch (err) {
    note(`解析下载地址失败：${err.message}`);
  }
  ASSET_CACHE.set(fileName, resolved);
  return resolved;
}
function mirrorPrefixes() {
  const raw = process.env.CANVAS_PAYLOAD_MIRRORS;
  if (raw === void 0) return DEFAULT_MIRROR_PREFIXES;
  const text2 = raw.trim();
  if (!text2 || /^(none|off|0|false)$/i.test(text2)) return [];
  return text2.split(",").map((item) => item.trim()).filter(Boolean).map((item) => item.endsWith("/") ? item : `${item}/`);
}
function localPayloadDirs() {
  const dirs = [];
  const explicit = (process.env.CANVAS_PAYLOAD_DIR || "").trim();
  if (explicit) dirs.push(explicit);
  dirs.push(path5.join(DATA_DIR, "payload"));
  dirs.push(path5.join(BUNDLED_DIR, "payload"));
  return dirs;
}
function findLocalFile(fileName) {
  for (const dir of localPayloadDirs()) {
    const file = path5.join(dir, fileName);
    if (statSize(file) > 0) return file;
  }
  return null;
}
function payloadBases(preferred) {
  const bases = [];
  const push = (base) => {
    const clean = String(base || "").replace(/\/+$/, "");
    if (clean && !bases.includes(clean)) bases.push(clean);
  };
  push(preferred);
  for (const prefix of mirrorPrefixes()) push(`${prefix}${PAYLOAD_BASE_URL}`);
  push(PAYLOAD_BASE_URL);
  return bases;
}
function apiFallbackAllowed() {
  return !process.env.CANVAS_PAYLOAD_BASE_URL;
}
function probeFirst(urls, { timeout = 12e3 } = {}) {
  return new Promise((resolve, reject) => {
    if (!urls.length) {
      reject(new Error("没有可用的来源"));
      return;
    }
    let pending = urls.length;
    let lastError = null;
    let settled = false;
    const fail2 = (url) => (err) => {
      if (settled) return;
      lastError = new Error(`${endpointOf(url)}：${err.message}`);
      pending -= 1;
      if (pending === 0) reject(lastError);
    };
    for (const url of urls) {
      httpRequest(url, { headers: { Accept: "application/vnd.github+json" }, timeout }).then(async (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          throw new Error(`HTTP ${res.statusCode}`);
        }
        const text2 = await readTextResponse(res);
        if (settled) return;
        settled = true;
        resolve({ url, text: text2 });
      }).catch(fail2(url));
    }
  });
}
function candidateUrls(fileName) {
  return payloadBases(PREFERRED_BASE).map((base) => `${base}/${fileName}`);
}
function describeFailure(err) {
  const text2 = err?.message || String(err);
  if (!NETWORK_FAILURE.test(text2)) return err instanceof Error ? err : new Error(text2);
  const prefixes = mirrorPrefixes();
  const tried = prefixes.length ? `镜像（${prefixes.map((prefix) => endpointOf(prefix)).join("、")}）与 ${endpointOf(PAYLOAD_BASE_URL)}` : endpointOf(PAYLOAD_BASE_URL);
  const wrapped = new Error(
    `${text2}
已尝试的来源都不可用：${tried}。以下任一方式可以继续：
  1. 点「重试」——下载支持续传，已落盘的字节不会丢；
  2. 把载荷文件放到 ${localPayloadDirs()[0]}（本地构建/离线搬运，放好后点「重试」）；
  3. 设置 CANVAS_PAYLOAD_MIRRORS 指向你自己的镜像前缀。`
  );
  wrapped.cause = err;
  return wrapped;
}
var SHA256_RE = /^[a-f0-9]{64}$/;
var manifestPromise = null;
function codedError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}
function unsupportedPlatformError() {
  const published = supportedPlatforms();
  const upstream = MANIFEST.upstream?.tag ? `（对应上游 ${MANIFEST.upstream.tag}）` : "";
  return codedError(
    "platform-unsupported",
    `当前平台 ${PLATFORM} 暂无可用运行时载荷${upstream}。已发布：${published.join(", ")}。这不是安装出错，是该平台还没构建：请在已发布平台上使用，或设置 CANVAS_PAYLOAD_MANIFEST 指向自建清单。`
  );
}
async function fetchManifestText() {
  const override = (process.env.CANVAS_PAYLOAD_MANIFEST || "").trim();
  if (override) {
    const local = !/^https?:\/\//i.test(override);
    try {
      const text2 = local ? fs6.readFileSync(override, "utf8") : await readTextResponse(await httpRequest(override, { timeout: 2e4 }));
      note(`清单来自 CANVAS_PAYLOAD_MANIFEST：${override}`);
      return { text: text2, url: override };
    } catch (err) {
      const wrapped2 = describeFailure(err);
      wrapped2.code = "payload-manifest-unreadable";
      wrapped2.message = `CANVAS_PAYLOAD_MANIFEST 不可读（${override}）：${err.message}`;
      throw wrapped2;
    }
  }
  const localManifest = findLocalFile(MANIFEST_ASSET);
  if (localManifest) {
    note(`清单来自本地目录：${localManifest}`);
    return { text: fs6.readFileSync(localManifest, "utf8"), url: localManifest };
  }
  const candidates = candidateUrls(MANIFEST_ASSET);
  note(`清单来源 ${candidates.length} 个（并发探测）：${candidates.map(endpointOf).join("、")}`);
  let lastError;
  try {
    const { url, text: text2 } = await probeFirst(candidates);
    STATE.endpoint = endpointOf(url);
    PREFERRED_BASE = url.slice(0, -(MANIFEST_ASSET.length + 1));
    note(`清单来自 ${STATE.endpoint}`);
    return { text: text2, url };
  } catch (err) {
    lastError = err;
    note(`清单探测全部失败：${err.message}`);
  }
  const asset = apiFallbackAllowed() ? await resolveAssetUrl(MANIFEST_ASSET) : null;
  if (asset) {
    try {
      const res = await httpRequest(asset, {
        headers: { Accept: "application/vnd.github+json" },
        timeout: 2e4
      });
      if (res.statusCode !== 200) {
        res.resume();
        throw new Error(`HTTP ${res.statusCode}`);
      }
      STATE.endpoint = "api.github.com";
      note("清单来自 api.github.com 资产地址");
      return { text: await readTextResponse(res), url: asset };
    } catch (err) {
      lastError = err;
      note(`API 资产地址不可用：${err.message}`);
    }
  }
  const wrapped = describeFailure(lastError ?? new Error("没有可用的清单来源"));
  wrapped.code = "payload-unreachable";
  throw wrapped;
}
function parseManifest(text2) {
  let data;
  try {
    data = JSON.parse(text2);
  } catch {
    throw codedError("payload-manifest-invalid", "发布清单不是合法 JSON");
  }
  if (data?.schemaVersion !== 1) {
    throw codedError("payload-manifest-invalid", `发布清单 schemaVersion 应为 1，实际 ${data?.schemaVersion}`);
  }
  const payloadVersion = String(data.payloadVersion ?? "");
  if (!/^[0-9A-Za-z._-]{1,32}$/.test(payloadVersion)) {
    throw codedError("payload-manifest-invalid", `发布清单 payloadVersion 非法：${payloadVersion || "（空）"}`);
  }
  const platforms = {};
  for (const [platform, entry] of Object.entries(data.platforms ?? {})) {
    if (!TARGET_PLATFORMS.includes(platform)) {
      note(`清单里的平台 ${platform} 不在申报集合内，忽略`);
      continue;
    }
    const read = (kind, required) => {
      const spec = entry?.[kind];
      if (!spec) {
        if (required) throw codedError("payload-manifest-invalid", `${platform} 缺少 ${kind} 条目`);
        return null;
      }
      const file = String(spec.file ?? "");
      const sha256 = String(spec.sha256 ?? "");
      if (!file || file.includes("/") || file.includes("\\")) {
        throw codedError("payload-manifest-invalid", `${platform}.${kind}.file 必须是纯文件名：${file}`);
      }
      if (!SHA256_RE.test(sha256)) {
        throw codedError("payload-manifest-invalid", `${platform}.${kind}.sha256 不是 64 位小写十六进制`);
      }
      return { file, sha256, bytes: Number(spec.bytes) || 0 };
    };
    platforms[platform] = { payload: read("payload", true), agent: read("agent", false) };
  }
  return { payloadVersion, upstream: data.upstream ?? null, platforms, source: MANIFEST.source };
}
function applyManifest(parsed, source) {
  MANIFEST.payloadVersion = parsed.payloadVersion;
  MANIFEST.upstream = parsed.upstream ?? null;
  MANIFEST.platforms = parsed.platforms;
  MANIFEST.source = source;
  PROVISION_DIR = path5.join(DATA_DIR, "runtime", parsed.payloadVersion);
  AGENT_DIR = path5.join(DATA_DIR, "runtime", `agent-${parsed.payloadVersion}`);
  return MANIFEST;
}
async function peekManifest() {
  const { text: text2, url } = await fetchManifestText();
  const parsed = parseManifest(text2);
  return { ...parsed, source: endpointOf(url) };
}
async function loadManifest() {
  if (manifestPromise) return manifestPromise;
  manifestPromise = (async () => {
    const parsed = await peekManifest();
    applyManifest(parsed, parsed.source);
    const upstream = MANIFEST.upstream?.tag ? `，上游 ${MANIFEST.upstream.tag}` : "";
    note(`发布清单 ${MANIFEST.payloadVersion}${upstream}，平台 ${Object.keys(MANIFEST.platforms).join(", ")}`);
    return MANIFEST;
  })();
  try {
    return await manifestPromise;
  } catch (err) {
    manifestPromise = null;
    throw err;
  }
}
async function downloadFromCandidates(candidates, archive) {
  let lastError;
  for (const [index, candidate] of candidates.entries()) {
    STATE.endpoint = endpointOf(candidate);
    note(`下载来源 ${index + 1}/${candidates.length}：${STATE.endpoint}`);
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        await downloadPayload(candidate, archive);
        return void 0;
      } catch (err) {
        lastError = err;
        STATE.retries += 1;
        note(`下载中断（${err.message}），第 ${attempt}/2 次`);
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1e3 * attempt));
      }
    }
  }
  return lastError ?? new Error("没有可用的下载来源");
}

// server/src/canvas/canvas-auto-layout.ts
var DEFAULT_GAP = 24;
function nodeRect(node) {
  const fallback = defaultNodeSize(node?.type, node?.metadata);
  const width = Number(node?.width);
  const height = Number(node?.height);
  return {
    x: Number.isFinite(Number(node?.position?.x)) ? Number(node.position.x) : 0,
    y: Number.isFinite(Number(node?.position?.y)) ? Number(node.position.y) : 0,
    width: Number.isFinite(width) && width > 0 ? width : fallback.width,
    height: Number.isFinite(height) && height > 0 ? height : fallback.height
  };
}
function rectsOverlap(a, b, gap = DEFAULT_GAP) {
  return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x && a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
}
function findFreePosition(preferred, size, occupied, gap = DEFAULT_GAP) {
  const stepX = Math.max(120, Math.round(size.width + gap));
  const stepY = Math.max(120, Math.round(size.height + gap));
  const startX = Number.isFinite(preferred.x) ? preferred.x : 0;
  const startY = Number.isFinite(preferred.y) ? preferred.y : 0;
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 40; row += 1) {
      const candidate = { x: startX + col * stepX, y: startY + row * stepY };
      const rect = { ...candidate, ...size };
      if (!occupied.some((other) => rectsOverlap(rect, other, gap))) return candidate;
    }
  }
  return { x: startX, y: startY + 40 * stepY };
}
function occupiedRects(nodes) {
  return nodes.map((node) => nodeRect(node));
}
function nextFreePosition(nodes, size, gap = DEFAULT_GAP) {
  const occupied = occupiedRects(nodes);
  if (occupied.length === 0) return { x: 0, y: 0 };
  const maxRight = Math.max(...occupied.map((rect) => rect.x + rect.width));
  const top = Math.min(...occupied.map((rect) => rect.y));
  return findFreePosition({ x: maxRight + gap * 2, y: top }, size, occupied, gap);
}
function resolveOverlaps(nodes) {
  const occupied = [];
  const moved = [];
  for (const node of nodes) {
    const rect = nodeRect(node);
    if (occupied.some((other) => rectsOverlap(rect, other))) {
      const position = findFreePosition({ x: rect.x, y: rect.y }, { width: rect.width, height: rect.height }, occupied);
      const next = { ...rect, ...position };
      moved.push({ id: String(node.id), position });
      occupied.push(next);
    } else {
      occupied.push(rect);
    }
  }
  return moved;
}

// server/src/canvas/workflow-compiler.ts
var LAST_WORKFLOW = null;
function setLastWorkflow(value) {
  LAST_WORKFLOW = value;
}
function compileWorkflow(workflow, existing) {
  const nodes = Array.isArray(workflow?.nodes) ? workflow.nodes : [];
  if (nodes.length === 0) throw codedError("workflow-empty", "workflow.nodes 不能为空");
  const byKey = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    const key = String(node?.key ?? "");
    if (!key) throw codedError("workflow-invalid-node", "每个节点都需要 key（用于连线与幂等）");
    if (byKey.has(key)) throw codedError("workflow-invalid-node", `节点 key 重复：${key}`);
    if (!BUILTIN_NODE_TYPES.includes(node.type)) {
      throw codedError(
        "unknown_node_type",
        `unknown_node_type: ${node.type}（内置类型：${BUILTIN_NODE_TYPES.join(", ")}；插件节点请先用 add_node 确认）`
      );
    }
    byKey.set(key, node);
  }
  const parents = new Map(
    nodes.map((node) => [node.key, [...node.depends_on ?? []]])
  );
  for (const edge of workflow?.edges ?? []) {
    if (!byKey.has(edge?.from) || !byKey.has(edge?.to)) {
      throw codedError("workflow-invalid-edge", `连线引用了不存在的节点：${edge?.from} → ${edge?.to}`);
    }
    if (edge.to === edge.from) throw codedError("workflow-cycle", "节点不能连自己");
    parents.get(edge.to).push(edge.from);
  }
  const depth = /* @__PURE__ */ new Map();
  const visiting = /* @__PURE__ */ new Set();
  const depthOf = (key) => {
    if (depth.has(key)) return depth.get(key);
    if (visiting.has(key)) throw codedError("workflow-cycle", `依赖成环：${[...visiting, key].join(" → ")}`);
    visiting.add(key);
    let value = 0;
    for (const parent of parents.get(key) ?? []) value = Math.max(value, depthOf(parent) + 1);
    visiting.delete(key);
    depth.set(key, value);
    return value;
  };
  const existingNodes = Array.isArray(existing?.nodes) ? existing.nodes : [];
  const priorByKey = new Map(
    existingNodes.filter((node) => node?.metadata?.__key).map((node) => [node.metadata.__key, node])
  );
  const priorEdges = new Set(
    (existing?.connections ?? []).map((conn) => `${conn.fromNodeId}->${conn.toNodeId}`)
  );
  const rows = /* @__PURE__ */ new Map();
  const operations = [];
  const mapping = {};
  const workflowKeys = new Set(nodes.map((node) => String(node.key)));
  const occupied = occupiedRects(
    existingNodes.filter((node) => !workflowKeys.has(String(node?.metadata?.__key ?? "")))
  );
  for (const node of nodes) {
    const column = depthOf(node.key);
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    const metadata = { ...normalizeNodeMetadata(node.type, node.metadata), __key: node.key };
    const prior = priorByKey.get(node.key);
    const fallbackSize = defaultNodeSize(node.type, metadata);
    const size = {
      width: Number.isFinite(Number(node.width)) ? Number(node.width) : Number.isFinite(Number(prior?.width)) && Number(prior.width) > 0 ? Number(prior.width) : fallbackSize.width,
      height: Number.isFinite(Number(node.height)) ? Number(node.height) : Number.isFinite(Number(prior?.height)) && Number(prior.height) > 0 ? Number(prior.height) : fallbackSize.height
    };
    const explicit = node.position && typeof node.position === "object" ? node.position : null;
    const hasExplicit = Boolean(explicit && Number.isFinite(Number(explicit.x)) && Number.isFinite(Number(explicit.y)));
    const preferred = hasExplicit ? { x: Number(explicit.x), y: Number(explicit.y) } : { x: column * LAYOUT_STEP_X, y: row * LAYOUT_STEP_Y };
    const position = hasExplicit ? preferred : findFreePosition(preferred, size, occupied);
    occupied.push({ ...position, ...size });
    if (prior) {
      mapping[node.key] = prior.id;
      operations.push({
        type: "patch_node",
        id: prior.id,
        patch: { title: node.title ?? prior.title, position, metadata }
      });
      continue;
    }
    const id = crypto3.randomUUID();
    mapping[node.key] = id;
    operations.push({
      type: "create_node",
      id,
      node: {
        id,
        type: node.type,
        title: node.title || node.type,
        position,
        ...size,
        metadata
      }
    });
  }
  for (const edge of workflow?.edges ?? []) {
    const signature = `${mapping[edge.from]}->${mapping[edge.to]}`;
    if (priorEdges.has(signature)) continue;
    const id = crypto3.randomUUID();
    operations.push({
      type: "create_connection",
      id,
      connection: { id, fromNodeId: mapping[edge.from], toNodeId: mapping[edge.to] }
    });
  }
  return { operations, mapping, depth: Object.fromEntries(depth) };
}

// server/src/canvas/canvas-skill-library.ts
var SKILL_LIBRARY_TOOL_NAMES = [
  "list_skills",
  "get_skill",
  "list_skill_files",
  "read_skill_file",
  "search_skill_files",
  "list_added_skills",
  "set_skill_added",
  "list_skill_presets"
];
var MAX_PAGE_SIZE = 80;
var DEFAULT_INSTRUCTION_CHARS = 2e4;
function isSkillTool(name) {
  return SKILL_LIBRARY_TOOL_NAMES.includes(name);
}
function unwrap(body) {
  if (body && typeof body === "object" && "data" in body) return body.data;
  return body;
}
function failure(result) {
  const message = typeof result.body?.msg === "string" ? result.body.msg : "";
  if (result.status === 401 || result.body?.code === "canvas-login-required") {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: "No canvas session. Open the canvas in a browser and log in first — the plugin captures the session automatically. Skill library data belongs to that account."
        }
      ]
    };
  }
  if (result.status === 502 || result.body?.code === "canvas-unreachable") {
    return {
      isError: true,
      content: [{ type: "text", text: `Canvas backend is not reachable: ${message || "connection failed"}` }]
    };
  }
  if (result.status >= 400) {
    return {
      isError: true,
      content: [{ type: "text", text: `Canvas rejected the request (HTTP ${result.status}): ${message || "no message"}` }]
    };
  }
  return null;
}
function ok(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}
function projectSkill(item) {
  if (!item || typeof item !== "object") return item;
  return {
    skillId: item.skillId,
    name: item.skillName,
    description: item.description,
    tag: item.tag,
    version: item.version,
    versionId: item.versionId,
    fileCount: item.fileCount,
    totalBytes: item.totalBytes,
    likeCount: item.likeCount,
    addedCount: item.addedCount,
    isAdded: item.isAdded,
    isLike: item.isLike,
    isOwner: item.isOwner,
    isPrivate: item.isPrivate,
    markdownUrl: item.markdownUrl,
    libraryCategoryId: item.libraryCategoryId
  };
}
function positiveInt(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.floor(parsed);
}
function requireString(args, key) {
  const value = args?.[key];
  if (typeof value !== "string" || value.trim() === "") return null;
  return value.trim();
}
function skillPath(skillId, suffix = "") {
  return `/api/skills/${encodeURIComponent(skillId)}${suffix}`;
}
async function listSkills(port2, args) {
  const params = new URLSearchParams();
  params.set("page", String(positiveInt(args.page, 1)));
  params.set("pageSize", String(Math.min(positiveInt(args.page_size, 20), MAX_PAGE_SIZE)));
  if (typeof args.scope === "string" && args.scope) params.set("scope", args.scope);
  if (typeof args.sort === "string" && args.sort) params.set("sort", args.sort);
  if (typeof args.tag === "string" && args.tag) params.set("tag", args.tag);
  if (typeof args.search === "string" && args.search.trim()) params.set("search", args.search.trim());
  const result = await port2.request("GET", `/api/skills?${params.toString()}`);
  const failed = failure(result);
  if (failed) return failed;
  const data = unwrap(result.body) ?? {};
  const skills = Array.isArray(data.skills) ? data.skills.map(projectSkill) : [];
  return ok({
    skills,
    totalCount: data.totalCount,
    hasMore: data.hasMore,
    nextOffset: data.nextOffset,
    page: data.page,
    pageSize: data.pageSize,
    categories: data.categories,
    note: "List items carry metadata only. Call get_skill for the SKILL.md body, list_skill_files for the cards, and search_skill_files to look inside one package. An unknown tag is silently cleared by the canvas, so an empty result with an unusual tag means the filter was dropped."
  });
}
async function getSkill(port2, args) {
  const skillId = requireString(args, "skill_id");
  if (!skillId) {
    return { isError: true, content: [{ type: "text", text: "skill_id is required (take it from list_skills; it is not the readable folder name)." }] };
  }
  const result = await port2.request("GET", skillPath(skillId));
  const failed = failure(result);
  if (failed) return failed;
  const data = unwrap(result.body);
  if (!data || typeof data !== "object") {
    return { isError: true, content: [{ type: "text", text: `Skill ${skillId} came back empty.` }] };
  }
  let instruction = typeof data.instruction === "string" ? data.instruction : "";
  if (!instruction) {
    const body = await port2.request("GET", skillPath(skillId, `/file?path=${encodeURIComponent("SKILL.md")}`));
    if (!failure(body)) {
      const payload = unwrap(body.body) ?? {};
      const content = payload?.file?.content ?? payload?.content;
      if (typeof content === "string") instruction = content;
    }
  }
  const maxChars = Number.isFinite(Number(args.max_chars)) && Number(args.max_chars) >= 0 ? Math.floor(Number(args.max_chars)) : DEFAULT_INSTRUCTION_CHARS;
  const truncated = maxChars > 0 && instruction.length > maxChars;
  return ok({
    skillId: data.skillId,
    name: data.skillName,
    description: data.description,
    tag: data.tag,
    version: data.version,
    fileCount: data.fileCount,
    totalBytes: data.totalBytes,
    isAdded: data.isAdded,
    isLike: data.isLike,
    likeCount: data.likeCount,
    addedCount: data.addedCount,
    instruction: truncated ? instruction.slice(0, maxChars) : instruction,
    instructionChars: instruction.length,
    instructionTruncated: truncated,
    ...truncated ? {
      note: `Instruction truncated at ${maxChars} of ${instruction.length} characters. Call read_skill_file with path "SKILL.md" for the rest, and list_skill_files to see the cards.`
    } : {}
  });
}
async function listSkillFiles(port2, args) {
  const skillId = requireString(args, "skill_id");
  if (!skillId) return { isError: true, content: [{ type: "text", text: "skill_id is required." }] };
  const result = await port2.request("GET", skillPath(skillId, "/files"));
  const failed = failure(result);
  if (failed) return failed;
  const data = unwrap(result.body) ?? {};
  const files = Array.isArray(data.files) ? data.files : [];
  return ok({
    skillId,
    files,
    note: "Paths are package-relative; pass them verbatim to read_skill_file. SKILL.md is the entry point, cards/*.md are the reference cards."
  });
}
async function readSkillFile(port2, args) {
  const skillId = requireString(args, "skill_id");
  const filePath = requireString(args, "path");
  if (!skillId) return { isError: true, content: [{ type: "text", text: "skill_id is required." }] };
  if (!filePath) {
    return { isError: true, content: [{ type: "text", text: "path is required (package-relative, e.g. SKILL.md or cards/shot-grammar.md)." }] };
  }
  const result = await port2.request("GET", skillPath(skillId, `/file?path=${encodeURIComponent(filePath)}`));
  const failed = failure(result);
  if (failed) return failed;
  const data = unwrap(result.body) ?? {};
  const file = data.file ?? {};
  if (file.binary) {
    return ok({
      skillId,
      path: file.file?.path ?? filePath,
      binary: true,
      file: file.file,
      note: "This file is binary; the canvas returns metadata only. Skills are Markdown, so this is usually an asset."
    });
  }
  return ok({
    skillId,
    path: file.file?.path ?? filePath,
    mimeType: file.file?.mimeType,
    size: file.file?.size,
    content: file.content ?? ""
  });
}
async function searchSkillFiles(port2, args) {
  const skillId = requireString(args, "skill_id");
  const query = requireString(args, "query");
  if (!skillId) return { isError: true, content: [{ type: "text", text: "skill_id is required." }] };
  if (!query) {
    return { isError: true, content: [{ type: "text", text: "query is required (1-120 characters; the canvas rejects anything else)." }] };
  }
  const result = await port2.request("GET", skillPath(skillId, `/search?q=${encodeURIComponent(query)}`));
  const failed = failure(result);
  if (failed) return failed;
  const data = unwrap(result.body) ?? {};
  const results = Array.isArray(data.results) ? data.results : [];
  return ok({
    skillId,
    query,
    results,
    note: "Each hit is path + line + snippet. Read the whole file with read_skill_file when the snippet is not enough."
  });
}
async function listAddedSkills(port2) {
  const result = await port2.request("GET", "/api/skills/added");
  const failed = failure(result);
  if (failed) return failed;
  const data = unwrap(result.body) ?? {};
  const skills = Array.isArray(data.skills) ? data.skills.map(projectSkill) : [];
  return ok({
    skills,
    note: "These are the skills this account has added to its library — the ones the canvas offers during a task."
  });
}
async function setSkillAdded(port2, args) {
  const skillId = requireString(args, "skill_id");
  if (!skillId) return { isError: true, content: [{ type: "text", text: "skill_id is required." }] };
  const added = args.added === void 0 ? true : Boolean(args.added);
  const result = await port2.request(added ? "POST" : "DELETE", skillPath(skillId, "/add"));
  const failed = failure(result);
  if (failed) return failed;
  return ok({ skillId, added, skill: projectSkill(unwrap(result.body)) });
}
async function listSkillPresets(port2) {
  const result = await port2.request("GET", "/api/skills/presets");
  const failed = failure(result);
  if (failed) return failed;
  const data = unwrap(result.body) ?? {};
  const presets = Array.isArray(data.presets) ? data.presets : [];
  return ok({
    presets,
    note: "A preset maps a plain-language scene to a set of skillIds with a rationale. It is read-only catalogue metadata and needs no login, but the skills it names still do."
  });
}
async function callSkillTool(name, args, port2) {
  if (!isSkillTool(name)) {
    return { isError: true, content: [{ type: "text", text: `Unknown tool: ${name}` }] };
  }
  switch (name) {
    case "list_skills":
      return listSkills(port2, args);
    case "get_skill":
      return getSkill(port2, args);
    case "list_skill_files":
      return listSkillFiles(port2, args);
    case "read_skill_file":
      return readSkillFile(port2, args);
    case "search_skill_files":
      return searchSkillFiles(port2, args);
    case "list_added_skills":
      return listAddedSkills(port2);
    case "set_skill_added":
      return setSkillAdded(port2, args);
    case "list_skill_presets":
      return listSkillPresets(port2);
    default:
      return { isError: true, content: [{ type: "text", text: `Unknown tool: ${name}` }] };
  }
}

// server/src/protocol/tools/shared/deps.ts
import { default as default2 } from "node:crypto";

// server/src/protocol/tools/workflow/apply-operations.ts
async function handle(_name, args, _deps) {
  const result = await applyCanvasOperations(args.canvas_id, args.operations, args.base_revision);
  if (!result.isError) publishCanvasCommand({ type: "fit", canvasId: args.canvas_id });
  return result;
}

// server/src/protocol/tools/shared/canvas-model-selection.ts
function catalogChannels(body) {
  const data = body?.data ?? body;
  const channels = data?.channels ?? [];
  return Array.isArray(channels) ? channels : [];
}
function pickModelFromCatalog(body, kind, preferredKey) {
  const channels = catalogChannels(body);
  const candidates = [];
  for (const channel of channels) {
    if (!channel?.id || !Array.isArray(channel.models)) continue;
    for (const model of channel.models) {
      if (!model?.modelKey) continue;
      if (model.capability !== kind) continue;
      if (model.available === false) continue;
      candidates.push({ channel, model });
    }
  }
  if (candidates.length === 0) return null;
  const matchPreferred = preferredKey ? candidates.find(
    ({ model }) => model.modelKey === preferredKey || model.displayName && model.displayName === preferredKey
  ) : void 0;
  const isBridge = (channel) => /youth-bridge|host-image|host-video/i.test(`${channel.name ?? ""} ${channel.id ?? ""}`);
  const chosen = matchPreferred ?? candidates.find(({ channel }) => isBridge(channel)) ?? candidates[0];
  return {
    kind,
    channelId: String(chosen.channel.id),
    channelModelKey: String(chosen.model.modelKey),
    ...chosen.model.displayName ? { displayName: chosen.model.displayName } : {},
    source: matchPreferred ? "node" : "auto"
  };
}
async function readLogicalModels() {
  const result = await rawCanvasApi("GET", "/api/admin/logical-models");
  if (result.status !== 200) return [];
  const body = result.body;
  const models = body?.data?.models ?? body?.models ?? [];
  return Array.isArray(models) ? models : [];
}
async function attachLogicalModel(kind, choice) {
  if (choice.logicalModelId) return { logicalModelId: choice.logicalModelId };
  const logicals = await readLogicalModels();
  if (logicals.length === 0) return {};
  const enabled = logicals.filter((item) => item.enabled !== false && item.capability === kind);
  if (enabled.length === 0) return {};
  if (choice.channelModelKey) {
    const catalog = await rawCanvasApi("GET", "/api/model-catalog");
    if (catalog.status === 200) {
      const channels = catalogChannels(catalog.body);
      for (const channel of channels) {
        if (choice.channelId && channel.id !== choice.channelId) continue;
        const model = (channel.models ?? []).find((item) => item.modelKey === choice.channelModelKey);
        const modelId = model?.id;
        if (!modelId) continue;
        const matched = enabled.find(
          (logical) => (logical.routes ?? []).some((route) => route?.channelModelId === modelId && route?.enabled !== false)
        );
        if (matched?.id) {
          return { logicalModelId: matched.id, ...matched.defaultOptions ? { defaultOptions: matched.defaultOptions } : {} };
        }
      }
    }
  }
  return enabled[0]?.id ? { logicalModelId: enabled[0].id, ...enabled[0].defaultOptions ? { defaultOptions: enabled[0].defaultOptions } : {} } : {};
}
async function resolveNodeModel(kind, preferredKey) {
  const result = await rawCanvasApi("GET", "/api/model-catalog");
  if (result.status !== 200) {
    return { model: null, error: `model-catalog HTTP ${result.status}` };
  }
  const model = pickModelFromCatalog(result.body, kind, preferredKey);
  if (!model) return { model: null, error: `no available ${kind} model in the canvas catalog` };
  return { model };
}

// server/src/protocol/tools/workflow/apply-workflow.ts
async function handle2(_name, args, deps) {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const existing = { nodes: payload.nodes || [], connections: payload.connections || [] };
  const workflowNodes = Array.isArray(args.workflow?.nodes) ? args.workflow.nodes : [];
  const autoSelected = [];
  for (const node of workflowNodes) {
    const kind = node?.type === "image" ? "image" : node?.type === "video" ? "video" : node?.type === "audio" ? "audio" : "";
    if (!kind) continue;
    const md = node.metadata && typeof node.metadata === "object" ? node.metadata : {};
    if (md.channelId && md.channelModelKey || md.logicalModelId) continue;
    const preferred = typeof md.model === "string" ? md.model : void 0;
    const resolved = await resolveNodeModel(kind, preferred);
    if (!resolved.model) continue;
    const attached = await attachLogicalModel(kind, {
      channelId: resolved.model.channelId,
      channelModelKey: resolved.model.channelModelKey
    }).catch(() => ({}));
    node.metadata = {
      ...md,
      channelId: resolved.model.channelId,
      channelModelKey: resolved.model.channelModelKey,
      ...attached.logicalModelId ? { logicalModelId: attached.logicalModelId } : {}
    };
    autoSelected.push({
      key: node.key,
      channelId: resolved.model.channelId,
      modelKey: resolved.model.channelModelKey,
      ...attached.logicalModelId ? { logicalModelId: attached.logicalModelId } : {}
    });
  }
  let compiled;
  try {
    compiled = compileWorkflow(args.workflow, existing);
  } catch (err) {
    return errorResult(`${err.code || "workflow-invalid"}: ${err.message}`);
  }
  const existingNodes = Array.isArray(existing.nodes) ? existing.nodes : [];
  let healed = 0;
  const patchedIds = new Set(
    compiled.operations.filter((op) => op?.type === "patch_node").map((op) => op.id)
  );
  existingNodes.forEach((node, index) => {
    const pos = node?.position;
    const valid = pos && typeof pos === "object" && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y));
    if (valid || patchedIds.has(node?.id)) return;
    const column = index % 4;
    const row = Math.floor(index / 4);
    compiled.operations.push({
      type: "patch_node",
      id: node.id,
      patch: { position: { x: column * 520, y: row * 360 } }
    });
    healed += 1;
  });
  if (compiled.operations.length === 0) {
    return jsonResult({ applied: false, reason: "nothing-to-do", mapping: compiled.mapping, depth: compiled.depth });
  }
  const baseRevision = args.base_revision ?? payload.revision;
  const applied2 = await applyCanvasOperations(args.canvas_id, compiled.operations, baseRevision);
  if (applied2.isError) {
    const text2 = applied2.content?.[0]?.text ?? "";
    if (/\b409\b|revision/i.test(text2)) {
      return errorResult(`revision_conflict: ${text2}（当前 revision ${payload.revision}，请重新读取后再提交）`);
    }
    return applied2;
  }
  publishCanvasCommand({ type: "fit", canvasId: args.canvas_id });
  const mediaKindOf = (node) => ["image", "video", "audio"].includes(node?.type) ? node.type : void 0;
  const runTargets = args.run ? (args.workflow.nodes ?? []).filter((node) => node?.run === true || mediaKindOf(node) && node?.run !== false) : [];
  const results = [];
  for (const node of runTargets) {
    const nodeId = compiled.mapping[node.key];
    if (!nodeId) continue;
    const result = await deps.dispatch("run_generation", {
      canvas_id: args.canvas_id,
      node_id: nodeId,
      prompt: node.metadata?.prompt || node.metadata?.content || node.title || ""
    });
    results.push({ key: node.key, node_id: nodeId, ...result.isError ? { error: result.content[0].text } : {} });
  }
  setLastWorkflow({
    at: Date.now(),
    canvasId: args.canvas_id,
    revision: baseRevision + 1,
    nodes: (args.workflow.nodes ?? []).length,
    edges: (args.workflow.edges ?? []).length,
    operations: compiled.operations.length,
    generationCount: results.length,
    idempotent: compiled.operations.every((operation) => operation.type !== "create_node")
  });
  return withCanvasUrl(
    jsonResult({
      applied: true,
      revision: baseRevision + 1,
      nodes: (args.workflow.nodes ?? []).length,
      edges: (args.workflow.edges ?? []).length,
      operations: compiled.operations.length,
      mapping: compiled.mapping,
      depth: compiled.depth,
      ...healed > 0 ? { healed_positions: healed } : {},
      ...autoSelected.length > 0 && { auto_model_selection: autoSelected },
      ...results.length > 0 && { generations: results }
    }),
    args.canvas_id
  );
}

// server/src/protocol/tools/workflow/build-drama-workflow.ts
async function handle3(_name, args, deps) {
  if (typeof args.canvas_id !== "string" || !args.canvas_id) {
    return errorResult("canvas_id is required.");
  }
  const shots = Array.isArray(args.shots) ? args.shots.filter((item) => item && typeof item === "object") : [];
  if (shots.length === 0) return errorResult("shots must be a non-empty array (each with id/title/prompt).");
  const style = typeof args.style === "string" && args.style.trim() ? args.style.trim() : "";
  const characters = Array.isArray(args.characters) ? args.characters.filter((item) => item && typeof item === "object") : [];
  const scenes = Array.isArray(args.scenes) ? args.scenes.filter((item) => item && typeof item === "object") : [];
  const aspectRatio = typeof args.aspect_ratio === "string" ? args.aspect_ratio : "9:16";
  const durationSeconds = Number.isFinite(args.duration_seconds) ? Number(args.duration_seconds) : 5;
  const nodes = [];
  const edges = [];
  if (style) {
    nodes.push({
      key: "style",
      type: "text",
      title: "画风与统一设定",
      metadata: { content: style }
    });
  }
  const characterKeys = [];
  characters.forEach((character, index) => {
    const name = String(character.name || `角色${index + 1}`).trim();
    const key = `char-${index + 1}`;
    characterKeys.push(key);
    nodes.push({
      key,
      type: "image",
      title: `角色定妆 · ${name}`,
      ...style ? { depends_on: ["style"] } : {},
      metadata: {
        prompt: String(character.prompt || character.description || `角色设定图：${name}`),
        aspectRatio: "1:1"
      }
    });
  });
  const sceneKeys = [];
  scenes.forEach((scene, index) => {
    const name = String(scene.name || `场景${index + 1}`).trim();
    const key = `scene-${index + 1}`;
    sceneKeys.push(key);
    nodes.push({
      key,
      type: "image",
      title: `场景概念 · ${name}`,
      ...style ? { depends_on: ["style"] } : {},
      metadata: {
        prompt: String(scene.prompt || scene.description || `场景设定图：${name}`),
        aspectRatio
      }
    });
  });
  const assetDeps = [...characterKeys.slice(0, 2), ...sceneKeys.slice(0, 1)];
  const shotIds = [];
  shots.forEach((shot, index) => {
    const id = String(shot.id || `SHOT-${String(index + 1).padStart(2, "0")}`);
    const title = String(shot.title || id);
    const prompt = String(shot.prompt || shot.videoPrompt || shot.imagePrompt || title);
    const imageKey = `img-${index + 1}`;
    const videoKey = `vid-${index + 1}`;
    shotIds.push(id);
    nodes.push({
      key: imageKey,
      type: "image",
      title: `镜头 ${id} 首帧 · ${title}`,
      ...assetDeps.length > 0 ? { depends_on: [...assetDeps] } : {},
      metadata: {
        prompt: String(shot.imagePrompt || prompt),
        aspectRatio
      }
    });
    nodes.push({
      key: videoKey,
      type: "video",
      title: `镜头 ${id} 视频 · ${title}`,
      depends_on: [imageKey],
      metadata: {
        prompt: String(shot.videoPrompt || prompt),
        aspectRatio,
        durationSeconds: Number.isFinite(shot.durationSeconds) ? Number(shot.durationSeconds) : durationSeconds
      }
    });
    edges.push({ from: imageKey, to: videoKey });
  });
  const applied2 = await deps.dispatch("apply_workflow", {
    canvas_id: args.canvas_id,
    workflow: {
      nodes,
      edges
    },
    ...args.run === true ? { run: true } : {}
  });
  if (applied2.isError) return applied2;
  let payload = null;
  try {
    payload = JSON.parse(applied2.content?.[0]?.text ?? "");
  } catch {
    payload = null;
  }
  const byType = { image: 0, video: 0, text: 0 };
  for (const node of nodes) byType[node.type] = (byType[node.type] ?? 0) + 1;
  return jsonResult({
    canvas_id: args.canvas_id,
    shots: shotIds.length,
    nodes_created: nodes.length,
    by_type: byType,
    image_nodes: shotIds.length + characters.length + scenes.length,
    video_nodes: shotIds.length,
    ...payload?.mapping ? { mapping: payload.mapping } : {},
    ...payload?.auto_model_selection ? { auto_model_selection: payload.auto_model_selection } : {},
    ...payload?.generations ? { generations: payload.generations } : {},
    ...payload?.revision ? { revision: payload.revision } : {},
    note: args.run === true ? "Workflow written and media nodes submitted for generation." : "Workflow written with image + video nodes. Call run_nodes on the video nodes (or apply_workflow with run=true) to generate."
  });
}

// server/src/protocol/tools/workflow/export-workflow.ts
async function handle4(_name, args, _deps) {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const nodes = payload.nodes || [];
  const connections = payload.connections || [];
  const keyOf = (node) => node?.metadata?.__key || node.id;
  const workflow = {
    nodes: nodes.map((node) => ({
      key: keyOf(node),
      type: node.type,
      title: node.title,
      position: node.position,
      ...node.width !== void 0 && { width: node.width },
      ...node.height !== void 0 && { height: node.height },
      metadata: Object.fromEntries(Object.entries(node.metadata ?? {}).filter(([name]) => name !== "__key"))
    })),
    edges: connections.map((conn) => ({
      from: keyOf(nodes.find((node) => node.id === conn.fromNodeId) ?? { id: conn.fromNodeId }),
      to: keyOf(nodes.find((node) => node.id === conn.toNodeId) ?? { id: conn.toNodeId })
    }))
  };
  return jsonResult({ revision: payload.revision, workflow });
}

// server/src/protocol/tools/connections/connect-nodes.ts
async function handle5(_name, args, _deps) {
  const connectionId = default2.randomUUID();
  return applyCanvasOperations(args.canvas_id, [
    {
      type: "create_connection",
      id: connectionId,
      connection: {
        id: connectionId,
        fromNodeId: args.from_node_id,
        toNodeId: args.to_node_id,
        ...args.from_handle && { fromHandleId: args.from_handle },
        ...args.to_handle && { toHandleId: args.to_handle }
      }
    }
  ], args.base_revision);
}

// server/src/protocol/tools/connections/delete-connection.ts
async function handle6(_name, args, _deps) {
  return applyCanvasOperations(args.canvas_id, [
    { type: "remove_connection", id: args.connection_id }
  ], args.base_revision);
}

// server/src/protocol/tools/connections/list-connections.ts
async function handle7(_name, args, _deps) {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: stateGraph } = canvasGraphOf(doc);
  const connections = stateGraph.connections || [];
  return jsonResult({ connections });
}

// server/src/protocol/tools/generation/get-task.ts
async function handle8(_name, args, _deps) {
  if (!args.task_id) return errorResult("task_id is required");
  const res = await callCanvasApi("GET", `/api/tasks/${encodeURIComponent(args.task_id)}`);
  if (res.isError) return res;
  try {
    const t = JSON.parse(res.content[0].text);
    const data = t?.data ?? t;
    return jsonResult({
      task_id: data?.id ?? args.task_id,
      status: data?.status ?? null,
      progress: data?.progress ?? null,
      result_url: data?.outputUrl ?? data?.resultUrl ?? data?.url ?? data?.previewUrl ?? null,
      resource_id: data?.resourceId ?? data?.outputResourceId ?? null,
      ...data?.error ? { error: String(data.error).slice(0, 200) } : {}
    });
  } catch {
    return res;
  }
}

// server/src/protocol/tools/generation/list-assets.ts
async function handle9(_name, args, _deps) {
  const params = new URLSearchParams();
  if (args.type) params.set("type", args.type);
  if (args.limit) params.set("limit", String(args.limit));
  return callCanvasApi("GET", `/api/resources?${params.toString()}`);
}

// server/src/protocol/tools/generation/cancel-task.ts
async function handle10(_name, args, _deps) {
  const taskId = typeof args.task_id === "string" ? args.task_id.trim() : "";
  if (!taskId) return { isError: true, content: [{ type: "text", text: "task_id is required." }] };
  return callCanvasApi("POST", `/api/tasks/${encodeURIComponent(taskId)}/cancel`, {});
}

// server/src/protocol/tools/generation/run-generation.ts
async function handle11(_name, args, _deps) {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: runGraph } = canvasGraphOf(doc);
  const nodes = runGraph.nodes || [];
  const node = nodes.find((n) => n.id === args.node_id);
  if (!node) return errorResult(`Node ${args.node_id} not found in canvas.`);
  const metadata = node.metadata || {};
  const config = metadata.config && typeof metadata.config === "object" ? metadata.config : {};
  const model = config.model || metadata.model || "";
  const prompt = args.prompt || typeof metadata.prompt === "string" && metadata.prompt || typeof metadata.content === "string" && metadata.content || typeof metadata.composerContent === "string" && metadata.composerContent || "";
  if (["text", "markdown", "script"].includes(node.type)) {
    if (!prompt) {
      return jsonResult({ node_id: node.id, status: "skipped", reason: "no-content", note: "Nothing to write: give prompt/content." });
    }
    const patch = normalizeNodeMetadata(node.type, { content: prompt });
    if (node.type === "script" && prompt && !patch.composerContent) patch.composerContent = prompt;
    const written = await applyCanvasOperations(args.canvas_id, [
      { type: "patch_node", id: node.id, patch: { metadata: { ...metadata, ...patch } } }
    ]);
    if (written.isError) return written;
    return jsonResult({
      node_id: node.id,
      status: "written",
      field: node.type === "script" ? "metadata.composerContent" : "metadata.content",
      chars: prompt.length,
      note: "Text nodes are written, not generated — no quota spent."
    });
  }
  if (!prompt) {
    return jsonResult({ node_id: node.id, status: "skipped", reason: "no-prompt", note: "Give a prompt or set metadata.prompt." });
  }
  const mode = inferGenerationMode(node.type);
  const nodeChannelId = typeof metadata.channelId === "string" ? metadata.channelId : "";
  const nodeChannelKey = typeof metadata.channelModelKey === "string" ? metadata.channelModelKey : "";
  const nodeLogicalId = typeof metadata.logicalModelId === "string" ? metadata.logicalModelId : "";
  const preferred = nodeChannelKey || model || void 0;
  let chosen = null;
  let logicalModelId = nodeLogicalId;
  if (nodeChannelId && nodeChannelKey) {
    chosen = { channelId: nodeChannelId, channelModelKey: nodeChannelKey };
  } else if (!nodeLogicalId) {
    const resolved = await resolveNodeModel(mode, preferred);
    if (!resolved.model) {
      return jsonResult({
        node_id: node.id,
        status: "skipped",
        ok: false,
        reason: "no-model",
        error: resolved.error,
        note: "No available " + mode + " model in the canvas catalog. Configure an image/video service in the host settings (it syncs to the canvas channel), then retry — do NOT fabricate placeholder media."
      });
    }
    chosen = resolved.model;
  }
  let logicalOptions = {};
  if (!logicalModelId && chosen) {
    const attached = await attachLogicalModel(mode, {
      channelId: chosen.channelId,
      channelModelKey: chosen.channelModelKey
    }).catch(() => ({}));
    if (attached.logicalModelId) logicalModelId = attached.logicalModelId;
    if (attached.defaultOptions) logicalOptions = attached.defaultOptions;
  }
  const normalizedConfig = {
    ...logicalOptions,
    ...config,
    ...config.aspectRatio !== void 0 && config.size === void 0 ? { size: config.aspectRatio } : {},
    ...config.durationSeconds !== void 0 && config.videoSeconds === void 0 ? { videoSeconds: String(config.durationSeconds) } : {},
    ...config.resolution !== void 0 && config.vquality === void 0 ? { vquality: config.resolution } : {}
  };
  if (typeof normalizedConfig.videoSeconds === "number") {
    normalizedConfig.videoSeconds = String(normalizedConfig.videoSeconds);
  }
  const taskBody = {
    type: `canvas_${mode}`,
    operation: mode,
    prompt,
    ...logicalModelId ? { logicalModelId } : chosen ? { channelId: chosen.channelId, channelModelKey: chosen.channelModelKey } : {},
    ...chosen && !logicalModelId ? { model: chosen.channelModelKey } : {},
    input: { mode, prompt, config: normalizedConfig }
  };
  const taskResult = await callCanvasApi("POST", "/api/tasks", taskBody);
  const needsMetaPatch = chosen && !nodeChannelId || logicalModelId && !nodeLogicalId;
  if (needsMetaPatch) {
    void applyCanvasOperations(args.canvas_id, [
      {
        type: "patch_node",
        id: node.id,
        patch: {
          metadata: {
            ...metadata,
            ...chosen ? { channelId: chosen.channelId, channelModelKey: chosen.channelModelKey } : {},
            ...logicalModelId ? { logicalModelId } : {}
          }
        }
      }
    ]).catch(() => void 0);
  }
  if (taskResult.isError) {
    return jsonResult({
      node_id: node.id,
      status: "failed",
      ok: false,
      error: String(taskResult.content?.[0]?.text ?? "").slice(0, 300),
      note: "This node failed to start; other nodes can still run. Do NOT fabricate images/videos with code, SVG or placeholder art — report the missing model or error to the user."
    });
  }
  let task;
  try {
    task = JSON.parse(taskResult.content[0].text);
  } catch {
    return jsonResult({ node_id: node.id, status: "failed", ok: false, error: "unparseable-task-response" });
  }
  const taskId = task?.id || task?.data?.id;
  if (!taskId) return jsonResult({ node_id: node.id, status: "failed", ok: false, error: "task-creation-returned-no-id" });
  const timeoutMs = (args.timeout_seconds || 120) * 1e3;
  const deadline = Date.now() + timeoutMs;
  const pollIntervalMs = 2e3;
  let finalResult = null;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollIntervalMs));
    const statusResult = await callCanvasApi("GET", `/api/tasks/${taskId}`);
    if (statusResult.isError) return statusResult;
    let status;
    try {
      status = JSON.parse(statusResult.content[0].text);
    } catch {
      continue;
    }
    finalResult = status;
    const statusLower = String(status.status || "").toLowerCase();
    if (["succeeded", "completed", "success", "failed", "cancelled", "canceled"].includes(statusLower)) {
      break;
    }
  }
  if (!finalResult) {
    return jsonResult({ task_id: taskId, status: "timeout", note: "Task did not complete within the timeout. Use get_task to check later." });
  }
  const resultUrl = finalResult.outputUrl || finalResult.resultUrl || finalResult.url || finalResult.output?.url || null;
  const resourceId = finalResult.resourceId || finalResult.outputResourceId || finalResult.output?.resourceId || null;
  return jsonResult({
    task_id: taskId,
    status: finalResult.status,
    result_url: resultUrl,
    resource_id: resourceId,
    ...finalResult.error ? { error: String(finalResult.error).slice(0, 200) } : {}
  });
}

// server/src/protocol/tools/generation/run-nodes.ts
async function handle12(_name, args, deps) {
  const nodeIds = Array.isArray(args.node_ids) ? args.node_ids.filter((id) => typeof id === "string" && id.length > 0) : [];
  if (nodeIds.length === 0) return errorResult("node_ids must contain at least one node id.");
  const timeout = Math.min(600, Math.max(10, Number(args.timeout_seconds) || 120));
  const stopOnError = args.stop_on_error === true;
  const results = [];
  let stoppedAt = null;
  for (let index = 0; index < nodeIds.length; index += 1) {
    const nodeId = nodeIds[index];
    const one = await deps.dispatch("run_generation", {
      canvas_id: args.canvas_id,
      node_id: nodeId,
      ...args.prompt ? { prompt: args.prompt } : {},
      timeout_seconds: timeout
    });
    let parsed = null;
    try {
      parsed = JSON.parse(one.content?.[0]?.text ?? "");
    } catch {
      parsed = null;
    }
    const status = String(parsed?.status ?? "").toLowerCase();
    const failed = Boolean(one.isError) || ["failed", "error", "cancelled", "canceled", "timeout"].includes(status);
    results.push({
      node_id: nodeId,
      ok: !failed,
      status: parsed?.status ?? null,
      task_id: parsed?.task_id ?? null,
      result_url: parsed?.result_url ?? null,
      error: failed ? String(one.content?.[0]?.text ?? parsed?.error ?? "").slice(0, 200) : null
    });
    if (failed && stopOnError) {
      stoppedAt = index;
      break;
    }
  }
  const failedCount = results.filter((item) => !item.ok).length;
  return jsonResult({
    canvas_id: args.canvas_id,
    ran: results.length,
    attempted: nodeIds.length,
    failed: failedCount,
    stopped_at: stoppedAt,
    results,
    note: failedCount > 0 ? `${failedCount} node(s) did not finish; the rest still ran. Fix or configure them and re-run just those.` : "All nodes finished."
  });
}

// server/src/protocol/tools/generation/wait-for-task.ts
async function handle13(_name, args, _deps) {
  const taskId = typeof args.task_id === "string" ? args.task_id.trim() : "";
  if (!taskId) return errorResult("task_id is required.");
  const budgetMs = Math.min(600, Math.max(5, Number(args.timeout_seconds) || 120)) * 1e3;
  const interval = Math.min(1e4, Math.max(250, Number(args.poll_interval_ms) || 1500));
  const deadline = Date.now() + budgetMs;
  let last = null;
  for (; ; ) {
    const res = await callCanvasApi("GET", `/api/tasks/${encodeURIComponent(taskId)}`);
    if (res.isError) return res;
    try {
      last = JSON.parse(res.content[0].text);
    } catch {
      last = null;
    }
    const status = String(last?.status ?? "").toLowerCase();
    if (["succeeded", "completed", "success", "failed", "cancelled", "canceled"].includes(status)) break;
    if (Date.now() >= deadline) {
      return jsonResult({ task_id: taskId, status: last?.status ?? "unknown", timed_out: true, result_url: last?.outputUrl ?? last?.resultUrl ?? last?.url ?? last?.previewUrl ?? null });
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
  return jsonResult({ task_id: taskId, status: last?.status ?? "unknown", timed_out: false, result_url: last?.outputUrl ?? last?.resultUrl ?? last?.url ?? last?.previewUrl ?? null, resource_id: last?.resourceId ?? last?.outputResourceId ?? null });
}

// server/src/protocol/tools/nodes/add-node.ts
async function handle14(_name, args, deps) {
  const nodeId = default2.randomUUID();
  const metadata = normalizeNodeMetadata(args.type, args.metadata);
  const fallbackSize = defaultNodeSize(args.type, metadata);
  const width = Number.isFinite(Number(args.width)) && Number(args.width) > 0 ? Number(args.width) : fallbackSize.width;
  const height = Number.isFinite(Number(args.height)) && Number(args.height) > 0 ? Number(args.height) : fallbackSize.height;
  const explicit = args.position && Number.isFinite(Number(args.position.x)) && Number.isFinite(Number(args.position.y));
  let position = explicit ? { x: Number(args.position.x), y: Number(args.position.y) } : { x: 0, y: 0 };
  if (!explicit) {
    const doc = await fetchCanvasDocument(args.canvas_id);
    if (!doc.isError) {
      const { graph } = canvasGraphOf(doc);
      position = nextFreePosition(graph.nodes || [], { width, height });
    }
  }
  deps.hooks.target?.({ nodeId, title: args.title || args.type });
  const operation = {
    type: "create_node",
    id: nodeId,
    node: {
      id: nodeId,
      type: args.type,
      title: args.title || args.type,
      position,
      ...args.width !== void 0 && { width: args.width },
      ...args.height !== void 0 && { height: args.height },
      metadata
    }
  };
  return applyCanvasOperations(args.canvas_id, [operation], args.base_revision);
}

// server/src/protocol/tools/nodes/delete-node.ts
async function handle15(_name, args, _deps) {
  return applyCanvasOperations(args.canvas_id, [
    { type: "remove_node", id: args.node_id }
  ], args.base_revision);
}

// server/src/protocol/tools/nodes/duplicate-node.ts
async function handle16(_name, args, deps) {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const source = (payload.nodes || []).find((item) => item.id === args.node_id);
  if (!source) return errorResult(`Node not found: ${args.node_id}. Call get_canvas_snapshot to list node ids.`);
  const offset = args.offset && Number.isFinite(args.offset.x) && Number.isFinite(args.offset.y) ? args.offset : { x: 80, y: 80 };
  const base = source.position || { x: 0, y: 0 };
  const fallbackSize = defaultNodeSize(source.type, source.metadata);
  const size = {
    width: Number.isFinite(Number(source.width)) && Number(source.width) > 0 ? Number(source.width) : fallbackSize.width,
    height: Number.isFinite(Number(source.height)) && Number(source.height) > 0 ? Number(source.height) : fallbackSize.height
  };
  const preferred = { x: base.x + Math.max(Number(offset.x) || 0, size.width + 24), y: base.y + Math.max(Number(offset.y) || 0, 24) };
  const position = findFreePosition(preferred, size, occupiedRects(payload.nodes || []));
  const nodeId = default2.randomUUID();
  deps.hooks.target?.({ nodeId, title: source.title || source.type });
  const result = await applyCanvasOperations(
    args.canvas_id,
    [
      {
        type: "create_node",
        id: nodeId,
        node: {
          id: nodeId,
          type: source.type,
          title: source.title ?? source.type,
          position,
          ...source.width !== void 0 && { width: source.width },
          ...source.height !== void 0 && { height: source.height },
          metadata: source.metadata || {}
        }
      }
    ],
    args.base_revision
  );
  if (result.isError) return result;
  return jsonResult({
    canvas_id: args.canvas_id,
    source_node_id: args.node_id,
    node_id: nodeId,
    position,
    note: "Edges are not copied; call connect_nodes for the ones you need."
  });
}

// server/src/protocol/tools/nodes/get-node-schema.ts
async function handle17(_name, args, _deps) {
  const schema = NODE_SCHEMAS[args.node_type];
  if (schema) return jsonResult({ node_type: args.node_type, source: "builtin", available: true, ...schema });
  const runtime = await runtimeNodeTypes();
  const registered = Array.isArray(runtime) && runtime.includes(args.node_type);
  return jsonResult({
    node_type: args.node_type,
    available: false,
    registered,
    source: registered ? "runtime" : "none",
    note: registered ? "This node type is registered by the canvas runtime, but the backend exposes no per-type field schema. Read an existing node of this type (get_canvas_project) to see its shape." : "Unknown node type: neither in the builtin schema set nor reported by the canvas backend."
  });
}

// server/src/protocol/tools/nodes/list-node-types.ts
async function handle18(_name, _args, _deps) {
  const runtime = await runtimeNodeTypes();
  const merged = [.../* @__PURE__ */ new Set([...BUILTIN_NODE_TYPES, ...runtime ?? []])];
  return jsonResult({
    // builtin 是插件能给出字段 schema 的那批；runtime 是后端本次自报的完整清单。
    builtin: BUILTIN_NODE_TYPES,
    runtime: runtime ?? [],
    all: merged,
    discovered: runtime !== null,
    note: runtime === null ? "The canvas backend did not expose /api/agent/capabilities, so only the builtin list is shown. Node types added by the running canvas are missing here." : "`runtime` is the canvas backend's own node-type list; `builtin` is the subset this plugin can describe with a field schema."
  });
}

// server/src/protocol/tools/nodes/update-node.ts
async function handle19(_name, args, _deps) {
  const operation = {
    type: "patch_node",
    id: args.node_id,
    patch: args.patch
  };
  return applyCanvasOperations(args.canvas_id, [operation], args.base_revision);
}

// server/src/protocol/tools/preview/click-canvas.ts
async function handle20(_name, args, _deps) {
  const hasRef = typeof args.ref === "string" && args.ref.trim().length > 0;
  const hasSelector = typeof args.selector === "string" && args.selector.trim().length > 0;
  const hasText = typeof args.text === "string" && args.text.trim().length > 0;
  const hasPoint = Number.isFinite(args.x) && Number.isFinite(args.y);
  if (!hasRef && !hasSelector && !hasText && !hasPoint) {
    return errorResult("Give one of: ref (from canvas_page_snapshot), selector, text, or x+y.");
  }
  const viewers = canvasPageViewerCount();
  if (viewers === 0) {
    return jsonResult({
      issued: false,
      viewers: 0,
      target: hasRef ? args.ref : hasSelector ? args.selector : hasText ? args.text : `${args.x},${args.y}`,
      note: "No canvas page is open, so the click was dropped. Open the canvas tab (or /__canvas/open) and call again."
    });
  }
  const response = await publishCanvasCommandAndWait(
    {
      type: "click",
      ...hasRef ? { ref: String(args.ref).trim() } : {},
      ...hasSelector ? { selector: String(args.selector).trim() } : {},
      ...hasText ? { text: String(args.text).trim() } : {},
      ...hasPoint ? { x: Number(args.x), y: Number(args.y) } : {},
      ...args.label ? { label: String(args.label) } : {},
      ...typeof args.canvas_id === "string" ? { canvasId: args.canvas_id } : {}
    },
    4e3
  );
  const target2 = hasRef ? args.ref : hasSelector ? args.selector : hasText ? args.text : `${args.x},${args.y}`;
  if (!response.ok) {
    return jsonResult({
      issued: true,
      viewers,
      target: target2,
      clicked: false,
      reason: response.error === "timeout" ? "page did not acknowledge the click" : response.error,
      note: "The click may not have reached the canvas page; take a snapshot before retrying."
    });
  }
  const result = response.result || {};
  return jsonResult({
    issued: true,
    viewers,
    target: target2,
    clicked: result.ok !== false,
    point: result.point ?? null,
    clickedLabel: result.target ?? "",
    note: "The click was executed in the canvas page; snapshot again before the next action."
  });
}

// server/src/protocol/tools/preview/page-snapshot.ts
async function handle21(_name, _args, _deps) {
  if (canvasPageViewerCount() === 0) {
    return errorResult("No canvas page is open. Open the canvas tab or /__canvas/open, then call again.");
  }
  const response = await publishCanvasCommandAndWait({ type: "snapshot" }, 5e3);
  if (!response.ok) {
    return errorResult(
      response.error === "timeout" ? "Canvas page did not answer the snapshot in time (is it still loading?)" : `Snapshot failed: ${response.error}`
    );
  }
  const result = response.result || {};
  return jsonResult({
    canvasId: result.canvasId ?? null,
    title: result.title ?? "",
    elements: Array.isArray(result.elements) ? result.elements : [],
    note: "Use click_canvas {ref} with a ref from this list. Call canvas_page_snapshot again after the page changes."
  });
}

// server/src/protocol/tools/preview/wait-for-ui.ts
var STATES = ["visible", "hidden", "enabled", "disabled"];
async function handle22(_name, args, _deps) {
  const state = typeof args.state === "string" ? args.state : "visible";
  if (!STATES.includes(state)) {
    return errorResult(`state must be one of: ${STATES.join(", ")}`);
  }
  const target2 = {};
  if (typeof args.ref === "string" && args.ref.trim()) target2.ref = args.ref.trim();
  else if (typeof args.selector === "string" && args.selector.trim()) target2.selector = args.selector.trim();
  else if (typeof args.text === "string" && args.text.trim()) target2.text = args.text.trim();
  else return errorResult("Give one of: ref, selector, or text.");
  if (canvasPageViewerCount() === 0) {
    return errorResult("No canvas page is open to wait on.");
  }
  const timeoutMs = Math.max(200, Math.min(3e4, Number(args.timeout_ms) || 3e3));
  const response = await publishCanvasCommandAndWait(
    { type: "wait", ...target2, state, timeoutMs },
    timeoutMs + 1500
  );
  if (!response.ok) {
    return jsonResult({ satisfied: false, reason: response.error, timeoutMs });
  }
  const result = response.result || {};
  return jsonResult({
    satisfied: result.satisfied !== false,
    matched: Boolean(result.matched),
    timeout: Boolean(result.timeout),
    timeoutMs,
    target: target2.ref || target2.selector || target2.text,
    state
  });
}

// server/src/protocol/tools/preview/scroll-canvas.ts
async function handle23(_name, args, _deps) {
  const command = { type: "scroll" };
  if (typeof args.ref === "string" && args.ref.trim()) command.toRef = args.ref.trim();
  else if (typeof args.node_id === "string" && args.node_id.trim()) command.toNodeId = args.node_id.trim();
  else {
    const dx = Number(args.dx);
    const dy = Number(args.dy);
    if (!Number.isFinite(dx) && !Number.isFinite(dy)) {
      return errorResult("Give one of: ref, node_id, or dx/dy.");
    }
    if (Number.isFinite(dx)) command.dx = dx;
    if (Number.isFinite(dy)) command.dy = dy;
  }
  if (canvasPageViewerCount() === 0) {
    return errorResult("No canvas page is open to scroll.");
  }
  const response = await publishCanvasCommandAndWait(command, 4e3);
  if (!response.ok) return jsonResult({ ok: false, reason: response.error });
  return jsonResult({ ok: response.result?.ok !== false, ...response.result || {} });
}

// server/src/protocol/tools/preview/canvas-keyboard.ts
async function handle24(_name, args, _deps) {
  const mode = args.mode === "type" ? "type" : "press";
  if (mode === "type") {
    if (typeof args.text !== "string") return errorResult("text is required when mode=type.");
  } else if (typeof args.key !== "string" || !args.key.trim()) {
    return errorResult("key is required when mode=press (e.g. Enter, Escape, Delete).");
  }
  if (canvasPageViewerCount() === 0) return errorResult("No canvas page is open.");
  const command = { type: "keyboard", mode };
  if (mode === "type") command.text = String(args.text);
  else command.key = String(args.key).trim();
  const targetKey = ["ref", "selector"].find((key) => typeof args[key] === "string" && args[key].trim());
  if (targetKey) command[targetKey] = String(args[targetKey]).trim();
  const response = await publishCanvasCommandAndWait(command, 4e3);
  if (!response.ok) return jsonResult({ ok: false, reason: response.error });
  return jsonResult({ ok: response.result?.ok !== false, mode, ...response.result || {} });
}

// server/src/protocol/tools/preview/focus-node.ts
async function handle25(_name, args, _deps) {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const nodes = payload.nodes || [];
  const node = args.node_id ? nodes.find((item) => item.id === args.node_id) : args.title ? nodes.find((item) => item.title === args.title) : void 0;
  if (!node) {
    return errorResult(`Node not found: ${args.node_id || args.title}. Call get_canvas_snapshot to list node ids.`);
  }
  const viewers = canvasPageViewerCount();
  if (viewers > 0) {
    publishCanvasCommand({
      type: "focus",
      canvasId: args.canvas_id,
      nodeId: node.id,
      label: args.label || node.title || node.type
    });
  }
  return jsonResult({
    canvas_id: args.canvas_id,
    node_id: node.id,
    title: node.title ?? null,
    position: node.position ?? null,
    viewers,
    note: viewers > 0 ? "The open canvas page moved its cursor onto this node and outlined it." : "No canvas page is open, so the command was dropped. Open the canvas (activity tab or browser) and call again to make it visible."
  });
}

// server/src/protocol/tools/preview/get-canvas-state.ts
async function handle26(_name, args, _deps) {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  return jsonResult({
    revision: canvasRevisionOf(doc),
    nodes: payload.nodes || [],
    connections: payload.connections || []
  });
}

// server/src/protocol/tools/preview/get-snapshot.ts
async function handle27(_name, args, _deps) {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const nodes = (payload.nodes || []).map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title ?? null,
    position: item.position ?? null,
    width: item.width ?? null,
    height: item.height ?? null
  }));
  const byType = {};
  for (const node of nodes) byType[node.type] = (byType[node.type] || 0) + 1;
  return jsonResult({
    canvas_id: args.canvas_id,
    revision: canvasRevisionOf(doc),
    node_count: nodes.length,
    by_type: byType,
    connection_count: (payload.connections || []).length,
    nodes
  });
}

// server/src/protocol/tools/projects/create-project.ts
async function handle28(_name, args, _deps) {
  const canvasId = args.canvas_id || default2.randomUUID();
  const title = args.title || "Untitled";
  const created = await applyCanvasOperations(canvasId, [
    { type: "create_canvas", id: canvasId, patch: { title } }
  ]);
  return withCanvasUrl(created, canvasId);
}

// server/src/protocol/tools/projects/delete-project.ts
async function handle29(_name, args, _deps) {
  return callCanvasApi("DELETE", `/api/canvas-projects/${args.canvas_id}`);
}

// server/src/protocol/tools/projects/get-project.ts
async function handle30(_name, args, _deps) {
  return callCanvasApi("GET", `/api/canvas-projects/${args.canvas_id}`);
}

// server/src/protocol/tools/projects/list-projects.ts
async function handle31(_name, args, _deps) {
  const params = new URLSearchParams();
  if (args.page) params.set("page", String(args.page));
  if (args.page_size) params.set("pageSize", String(args.page_size));
  return callCanvasApi("GET", `/api/canvas-projects?${params.toString()}`);
}

// server/src/protocol/tools/skills/get-skill.ts
async function handle32(name, args, _deps) {
  return callSkillTool(name, args, SKILL_API_PORT);
}

// server/src/protocol/tools/skills/list-added-skills.ts
async function handle33(name, args, _deps) {
  return callSkillTool(name, args, SKILL_API_PORT);
}

// server/src/protocol/tools/skills/list-skill-files.ts
async function handle34(name, args, _deps) {
  return callSkillTool(name, args, SKILL_API_PORT);
}

// server/src/protocol/tools/skills/list-skill-presets.ts
async function handle35(name, args, _deps) {
  return callSkillTool(name, args, SKILL_API_PORT);
}

// server/src/protocol/tools/skills/list-skills.ts
async function handle36(name, args, _deps) {
  return callSkillTool(name, args, SKILL_API_PORT);
}

// server/src/protocol/tools/skills/read-skill-file.ts
async function handle37(name, args, _deps) {
  return callSkillTool(name, args, SKILL_API_PORT);
}

// server/src/protocol/tools/skills/search-skill-files.ts
async function handle38(name, args, _deps) {
  return callSkillTool(name, args, SKILL_API_PORT);
}

// server/src/protocol/tools/skills/set-skill-added.ts
async function handle39(name, args, _deps) {
  return callSkillTool(name, args, SKILL_API_PORT);
}

// server/src/protocol/tools/workspace/list-workspace-projects.ts
async function handle40(_name, args, _deps) {
  const query = new URLSearchParams();
  query.set("page", String(args.page ?? 1));
  query.set("pageSize", String(args.page_size ?? 50));
  return callCanvasApi("GET", `/api/projects?${query.toString()}`);
}

// server/src/protocol/tools/workspace/list-workspace-units.ts
async function handle41(_name, args, _deps) {
  if (typeof args.project_id !== "string" || !args.project_id) {
    return { isError: true, content: [{ type: "text", text: "project_id is required (from list_workspace_projects)." }] };
  }
  return callCanvasApi("GET", `/api/projects/${encodeURIComponent(args.project_id)}/units`);
}

// server/src/protocol/tools/media/list-canvas-models.ts
async function handle42(_name, args, _deps) {
  const kind = typeof args.kind === "string" ? args.kind : "";
  const result = await callCanvasApi("GET", "/api/model-catalog");
  if (result.isError) return result;
  try {
    const parsed = JSON.parse(result.content[0].text);
    const data = parsed?.data ?? parsed;
    const list = Array.isArray(data?.models) ? data.models : Array.isArray(data?.items) ? data.items : [];
    const models = (kind ? list.filter((item) => String(item?.kind ?? item?.capability ?? "") === kind) : list).map(
      (item) => ({
        id: item?.id ?? item?.code ?? null,
        name: item?.name ?? null,
        kind: item?.kind ?? item?.capability ?? null,
        operations: item?.operations ?? null,
        available: item?.available ?? null
      })
    );
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              count: models.length,
              filters: kind ? { kind } : {},
              models,
              note: "These are the models the canvas itself can run. A model that is not listed cannot be used by run_generation."
            },
            null,
            2
          )
        }
      ]
    };
  } catch {
    return result;
  }
}

// server/src/protocol/tools/media/get-account-quota.ts
async function handle43(_name, _args, _deps) {
  const result = await callCanvasApi("GET", "/api/library/info");
  if (result.isError) return result;
  return result;
}

// server/src/protocol/tools/projects/share-canvas.ts
async function handle44(_name, args, _deps) {
  if (typeof args.canvas_id !== "string" || !args.canvas_id) {
    return { isError: true, content: [{ type: "text", text: "canvas_id is required." }] };
  }
  const body = {};
  if (args.revoke === true) body.enabled = false;
  if (typeof args.expires_in_days === "number" && args.expires_in_days > 0) {
    body.expiresInDays = args.expires_in_days;
  }
  return callCanvasApi("POST", `/api/canvas-projects/${encodeURIComponent(args.canvas_id)}/share`, body);
}

// server/src/protocol/tools/projects/get-sync-status.ts
async function handle45(_name, args, _deps) {
  if (typeof args.canvas_id !== "string" || !args.canvas_id) {
    return { isError: true, content: [{ type: "text", text: "canvas_id is required." }] };
  }
  return callCanvasApi("GET", `/api/canvas-projects/${encodeURIComponent(args.canvas_id)}/sync-status`);
}

// server/src/protocol/tools/registry.ts
var TOOL_HANDLERS = {
  // 项目
  list_canvas_projects: handle31,
  share_canvas: handle44,
  get_sync_status: handle45,
  get_canvas_project: handle30,
  create_canvas_project: handle28,
  delete_canvas_project: handle29,
  // 节点
  add_node: handle14,
  update_node: handle19,
  delete_node: handle15,
  duplicate_node: handle16,
  list_node_types: handle18,
  get_node_schema: handle17,
  // 连线
  connect_nodes: handle5,
  delete_connection: handle6,
  list_connections: handle7,
  // 生成
  run_generation: handle11,
  run_nodes: handle12,
  wait_for_task: handle13,
  get_task: handle8,
  list_assets: handle9,
  cancel_task: handle10,
  // 实时预览
  focus_canvas_node: handle25,
  click_canvas: handle20,
  canvas_page_snapshot: handle21,
  wait_for_ui: handle22,
  scroll_canvas: handle23,
  canvas_keyboard: handle24,
  get_canvas_snapshot: handle27,
  get_canvas_state: handle26,
  list_canvas_models: handle42,
  get_account_quota: handle43,
  // 编排
  apply_workflow: handle2,
  build_drama_workflow: handle3,
  export_workflow: handle4,
  apply_operations: handle,
  // 技能库
  list_skills: handle36,
  get_skill: handle32,
  list_skill_files: handle34,
  read_skill_file: handle37,
  search_skill_files: handle38,
  list_added_skills: handle33,
  set_skill_added: handle39,
  list_skill_presets: handle35,
  // 工作区
  list_workspace_projects: handle40,
  list_workspace_units: handle41
};
var TOOL_NAMES = Object.keys(TOOL_HANDLERS);

// server/src/protocol/mcp-protocol-server.ts
function compactSchemaNode(node) {
  if (Array.isArray(node)) return node.map(compactSchemaNode);
  if (!node || typeof node !== "object") return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "description") continue;
    out[key] = compactSchemaNode(value);
  }
  return out;
}
function compactToolForList(tool) {
  const description = String(tool?.description ?? "");
  const first = description.split(/(?<=[.!?。！？])\s/)[0] ?? description;
  const short = first.length > 72 ? `${first.slice(0, 71)}…` : first;
  return {
    name: tool.name,
    description: short,
    ...tool.inputSchema ? { inputSchema: compactSchemaNode(tool.inputSchema) } : {}
  };
}
async function handleMcpToolCall(name, args, hooks = {}) {
  const handler = TOOL_HANDLERS[name];
  if (!handler) return errorResult(`Unknown tool: ${name}`);
  const deps = { hooks, dispatch: (next, nextArgs) => handleMcpToolCall(next, nextArgs) };
  return handler(name, args ?? {}, deps);
}
function handleMcpRequest(req, res) {
  let body = "";
  req.on("data", (chunk) => body += chunk);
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
            capabilities: { tools: {} }
          }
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
      const target2 = activityTargetOf(args);
      const hooks = { target: (next) => Object.assign(target2, next) };
      if (typeof args.canvas_id === "string") setOpenTarget(args.canvas_id);
      publishAgentActivity({ tool: name, phase: "start", ...target2 });
      let result;
      try {
        result = await handleMcpToolCall(name, args, hooks);
      } catch (error) {
        publishAgentActivity({
          tool: name,
          phase: "settle",
          ...target2,
          ok: false,
          error: String(error?.message ?? error).slice(0, 200)
        });
        throw error;
      }
      publishAgentActivity({
        tool: name,
        phase: "settle",
        ...target2,
        ok: !result?.isError,
        error: result?.isError ? String(result?.content?.[0]?.text ?? "").slice(0, 200) : void 0
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
      return;
    }
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } }));
  });
}
var MCP_WAIT_MS = 9e4;
function waitForBackend(timeoutMs) {
  if (goPort) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    backendReady.then(() => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

// server/src/http/cookie-headers.ts
function embeddableSetCookie(values) {
  return values.map((value) => {
    let cookie = value.replace(/;\s*SameSite\s*=\s*(?:Lax|Strict)\b/gi, "; SameSite=None");
    if (!/;\s*SameSite\s*=/i.test(cookie)) cookie += "; SameSite=None";
    if (!/;\s*Secure\b/i.test(cookie)) cookie += "; Secure";
    return cookie;
  });
}
function embeddableResponseHeaders(headers) {
  const next = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === void 0) continue;
    if (key.toLowerCase() !== "set-cookie") {
      next[key] = value;
      continue;
    }
    next[key] = embeddableSetCookie(Array.isArray(value) ? value : [value]);
  }
  return next;
}

// server/src/http/cors-headers.ts
var LOOPBACK_ORIGIN = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i;
var LOCAL_SCHEME_ORIGIN = /^(?:file|app|vetta):\/\//i;
function isAllowedPluginOrigin(origin2) {
  if (typeof origin2 !== "string" || origin2.length === 0) return false;
  if (origin2 === "null") return true;
  return LOOPBACK_ORIGIN.test(origin2) || LOCAL_SCHEME_ORIGIN.test(origin2);
}
function corsHeadersFor(origin2) {
  if (!isAllowedPluginOrigin(origin2)) return null;
  return {
    "Access-Control-Allow-Origin": origin2,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin"
  };
}
function isPluginServicePath(pathname) {
  return pathname.startsWith("/bridge/") || pathname === "/__canvas" || pathname.startsWith("/__canvas/");
}

// server/src/http/service-routes.ts
import fs11 from "node:fs";
import path13 from "node:path";

// server/src/payload/preparation-progress-page.ts
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
function progressPage() {
  const failed = STATE.phase === "failed";
  const title = failed ? "运行时准备失败" : "正在准备 Open AI Canvas";
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
:root{color-scheme:light dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
background:#fafafa;color:#18181b;font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.wrap{width:min(560px,calc(100vw - 64px))}
h1{margin:0;font-size:17px;font-weight:600;letter-spacing:-.01em}
.sub{margin:0;color:#a1a1aa;font-size:12.5px;line-height:1.5}
.status{margin:28px 0 0;display:flex;align-items:baseline;justify-content:space-between;
font-size:12px;color:#52525b;gap:16px}
#stage{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.track{margin:9px 0 0;height:4px;border-radius:999px;background:#ececee;overflow:hidden}
.bar{height:100%;width:0;background:#18181b;transition:width .4s cubic-bezier(.4,0,.2,1)}
.bar.idle{animation:breathe 1.8s ease-in-out infinite}
@keyframes breathe{0%,100%{opacity:.2}50%{opacity:.65}}
.facts{margin:11px 0 0;display:flex;flex-wrap:wrap;gap:18px;color:#a1a1aa;font-size:12px;
font-variant-numeric:tabular-nums}
.facts span:empty{display:none}
.msg{margin:7px 0 0;color:#52525b;font-size:12px;line-height:1.55;word-break:break-word}
.actions{margin:24px 0 0;display:flex;gap:10px}
.log{margin:32px 0 0;color:#a1a1aa;font:11.5px/1.8 ui-monospace,SFMono-Regular,Menlo,monospace;
max-height:160px;overflow:hidden}
.log div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.err{margin:28px 0 0;color:#b91c1c;font:12px/1.65 ui-monospace,SFMono-Regular,Menlo,monospace;
white-space:pre-wrap;word-break:break-word}
button{margin:0;padding:8px 18px;border:0;border-radius:8px;background:#18181b;color:#fff;
font:inherit;font-size:13px;cursor:pointer}
button.ghost{background:transparent;color:#71717a;box-shadow:inset 0 0 0 1px #e4e4e7}
button[disabled]{opacity:.45;cursor:default}
@media (prefers-color-scheme:dark){
body{background:#09090b;color:#fafafa}
.track{background:#27272a}.bar{background:#fafafa}
button{background:#fafafa;color:#18181b}
button.ghost{background:transparent;color:#a1a1aa;box-shadow:inset 0 0 0 1px #3f3f46}
.err{color:#f87171}
}
</style>
</head>
<body>
<div class="wrap">
  <h1 id="title">${title}</h1>
  <p class="sub" id="sub">首次启动需要下载运行时载荷，完成后自动打开画布</p>
  <div class="status"><span id="stage">${escapeHtml(STATE.stage)}</span><span id="pct"></span></div>
  <div class="track"><div class="bar${STATE.totalBytes > 0 ? "" : " idle"}" id="bar"></div></div>
  <p class="msg" id="msg">${escapeHtml(STATE.message)}</p>
  <div class="facts">
    <span id="file"></span><span id="bytes"></span><span id="speed"></span>
    <span id="eta"></span><span id="elapsed"></span><span id="retries"></span><span id="host"></span>
  </div>
  <div class="log" id="log"></div>
  <pre class="err" id="err"${failed ? "" : " hidden"}>${escapeHtml(STATE.error ?? "")}</pre>
  <div class="actions"><button id="retry"${failed ? "" : " hidden"}>重试 / Retry</button><button id="copy" class="ghost">复制诊断信息</button></div>
</div>
<script>
const bar=document.getElementById('bar'),pct=document.getElementById('pct'),
stageEl=document.getElementById('stage'),bytesEl=document.getElementById('bytes'),
speedEl=document.getElementById('speed'),etaEl=document.getElementById('eta'),
fileEl=document.getElementById('file'),elapsedEl=document.getElementById('elapsed'),
retriesEl=document.getElementById('retries'),hostEl=document.getElementById('host'),
msgEl=document.getElementById('msg'),subEl=document.getElementById('sub'),
logEl=document.getElementById('log'),errEl=document.getElementById('err'),
titleEl=document.getElementById('title'),retry=document.getElementById('retry'),
copy=document.getElementById('copy');
let last=null;
function fmt(n){if(!n)return '0 B';if(n<1024)return n+' B';
if(n<1048576)return (n/1024).toFixed(0)+' KB';
if(n<1073741824)return (n/1048576).toFixed(1)+' MB';
return (n/1073741824).toFixed(2)+' GB'}
function dur(s){if(!s||s<1)return '';if(s<60)return s+' 秒';
const m=Math.floor(s/60),r=s%60;return r?m+' 分 '+r+' 秒':m+' 分'}
function render(p){
  last=p;
  stageEl.textContent=p.stage||'';
  msgEl.textContent=p.message||'';
  fileEl.textContent=p.fileName||'';
  if(p.totalBytes>0){
    bar.classList.remove('idle');
    bar.style.width=p.percent+'%';
    pct.textContent=Math.round(p.percent)+'%';
    bytesEl.textContent=fmt(p.receivedBytes)+' / '+fmt(p.totalBytes);
  }else{
    // 总长度还不知道时也不能看着像死机：条动起来，右侧给出已收到的字节。
    bar.classList.add('idle');bar.style.width='100%';
    pct.textContent=p.receivedBytes?fmt(p.receivedBytes):'';
    bytesEl.textContent=p.receivedBytes?fmt(p.receivedBytes)+' 已接收':'';
  }
  speedEl.textContent=p.speed>0?fmt(p.speed)+'/s':'';
  etaEl.textContent=p.etaSeconds>0?'剩余约 '+dur(p.etaSeconds):'';
  elapsedEl.textContent=p.elapsedSeconds?'已用 '+dur(p.elapsedSeconds):'';
  retriesEl.textContent=p.attempts>1||p.retries?'尝试 '+p.attempts+' 次 / 重试 '+p.retries+' 次':'';
  hostEl.textContent=p.endpoint?(p.endpoint+(p.source&&p.source!=='直连'?' · '+p.source:'')):'';
  logEl.innerHTML='';
  (p.log||[]).forEach(function(e){const d=document.createElement('div');d.textContent=e.text;logEl.appendChild(d)});
}
async function tick(){
  try{
    const r=await fetch('/__canvas/progress',{cache:'no-store'});
    // 就绪那一刻代理会把所有路径交给画布应用，这里再拿到的是 HTML 而不是进度 JSON：
    // 这本身就是「可以进画布了」的信号，直接跳转，别把人留在进度页上。
    const type=r.headers.get('content-type')||'';
    if(!r.ok||!type.includes('json')){location.replace('/');return}
    const p=await r.json();
    if(p.phase==='ready'){location.replace('/');return}
    render(p);
    if(p.phase==='failed'){
      titleEl.textContent='运行时准备失败';
      errEl.hidden=false;errEl.textContent=p.error||'未知错误';
      retry.hidden=false;retry.disabled=false;
      return;
    }
    retry.hidden=true;
  }catch(e){}
  setTimeout(tick,1000);
}
retry.onclick=async function(){
  retry.disabled=true;
  try{await fetch('/__canvas/retry',{method:'POST'})}catch(e){}
  location.reload();
};
copy.onclick=async function(){
  const text=JSON.stringify(last||{},null,2);
  try{await navigator.clipboard.writeText(text);copy.textContent='已复制'}catch(e){copy.textContent='复制失败'}
  setTimeout(function(){copy.textContent='复制诊断信息'},1600);
};
tick();
</script>
</body>
</html>`;
}

// server/src/payload/preparation-orchestrator.ts
import path10 from "node:path";

// server/src/payload/payload-installation.ts
import fs8 from "node:fs";
import path7 from "node:path";

// server/src/payload/payload-archive.ts
import fs7 from "node:fs";
import path6 from "node:path";
import zlib from "node:zlib";
import crypto4 from "node:crypto";
function hashFile(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto4.createHash("sha256");
    fs7.createReadStream(file).on("data", (chunk) => hash.update(chunk)).on("error", reject).on("end", () => resolve(hash.digest("hex")));
  });
}
function findEndOfCentralDirectory(buffer2) {
  const floor = Math.max(0, buffer2.length - 66 * 1024);
  for (let offset = buffer2.length - 22; offset >= floor; offset--) {
    if (buffer2.readUInt32LE(offset) === 101010256) return offset;
  }
  return -1;
}
function readExactly(fd, position, length) {
  const buffer2 = Buffer.allocUnsafe(length);
  let filled = 0;
  while (filled < length) {
    const bytes = fs7.readSync(fd, buffer2, filled, length - filled, position + filled);
    if (bytes <= 0) throw new Error(`载荷文件意外结束（offset ${position + filled}）`);
    filled += bytes;
  }
  return buffer2;
}
function copyRangeInto(archive, start, length, target2) {
  return new Promise((resolve, reject) => {
    const source = fs7.createReadStream(archive, { start, end: start + length - 1 });
    const sink = fs7.createWriteStream(target2);
    sink.on("finish", () => resolve());
    sink.on("error", reject);
    source.on("error", reject);
    source.pipe(sink);
  });
}
function inflateRangeInto(archive, start, length, target2) {
  return new Promise((resolve, reject) => {
    const source = fs7.createReadStream(archive, { start, end: start + length - 1 });
    const inflate = zlib.createInflateRaw();
    const sink = fs7.createWriteStream(target2);
    sink.on("finish", () => resolve());
    sink.on("error", reject);
    inflate.on("error", reject);
    source.on("error", reject);
    source.pipe(inflate).pipe(sink);
  });
}
async function extractZip(archive, destDir) {
  const fd = fs7.openSync(archive, "r");
  let directory;
  let total;
  try {
    const size = fs7.fstatSync(fd).size;
    const tailLength = Math.min(size, 66 * 1024);
    const tail = readExactly(fd, size - tailLength, tailLength);
    const eocd = findEndOfCentralDirectory(tail);
    if (eocd < 0) throw new Error("载荷不是有效的 ZIP：找不到中央目录");
    total = tail.readUInt16LE(eocd + 10);
    const directorySize2 = tail.readUInt32LE(eocd + 12);
    const directoryOffset = tail.readUInt32LE(eocd + 16);
    if (total === 65535 || directoryOffset === 4294967295) throw new Error("暂不支持 ZIP64 格式的载荷");
    directory = readExactly(fd, directoryOffset, directorySize2);
  } finally {
    fs7.closeSync(fd);
  }
  const root = path6.resolve(destDir);
  const archiveFd = fs7.openSync(archive, "r");
  let cursor = 0;
  try {
    for (let index = 0; index < total; index++) {
      if (directory.readUInt32LE(cursor) !== 33639248) throw new Error("载荷 ZIP 中央目录损坏");
      const method = directory.readUInt16LE(cursor + 10);
      const compressedSize = directory.readUInt32LE(cursor + 20);
      const uncompressedSize = directory.readUInt32LE(cursor + 24);
      const nameLength = directory.readUInt16LE(cursor + 28);
      const extraLength = directory.readUInt16LE(cursor + 30);
      const commentLength = directory.readUInt16LE(cursor + 32);
      const localOffset = directory.readUInt32LE(cursor + 42);
      const name = directory.toString("utf8", cursor + 46, cursor + 46 + nameLength);
      cursor += 46 + nameLength + extraLength + commentLength;
      if (name.endsWith("/")) continue;
      const target2 = path6.resolve(root, name);
      if (target2 !== root && !target2.startsWith(root + path6.sep)) {
        throw new Error(`载荷条目越出目标目录：${name}`);
      }
      const localNameLength = readExactly(archiveFd, localOffset + 26, 2).readUInt16LE(0);
      const localExtraLength = readExactly(archiveFd, localOffset + 28, 2).readUInt16LE(0);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      fs7.mkdirSync(path6.dirname(target2), { recursive: true });
      if (compressedSize === 0) {
        fs7.writeFileSync(target2, Buffer.alloc(0));
      } else if (method === 0) {
        await copyRangeInto(archive, dataStart, compressedSize, target2);
      } else if (method === 8) {
        await inflateRangeInto(archive, dataStart, compressedSize, target2);
      } else {
        throw new Error(`不支持的 ZIP 压缩方式：${method}`);
      }
      if (uncompressedSize && fs7.statSync(target2).size !== uncompressedSize) {
        throw new Error(`载荷条目大小不符：${name}`);
      }
    }
  } finally {
    fs7.closeSync(archiveFd);
  }
}

// server/src/payload/payload-installation.ts
async function stageArchive(spec, staging, label, approximateMB) {
  const archive = `${staging}.zip`;
  fs8.mkdirSync(path7.dirname(staging), { recursive: true });
  resetTransfer(spec.file, approximateMB * 1024 * 1024);
  STATE.error = null;
  STATE.retries = 0;
  const local = findLocalFile(spec.file);
  let localReady = false;
  if (local) {
    setStage("verifying", `使用本地${label}`, `正在校验本地${label}完整性`);
    note(`发现本地${label}：${local}`);
    fs8.copyFileSync(local, archive);
    STATE.receivedBytes = statSize(archive);
    STATE.totalBytes = STATE.receivedBytes;
    if (await hashFile(archive) === spec.sha256) {
      note(`本地${label}校验通过，不再联网`);
      localReady = true;
    } else {
      fs8.rmSync(archive, { force: true });
      note(`本地${label} sha256 不匹配，改为从远程来源下载`);
    }
  }
  const startedAt = Date.now();
  if (!localReady) {
    const candidates = candidateUrls(spec.file);
    setStage("downloading", `下载${label}`, `首次启动，正在下载${label}（约 ${approximateMB} MB）`);
    note(`候选下载来源 ${candidates.length} 个`);
    let lastError = await downloadFromCandidates(candidates, archive);
    if (lastError && apiFallbackAllowed()) {
      const asset = await resolveAssetUrl(spec.file);
      if (asset) lastError = await downloadFromCandidates([asset], archive);
    }
    if (lastError) {
      const wrapped = describeFailure(lastError);
      wrapped.code = "payload-unreachable";
      throw wrapped;
    }
  }
  setStage("verifying", "校验完整性", `正在校验${label}完整性`);
  const digest = await hashFile(archive);
  if (digest !== spec.sha256) {
    fs8.rmSync(archive, { force: true });
    for (let index = 0; index < DOWNLOAD_CHUNKS; index += 1) fs8.rmSync(partPath(archive, index), { force: true });
    const mismatch = new Error(`${label} sha256 不匹配：期望 ${spec.sha256}，实际 ${digest}`);
    mismatch.code = "payload-checksum-mismatch";
    throw mismatch;
  }
  const megabytes = (fs8.statSync(archive).size / 1048576).toFixed(1);
  note(`下载完成（${megabytes} MB，用时 ${Math.round((Date.now() - startedAt) / 1e3)}s），开始解包`);
  setStage("extracting", `解包${label}`, `正在解包${label}（${megabytes} MB）`);
  const extractStartedAt = Date.now();
  fs8.rmSync(staging, { recursive: true, force: true });
  try {
    await extractZip(archive, staging);
  } catch (err) {
    err.code = "payload-extract-failed";
    throw err;
  }
  fs8.rmSync(archive, { force: true });
  note(`${label}已解包到 ${staging}（${Math.round((Date.now() - extractStartedAt) / 1e3)}s）`);
}
function megabytesOf(spec, fallback) {
  return spec.bytes > 0 ? Math.round(spec.bytes / (1024 * 1024)) : fallback;
}
var PAYLOAD_MARKER = ".payload.json";
function writePayloadMarker(directory, spec) {
  const marker = {
    payloadVersion: MANIFEST.payloadVersion,
    upstream: MANIFEST.upstream ?? null,
    platform: PLATFORM,
    file: spec?.file ?? "",
    sha256: spec?.sha256 ?? "",
    source: MANIFEST.source,
    installedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  try {
    fs8.writeFileSync(path7.join(directory, PAYLOAD_MARKER), `${JSON.stringify(marker, null, 2)}
`);
  } catch (err) {
    note(`安装标记写入失败（不影响运行）：${err.message}`);
  }
  return marker;
}
function readPayloadMarker(directory) {
  if (!directory) return null;
  try {
    return JSON.parse(fs8.readFileSync(path7.join(directory, PAYLOAD_MARKER), "utf8"));
  } catch {
    return null;
  }
}
async function provisionPayload(spec) {
  const staging = `${PROVISION_DIR}.partial`;
  await stageArchive(spec, staging, "运行时载荷", megabytesOf(spec, 200));
  const binary = path7.join(staging, BINARY_NAME);
  if (!fs8.existsSync(binary)) {
    throw codedError("payload-extract-failed", `载荷里没有后端可执行文件 ${BINARY_NAME}`);
  }
  fs8.chmodSync(binary, 493);
  writePayloadMarker(staging, spec);
  fs8.rmSync(PROVISION_DIR, { recursive: true, force: true });
  fs8.renameSync(staging, PROVISION_DIR);
  note(`运行时已就绪：${PROVISION_DIR}`);
}
function hasAgentRuntime(dir) {
  return fs8.existsSync(path7.join(dir, "pi-runtime", "agent-runtime.mjs"));
}
async function provisionAgentRuntime(spec) {
  const staging = `${AGENT_DIR}.partial`;
  await stageArchive(spec, staging, "创作 Agent 运行时", megabytesOf(spec, 80));
  const nodeBin = path7.join(staging, "node", "bin", NODE_BINARY_NAME);
  if (fs8.existsSync(nodeBin)) fs8.chmodSync(nodeBin, 493);
  fs8.rmSync(AGENT_DIR, { recursive: true, force: true });
  fs8.renameSync(staging, AGENT_DIR);
  note(`创作 Agent 运行时已就绪：${AGENT_DIR}`);
}
async function resolveAgentDir() {
  if (AGENT_DIR && hasAgentRuntime(AGENT_DIR)) {
    note(`复用已就绪的创作 Agent 运行时 ${AGENT_DIR}`);
    return AGENT_DIR;
  }
  if (Object.keys(MANIFEST.platforms).length === 0) {
    try {
      await loadManifest();
    } catch (err) {
      note(`发布清单不可用，创作 Agent 功能不可用：${err.message}`);
      return null;
    }
  }
  const spec = MANIFEST.platforms[PLATFORM]?.agent;
  if (!spec || !SHA256_RE.test(spec.sha256)) {
    note(`当前平台 ${PLATFORM} 暂无创作 Agent 载荷，Agent 功能不可用`);
    return null;
  }
  try {
    await provisionAgentRuntime(spec);
    return AGENT_DIR;
  } catch (err) {
    note(`创作 Agent 运行时准备失败（Agent 功能将不可用）：${err.message}`);
    return null;
  }
}
function resolveNodeBin(agentDir) {
  const bundled = path7.join(agentDir, "node", "bin", NODE_BINARY_NAME);
  if (fs8.existsSync(bundled)) return bundled;
  const version = process.versions.node ?? "0.0.0";
  const [major = 0, minor = 0] = version.split(".").map((part) => Number.parseInt(part, 10) || 0);
  if (major > 22 || major === 22 && minor >= 19) return process.execPath;
  note(`宿主 node ${version} 低于 pi 要求的 22.19.0，载荷又未提供 node；Agent 任务可能起不来`);
  return "";
}
async function resolveRuntimeDir() {
  if (hasPayload(BUNDLED_DIR)) {
    note("使用包内自带运行时");
    return BUNDLED_DIR;
  }
  if (!TARGET_PLATFORMS.includes(PLATFORM)) throw unsupportedPlatformError();
  await loadManifest();
  const spec = MANIFEST.platforms[PLATFORM]?.payload;
  if (!spec) throw unsupportedPlatformError();
  if (hasPayload(PROVISION_DIR)) {
    note(`复用已就绪的运行时 ${PROVISION_DIR}`);
    return PROVISION_DIR;
  }
  await provisionPayload(spec);
  return PROVISION_DIR;
}

// server/src/core/runtime-pointing.ts
import path9 from "node:path";

// server/src/core/web-bundle.ts
import fs9 from "node:fs";
import path8 from "node:path";
function webIndexPath() {
  return WEB_DIST ? path8.join(WEB_DIST, "index.html") : null;
}
function hasWebBundle() {
  const index = webIndexPath();
  return Boolean(index) && fs9.existsSync(index);
}

// server/src/core/runtime-pointing.ts
function pointRuntimeAt(serverDir) {
  setRuntimePaths({
    serverDir,
    goBinary: path9.join(serverDir, BINARY_NAME),
    webDist: path9.join(serverDir, "web-dist")
  });
  if (!hasWebBundle()) {
    throw codedError("web-bundle-missing", `载荷里没有前端产物 ${path9.join(serverDir, "web-dist", "index.html")}`);
  }
  setRuntimePaths({
    piRuntime: path9.join(serverDir, "pi-runtime"),
    pluginPackages: path9.join(serverDir, "plugin-packages")
  });
}

// server/src/payload/preparation-orchestrator.ts
var preparing = false;
async function prepareRuntime() {
  if (preparing || STATE.phase === "ready") return;
  preparing = true;
  try {
    STATE.phase = "starting";
    STATE.message = "正在检查运行时";
    clearFailure();
    const serverDir = await resolveRuntimeDir();
    pointRuntimeAt(serverDir);
    const agentDir = await resolveAgentDir();
    if (agentDir) {
      setRuntimePaths({ piRuntime: path10.join(agentDir, "pi-runtime"), nodeBin: resolveNodeBin(agentDir) });
    }
    STATE.phase = "starting-backend";
    STATE.message = "正在启动后端";
    await reserveBackendPort();
    startBackend();
  } catch (error) {
    fail(error?.code ?? "prepare-failed", error?.message ?? String(error), "运行时准备");
    console.error(`[open-ai-canvas] 运行时准备失败（${STATE.code}）：${STATE.error}`);
  } finally {
    preparing = false;
  }
}

// server/src/payload/payload-update.ts
import path11 from "node:path";
var UPGRADE_READY_TIMEOUT_MS = 12e4;
var ROLLBACK_READY_TIMEOUT_MS = 6e4;
var upgrading = false;
function assertIdleForUpgrade() {
  if (upgrading) throw codedError("payload-upgrade-busy", "已有一轮升级在进行，等它结束再试");
  if (STATE.phase === "installing" || STATE.phase === "starting" || STATE.phase === "starting-backend") {
    throw codedError("payload-upgrade-busy", "运行时正在准备，稍后再试");
  }
}
function installedDir() {
  return PROVISION_DIR && hasPayload(PROVISION_DIR) ? PROVISION_DIR : null;
}
async function checkPayloadUpdate() {
  const bundled = hasPayload(BUNDLED_DIR);
  const installed = readPayloadMarker(installedDir()) ?? readPayloadMarker(BUNDLED_DIR);
  const base = {
    bundled,
    platform: PLATFORM,
    current: MANIFEST.payloadVersion || "",
    installed,
    checkedAt: Date.now()
  };
  if (bundled) {
    return {
      ...base,
      available: base.current,
      upstream: { current: MANIFEST.upstream?.tag ?? null, available: MANIFEST.upstream?.tag ?? null },
      upgradeAvailable: false,
      note: "运行时随插件发布，更新插件即更新画布"
    };
  }
  if (!TARGET_PLATFORMS.includes(PLATFORM)) throw unsupportedPlatformError();
  const peeked = await peekManifest();
  const spec = peeked.platforms[PLATFORM]?.payload;
  const available = spec ? peeked.payloadVersion : "";
  const running2 = installedDir();
  return {
    ...base,
    available,
    upstream: { current: MANIFEST.upstream?.tag ?? null, available: peeked.upstream?.tag ?? null },
    // 版本号不同要升；版本号相同但目录不在（上次没装成）也要升，否则会一直停在「可更新」之外。
    upgradeAvailable: Boolean(available) && (available !== base.current || !running2),
    note: spec ? void 0 : `发布清单里没有 ${PLATFORM} 的载荷`
  };
}
async function runUpgradePayload() {
  if (hasPayload(BUNDLED_DIR)) {
    throw codedError("payload-bundled", "运行时随插件发布，请更新插件后再试");
  }
  if (!TARGET_PLATFORMS.includes(PLATFORM)) throw unsupportedPlatformError();
  const peeked = await peekManifest();
  const spec = peeked.platforms[PLATFORM]?.payload;
  if (!spec) throw unsupportedPlatformError();
  const previous = {
    payloadVersion: MANIFEST.payloadVersion,
    upstream: MANIFEST.upstream ?? null,
    platforms: MANIFEST.platforms,
    source: MANIFEST.source,
    dir: installedDir()
  };
  if (peeked.payloadVersion === previous.payloadVersion && previous.dir) {
    return { upgraded: false, payloadVersion: previous.payloadVersion, note: "当前已是最新版本" };
  }
  clearFailure();
  setStage("downloading", "更新运行时", `发现新运行时 ${peeked.payloadVersion}，正在准备`);
  note(`检查到新运行时 ${peeked.payloadVersion}（当前 ${previous.payloadVersion || "未安装"}）`);
  applyManifest(peeked, peeked.source);
  let restarted = false;
  try {
    if (!hasPayload(PROVISION_DIR)) await provisionPayload(spec);
    pointRuntimeAt(PROVISION_DIR);
    const agentDir = await resolveAgentDir();
    if (agentDir) {
      setRuntimePaths({ piRuntime: path11.join(agentDir, "pi-runtime"), nodeBin: resolveNodeBin(agentDir) });
    }
    restarted = true;
    await restartBackend();
    if (!await waitForBackendPort(UPGRADE_READY_TIMEOUT_MS)) {
      throw codedError("payload-upgrade-timeout", `新运行时后端未在 ${UPGRADE_READY_TIMEOUT_MS / 1e3} 秒内就绪`);
    }
    note(`运行时已切换到 ${peeked.payloadVersion}${peeked.upstream?.tag ? `（上游 ${peeked.upstream.tag}）` : ""}`);
    return {
      upgraded: true,
      from: previous.payloadVersion,
      to: peeked.payloadVersion,
      upstream: peeked.upstream?.tag ?? null,
      payloadVersion: peeked.payloadVersion
    };
  } catch (error) {
    const code = error?.code ?? "payload-upgrade-failed";
    const detail = error?.message ?? String(error);
    note(`运行时升级失败：${detail}`);
    if (!previous.payloadVersion) {
      fail(code, detail, "运行时升级");
      throw error;
    }
    applyManifest(
      { payloadVersion: previous.payloadVersion, upstream: previous.upstream, platforms: previous.platforms },
      previous.source
    );
    if (!previous.dir) {
      fail(code, detail, "运行时升级");
      throw error;
    }
    pointRuntimeAt(previous.dir);
    let rolledBack = false;
    if (restarted) {
      try {
        await restartBackend();
        rolledBack = await waitForBackendPort(ROLLBACK_READY_TIMEOUT_MS);
      } catch (rollbackError) {
        note(`回滚重启失败：${rollbackError?.message ?? String(rollbackError)}`);
      }
    }
    if (!rolledBack) fail(code, detail, "运行时升级");
    return {
      upgraded: false,
      rolledBack,
      code,
      error: detail,
      payloadVersion: previous.payloadVersion
    };
  }
}
async function upgradePayload() {
  assertIdleForUpgrade();
  upgrading = true;
  try {
    return await runUpgradePayload();
  } finally {
    upgrading = false;
  }
}

// server/src/bridge/feature-defaults-body.ts
var LOCAL_DEFAULTS = {
  imageWorkbenchEnabled: true,
  videoWorkbenchEnabled: true,
  frontendModelsEnabled: true
};
function seededFeatureRequest(features) {
  const next = { ...features, ...LOCAL_DEFAULTS };
  delete next.configured;
  delete next.updatedBy;
  delete next.updatedAt;
  return next;
}

// server/src/bridge/feature-defaults.ts
var seeded = false;
async function seedLocalFeatureDefaults(features) {
  if (seeded || features.configured === true) return void 0;
  seeded = true;
  const { status, body } = await rawCanvasApi("PATCH", "/api/admin/settings/features", seededFeatureRequest(features)).catch(
    () => ({
      status: 0,
      body: null
    })
  );
  const written = body?.data?.features;
  if (status !== 200 || !written) {
    console.warn(`[open-ai-canvas] feature defaults not seeded (status ${status})`);
    return void 0;
  }
  console.log("[open-ai-canvas] seeded local feature defaults: image/video workbench, frontend model catalog");
  return written;
}

// server/src/bridge/registration-defaults-body.ts
function registrationPatchFor(settings) {
  const verificationUsable = settings.smsAndEmailRegistration === true || settings.emailEnabled === true || settings.smsLogin === true;
  if (settings.registrationEnabled === true && (verificationUsable || settings.emailVerificationRequired !== true)) {
    return null;
  }
  return {
    enabled: true,
    ...settings.emailRequired === true ? { emailRequired: false } : {},
    emailVerificationRequired: false
  };
}

// server/src/bridge/bridge-channel-pin.ts
var BRIDGE_CHANNEL_PREFIX = "youth-bridge-";
function desiredChannelBaseUrl(pinOrigin) {
  return `${String(pinOrigin).replace(/\/+$/, "")}/bridge/v1`;
}
function pinChannelOrigin(body, pinOrigin) {
  if (!pinOrigin || !body || typeof body !== "object") return body;
  return { ...body, baseUrl: desiredChannelBaseUrl(pinOrigin) };
}
function pickBridgeChannels(rows) {
  return rows.filter((row) => typeof row?.name === "string" && row.name.startsWith(BRIDGE_CHANNEL_PREFIX));
}
function channelsToRepin(rows, pinOrigin) {
  const want = desiredChannelBaseUrl(pinOrigin);
  return pickBridgeChannels(rows).filter((row) => (row.baseUrl ?? "") !== want);
}
function repinPayload(row, pinOrigin) {
  return {
    ...row.websiteId ? { websiteId: row.websiteId } : {},
    ...row.updatedAt ? { expectedUpdatedAt: row.updatedAt } : {},
    name: row.name,
    baseUrl: desiredChannelBaseUrl(pinOrigin),
    apiFormat: "openai",
    enabled: true
  };
}

// server/src/bridge/bridge-channel-repin.ts
var repaired = false;
async function reconcileBridgeChannelOrigin(pinOrigin) {
  if (repaired || !pinOrigin) return false;
  const listed = await rawCanvasApi("GET", "/api/admin/channels?page=1&limit=100").catch(() => null);
  if (!listed || listed.status !== 200) return false;
  const rows = listed.body?.data?.channels ?? [];
  const stale = channelsToRepin(rows, pinOrigin);
  if (stale.length === 0) {
    repaired = true;
    return false;
  }
  let changed = false;
  for (const row of stale) {
    const patched = await rawCanvasApi("PATCH", `/api/admin/channels/${row.id}`, repinPayload(row, pinOrigin)).catch(
      () => null
    );
    if (patched?.status === 200) {
      changed = true;
      console.log(`[open-ai-canvas] repinned ${row.name} to ${desiredChannelBaseUrl(pinOrigin)}`);
    }
  }
  if (changed) repaired = true;
  return changed;
}

// server/src/bridge/local-defaults.ts
var applied = false;
async function applyLocalDefaults(pinOrigin) {
  if (applied || !SESSION_TOKEN) return;
  const features = await rawCanvasApi("GET", "/api/features").catch(() => null);
  const featureBody = features?.status === 200 ? features.body?.data?.features : void 0;
  if (featureBody && featureBody.configured !== true) {
    const seeded2 = await rawCanvasApi("PATCH", "/api/admin/settings/features", seededFeatureRequest(featureBody)).catch(
      () => null
    );
    if (seeded2?.status === 200) console.log("[open-ai-canvas] seeded local feature defaults");
  }
  const auth = await rawCanvasApi("GET", "/api/auth/settings").catch(() => null);
  const authBody = auth?.status === 200 ? auth.body?.data : void 0;
  if (authBody) {
    const patch = registrationPatchFor(authBody);
    if (patch) {
      const written = await rawCanvasApi("PATCH", "/api/admin/settings/registration", patch).catch(() => null);
      if (written?.status === 200) {
        console.log("[open-ai-canvas] registration made usable on this machine (no verification channel)");
      }
    }
  }
  if (pinOrigin) {
    const repinned = await reconcileBridgeChannelOrigin(pinOrigin).catch(() => false);
    if (repinned) console.log("[open-ai-canvas] bridge channel baseUrl repinned to the stable origin");
  }
  applied = true;
}

// server/src/bridge/host-model-bridge.ts
import crypto6 from "node:crypto";
import fs10 from "node:fs";
import path12 from "node:path";

// server/src/canvas/canvas-catalog.ts
import http3 from "node:http";
var KINDS = ["text", "image", "video", "audio"];
var RATIO = /^\d+\s*:\s*\d+$/;
var TASK_TYPE = {
  text: "canvas_text",
  image: "canvas_image",
  video: "canvas_video",
  audio: "canvas_audio"
};
function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") {
    const record = value;
    for (const key of ["data", "items", "models", "list"]) {
      if (Array.isArray(record[key])) return record[key];
    }
  }
  return [];
}
function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function text(value) {
  return typeof value === "string" ? value.trim() : "";
}
function stringList(value) {
  return asArray(value).map((item) => typeof item === "string" ? item.trim() : "").filter((item) => item.length > 0);
}
function numberList(value) {
  return asArray(value).map((item) => typeof item === "number" ? item : Number(text(item))).filter((item) => Number.isFinite(item) && item > 0);
}
function uniq(items) {
  return [...new Set(items)];
}
function kindOf(raw) {
  const capability = text(raw.capability).toLowerCase();
  if (capability === "chat") return "text";
  return KINDS.includes(capability) ? capability : null;
}
function optionValues(spec, name) {
  const options = asRecord(spec.options);
  return stringList(asRecord(options[name]).values);
}
function normalizeCanvasCatalog(raw) {
  const models = [];
  const envelope = asRecord(raw);
  const data = asRecord(envelope.data);
  const listSource = Array.isArray(raw) ? raw : Object.keys(data).length > 0 ? data : envelope;
  for (const entry of asArray(listSource)) {
    const record = asRecord(entry);
    const id = text(record.id);
    const kind = kindOf(record);
    if (!id || !kind) continue;
    const spec = asRecord(record.capabilitySpec);
    const profiles = asArray(record.capabilityProfiles).map(asRecord);
    const operations = uniq([...stringList(spec.operations), ...profiles.flatMap((profile) => stringList(profile.operations))]);
    const tiers = asArray(record.priceTiers).map(asRecord);
    const selectors = tiers.map((tier) => asRecord(tier.selector));
    const resolutions = uniq([
      ...selectors.flatMap((selector) => [
        text(selector.quality),
        text(selector.vquality),
        text(selector.imageResolution),
        text(selector.resolution)
      ]),
      ...optionValues(spec, "quality"),
      ...optionValues(spec, "vquality"),
      ...optionValues(spec, "imageResolution")
    ]).filter((value) => value && value !== "auto" && value !== "any");
    const aspectRatios = uniq([
      ...selectors.map((selector) => text(selector.aspectRatio)),
      ...selectors.map((selector) => text(selector.size)),
      ...optionValues(spec, "aspectRatio"),
      ...optionValues(spec, "size")
    ]).filter((value) => RATIO.test(value));
    const videoSeconds = uniq([
      ...tiers.map((tier) => typeof tier.videoSeconds === "number" ? tier.videoSeconds : Number(text(tier.videoSeconds))),
      ...selectors.map((selector) => Number(text(selector.videoSeconds))),
      ...numberList(asRecord(asRecord(spec.options).videoSeconds).values)
    ]).filter((seconds) => Number.isFinite(seconds) && seconds > 0).sort((a, b) => a - b);
    models.push({
      id,
      code: text(record.code) || id,
      name: text(record.name) || text(record.code) || id,
      description: text(record.description),
      kind,
      operations,
      available: record.available === true,
      resolutions,
      videoSeconds,
      aspectRatios
    });
  }
  models.sort((a, b) => a.name.localeCompare(b.name));
  const counts = { text: 0, image: 0, video: 0, audio: 0 };
  for (const model of models) counts[model.kind] += 1;
  return { models, counts };
}
async function readCanvasCatalog() {
  const result = await rawCanvasApi("GET", "/api/models");
  if (result.status !== 200) return result;
  return { status: 200, body: normalizeCanvasCatalog(result.body) };
}
function buildCanvasTaskBody(request) {
  const options = request.options && typeof request.options === "object" ? request.options : {};
  const body = {
    type: TASK_TYPE[request.kind],
    operation: request.operation,
    prompt: request.prompt,
    logicalModelId: request.logicalModelId,
    input: { mode: request.kind, prompt: request.prompt, config: options }
  };
  if (request.projectId) body.projectId = request.projectId;
  return body;
}
async function createCanvasTask(request) {
  const result = await rawCanvasApi("POST", "/api/tasks", buildCanvasTaskBody(request));
  return result;
}
var RESOURCE_FILE = /^\/api\/resources\/([^/]+)\/file/;
function normalizeCanvasTask(raw) {
  const record = asRecord(raw);
  const task = asRecord(record.data) && Object.keys(asRecord(record.data)).length > 0 ? asRecord(record.data) : record;
  const previewUrl = text(task.previewUrl) || text(task.previewURL);
  const previewKind = text(task.previewKind) || "image";
  const artifacts = [];
  if (previewUrl) {
    const match = previewUrl.match(RESOURCE_FILE);
    if (match) {
      artifacts.push({ resourceId: match[1], url: `/bridge/media/${match[1]}`, kind: previewKind });
    } else if (/^https?:\/\//.test(previewUrl)) {
      artifacts.push({ url: previewUrl, kind: previewKind });
    }
  }
  const progress = typeof task.progress === "number" ? task.progress : Number(text(task.progress)) || 0;
  return {
    id: text(task.id),
    kind: text(task.type).replace(/^canvas_/, ""),
    status: text(task.status).toLowerCase(),
    progress: Number.isFinite(progress) ? progress : 0,
    stage: text(task.stage),
    ...text(task.error) ? { error: text(task.error) } : {},
    artifacts
  };
}
async function readCanvasTask(taskId) {
  const result = await rawCanvasApi("GET", `/api/tasks/${encodeURIComponent(taskId)}`);
  if (result.status !== 200) return result;
  return { status: 200, body: normalizeCanvasTask(result.body) };
}
function streamCanvasResource(resourceId, res) {
  if (!SESSION_TOKEN || !goPort) {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "Canvas is not ready", code: "canvas-unreachable" } }));
    return;
  }
  const upstream = http3.request(
    {
      hostname: "127.0.0.1",
      port: goPort,
      path: `/api/resources/${encodeURIComponent(resourceId)}/file`,
      method: "GET",
      headers: { Cookie: `open_ai_canvas_session=${SESSION_TOKEN}` }
    },
    (source) => {
      const headers = { "Content-Type": source.headers["content-type"] || "application/octet-stream" };
      for (const key of ["content-length", "etag", "last-modified"]) {
        const value = source.headers[key];
        if (typeof value === "string") headers[key] = value;
      }
      res.writeHead(source.statusCode || 502, headers);
      source.pipe(res);
    }
  );
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "Canvas resource unavailable", code: "canvas-unreachable" } }));
  });
  res.on("close", () => upstream.destroy());
  upstream.end();
}

// server/src/bridge/media-bridge-queue.ts
import crypto5 from "node:crypto";
var jobs = /* @__PURE__ */ new Map();
var IMAGE_WAIT_MS = 3e5;
var VIDEO_WAIT_MS = 6e5;
var blobs = /* @__PURE__ */ new Map();
function storeMediaBlob(mimeType, base64) {
  const data = Buffer.from(base64, "base64");
  if (data.length === 0) return null;
  const id = `blob-${crypto5.randomUUID()}`;
  blobs.set(id, { mimeType: mimeType || "application/octet-stream", data, at: Date.now() });
  while (blobs.size > 24) {
    const oldest = [...blobs.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (!oldest) break;
    blobs.delete(oldest[0]);
  }
  return id;
}
function readMediaBlob(id) {
  const blob = blobs.get(id);
  return blob ? { mimeType: blob.mimeType, data: blob.data } : null;
}
function enqueueMediaJob(input) {
  const id = `media-${crypto5.randomUUID()}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      jobs.delete(id);
      reject(new Error("host-media-timeout: 宿主没有在限定时间内完成这次生成"));
    }, input.kind === "video" ? VIDEO_WAIT_MS : IMAGE_WAIT_MS);
    timer.unref?.();
    jobs.set(id, {
      id,
      kind: input.kind,
      prompt: input.prompt,
      model: input.model,
      ...input.size ? { size: input.size } : {},
      ...input.aspectRatio ? { aspectRatio: input.aspectRatio } : {},
      ...input.resolution ? { resolution: input.resolution } : {},
      ...input.seconds ? { seconds: input.seconds } : {},
      createdAt: Date.now(),
      assigned: false,
      resolve,
      reject,
      timer
    });
  });
}
function takeMediaJob() {
  for (const job of jobs.values()) {
    if (job.assigned) continue;
    job.assigned = true;
    return {
      id: job.id,
      kind: job.kind,
      prompt: job.prompt,
      model: job.model,
      ...job.size ? { size: job.size } : {},
      ...job.aspectRatio ? { aspectRatio: job.aspectRatio } : {},
      ...job.resolution ? { resolution: job.resolution } : {},
      ...job.seconds ? { seconds: job.seconds } : {},
      createdAt: job.createdAt
    };
  }
  return null;
}
function completeMediaJob(id, outcome) {
  const job = jobs.get(id);
  if (!job) return false;
  clearTimeout(job.timer);
  jobs.delete(id);
  if (outcome.url) job.resolve({ url: outcome.url });
  else job.reject(new Error(outcome.error || "host-media-failed: 宿主生成失败但没有给出原因"));
  return true;
}

// server/src/bridge/host-model-bridge.ts
var BRIDGE_FILE = path12.join(DATA_DIR, "bridge.json");
var BRIDGE_JOB_TTL_MS = 5 * 6e4;
var BRIDGE_IDLE_MS = 18e4;
var BRIDGE_LONGPOLL_MS = 25e3;
var BRIDGE_EXECUTOR_STALE_MS = 45e3;
function loadBridgeState() {
  try {
    return JSON.parse(fs10.readFileSync(BRIDGE_FILE, "utf8"));
  } catch {
    return {};
  }
}
function saveBridgeState(state) {
  fs10.mkdirSync(DATA_DIR, { recursive: true });
  fs10.writeFileSync(BRIDGE_FILE, JSON.stringify(state, null, 2), { mode: 384 });
}
function bridgeToken() {
  const state = loadBridgeState();
  if (typeof state.token === "string" && state.token.length >= 32) return state.token;
  const token = crypto6.randomBytes(24).toString("hex");
  saveBridgeState({ ...state, token, createdAt: (/* @__PURE__ */ new Date()).toISOString() });
  return token;
}
var BRIDGE = {
  models: [],
  modelsAt: 0,
  lastPollAt: 0,
  jobs: /* @__PURE__ */ new Map(),
  waiters: []
};
function bridgeExecutorOnline() {
  return BRIDGE.lastPollAt > 0 && Date.now() - BRIDGE.lastPollAt < BRIDGE_EXECUTOR_STALE_MS;
}
function bridgeJson(res, status, body) {
  sendJson(res, body, status);
}
function bridgeUnauthorized(res) {
  res.writeHead(401, { "Content-Type": "application/json", "WWW-Authenticate": "Bearer" });
  res.end(JSON.stringify({ error: { message: "Invalid bridge token", code: "bridge-unauthorized" } }));
}
function bridgeAuthorized(req) {
  const header = String(req.headers.authorization ?? "");
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token.length > 0 && token === bridgeToken();
}
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 128 * 1024 * 1024) reject(new Error("request body too large"));
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}
function sweepBridgeJobs() {
  const now = Date.now();
  for (const [id, job] of BRIDGE.jobs) {
    if (now - job.createdAt < BRIDGE_JOB_TTL_MS) continue;
    job.finished = true;
    BRIDGE.jobs.delete(id);
    try {
      job.res.destroy();
    } catch {
    }
  }
}
function bridgeWriteChunk(job, delta) {
  if (job.finished) return;
  if (!job.headersSent) {
    job.res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    job.headersSent = true;
  }
  job.text += delta;
  job.res.write(
    `data: ${JSON.stringify({
      id: job.id,
      object: "chat.completion.chunk",
      created: job.created,
      model: job.model || "youth-host",
      choices: [{ index: 0, delta: { content: delta }, finish_reason: null }]
    })}

`
  );
}
function bridgeFinishJob(job, error) {
  if (job.finished) return;
  job.finished = true;
  BRIDGE.jobs.delete(job.id);
  clearTimeout(job.idleTimer);
  if (error) {
    if (!job.headersSent) {
      bridgeJson(job.res, 502, {
        error: { message: error.message || String(error), code: error.code || "bridge-executor-error" }
      });
      return;
    }
    job.res.write(
      `data: ${JSON.stringify({ error: { message: error.message || String(error), code: error.code || "bridge-executor-error" } })}

`
    );
    job.res.write("data: [DONE]\n\n");
    job.res.end();
    return;
  }
  if (job.stream) {
    if (!job.headersSent) {
      job.res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" });
      job.headersSent = true;
    }
    job.res.write(
      `data: ${JSON.stringify({
        id: job.id,
        object: "chat.completion.chunk",
        created: job.created,
        model: job.model || "youth-host",
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }]
      })}

`
    );
    job.res.write("data: [DONE]\n\n");
    job.res.end();
    return;
  }
  bridgeJson(job.res, 200, {
    id: job.id,
    object: "chat.completion",
    created: Math.floor(job.created / 1e3),
    model: job.model || "youth-host",
    choices: [{ index: 0, message: { role: "assistant", content: job.text }, finish_reason: "stop" }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
  });
}
function bridgeWakeWaiter() {
  const waiter = BRIDGE.waiters.shift();
  if (!waiter) return;
  clearTimeout(waiter.timer);
  const jobs2 = [...BRIDGE.jobs.values()].filter((job) => !job.assigned).slice(0, 4);
  for (const job of jobs2) job.assigned = true;
  bridgeJson(waiter.res, 200, { jobs: jobs2.map(bridgeJobEnvelope) });
}
function bridgeJobEnvelope(job) {
  return {
    id: job.id,
    kind: "chat",
    stream: job.stream,
    model: job.model,
    messages: job.messages,
    ...job.temperature !== void 0 && { temperature: job.temperature },
    ...job.max_tokens !== void 0 && { max_tokens: job.max_tokens }
  };
}
function bridgeCollectJobs(res) {
  const jobs2 = [...BRIDGE.jobs.values()].filter((job) => !job.assigned).slice(0, 4);
  for (const job of jobs2) job.assigned = true;
  bridgeJson(res, 200, { jobs: jobs2.map(bridgeJobEnvelope) });
}
async function bridgeServeCanvasText(req, res) {
  try {
    const body = await readJsonBody(req);
    const model = typeof body?.model === "string" ? body.model.trim() : "";
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const prompt = messages.map((message) => {
      const role = typeof message?.role === "string" ? message.role : "user";
      const content = typeof message?.content === "string" ? message.content : Array.isArray(message?.content) ? message.content.map((part) => typeof part?.text === "string" ? part.text : "").join("") : "";
      return content ? `${role}:
${content}` : "";
    }).filter(Boolean).join("\n\n");
    if (!model || !prompt) {
      bridgeJson(res, 400, { error: { message: "model and messages are required", code: "bridge-bad-request" } });
      return;
    }
    const created = await createCanvasTask({
      logicalModelId: model,
      kind: "text",
      operation: "text",
      prompt,
      options: {}
    });
    const createdId = created?.body?.data?.id ?? created?.body?.id ?? created?.body?.data?.taskId;
    if (created.status >= 400 || !createdId) {
      bridgeJson(res, created.status >= 400 ? created.status : 502, {
        error: { message: created?.body?.message || created?.body?.error?.message || "canvas text task failed", code: "canvas-task-rejected" }
      });
      return;
    }
    const deadline = Date.now() + 12e4;
    let text2 = "";
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      const status = await rawCanvasApi("GET", `/api/tasks/${encodeURIComponent(String(createdId))}`);
      if (status.status !== 200) continue;
      const task = status.body?.data ?? status.body ?? {};
      const state = String(task.status ?? "").toLowerCase();
      if (["failed", "error", "cancelled", "canceled"].includes(state)) {
        bridgeJson(res, 502, { error: { message: task.error || "canvas text task failed", code: "canvas-task-failed" } });
        return;
      }
      if (["succeeded", "completed", "success"].includes(state)) {
        text2 = extractCanvasText(task);
        break;
      }
    }
    if (!text2) {
      bridgeJson(res, 504, { error: { message: "canvas text task timed out", code: "canvas-task-timeout" } });
      return;
    }
    if (body?.stream === true) {
      res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" });
      res.write(
        `data: ${JSON.stringify({ id: "chatcmpl-canvas", object: "chat.completion.chunk", created: Math.floor(Date.now() / 1e3), model, choices: [{ index: 0, delta: { content: text2 }, finish_reason: null }] })}

`
      );
      res.write(
        `data: ${JSON.stringify({ id: "chatcmpl-canvas", object: "chat.completion.chunk", created: Math.floor(Date.now() / 1e3), model, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}

`
      );
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }
    bridgeJson(res, 200, {
      id: "chatcmpl-canvas",
      object: "chat.completion",
      created: Math.floor(Date.now() / 1e3),
      model,
      choices: [{ index: 0, message: { role: "assistant", content: text2 }, finish_reason: "stop" }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
    });
  } catch (error) {
    bridgeJson(res, 502, { error: { message: error?.message ?? String(error), code: "canvas-unreachable" } });
  }
}
function extractCanvasText(task) {
  const candidates = [task?.text, task?.content, task?.output, task?.previewText];
  for (const value of candidates) if (typeof value === "string" && value.trim()) return value;
  const raw = task?.resultJson ?? task?.result_json;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      for (const key of ["text", "content", "output", "message"]) {
        if (typeof parsed?.[key] === "string" && parsed[key].trim()) return parsed[key];
      }
      if (Array.isArray(parsed?.choices?.[0]?.message?.content)) return parsed.choices[0].message.content.join("");
      if (typeof parsed?.choices?.[0]?.message?.content === "string") return parsed.choices[0].message.content;
    } catch {
    }
  }
  return "";
}
function bridgeServeModels(res) {
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Bridge-Executor": bridgeExecutorOnline() ? "online" : "offline",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(
    JSON.stringify({
      object: "list",
      data: BRIDGE.models.map((model) => ({ id: model.id, object: "model", owned_by: "youth" }))
    })
  );
}
function bridgeServeChat(req, res) {
  void readJsonBody(req).then((body) => {
    if (!bridgeExecutorOnline()) {
      bridgeJson(res, 503, {
        error: {
          message: "Youth is not currently relaying model calls. Open the Open AI Canvas view in Youth and try again.",
          code: "bridge-executor-offline"
        }
      });
      return;
    }
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (messages.length === 0) {
      bridgeJson(res, 400, { error: { message: "messages is required", code: "bridge-bad-request" } });
      return;
    }
    if (messages.some((message) => Array.isArray(message?.content))) {
      bridgeJson(res, 422, {
        error: {
          message: "Image input is not bridged: the host text API accepts text only. Remove the image parts or configure a vision channel inside the canvas.",
          code: "bridge-vision-unsupported"
        }
      });
      return;
    }
    sweepBridgeJobs();
    const job = {
      id: `job_${crypto6.randomUUID()}`,
      createdAt: Date.now(),
      created: Date.now(),
      model: body.model,
      messages,
      temperature: body.temperature,
      max_tokens: body.max_tokens,
      stream: body.stream !== false,
      text: "",
      headersSent: false,
      finished: false,
      assigned: false,
      res
    };
    job.idleTimer = setTimeout(() => {
      bridgeFinishJob(job, Object.assign(new Error("Bridge job timed out"), { code: "bridge-timeout" }));
    }, BRIDGE_IDLE_MS);
    job.idleTimer.unref?.();
    BRIDGE.jobs.set(job.id, job);
    req.on("close", () => {
      if (!job.finished) {
        job.finished = true;
        BRIDGE.jobs.delete(job.id);
        clearTimeout(job.idleTimer);
      }
    });
    bridgeWakeWaiter();
  }).catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
}
function parseMediaRequest(body, kind) {
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const model = typeof body?.model === "string" ? body.model.trim() : "";
  if (!prompt) return { error: { status: 400, message: "prompt is required", code: "media-prompt-required" } };
  if (!model) {
    return {
      error: {
        status: 400,
        message: "model is required (pick a model the canvas registered from the host)",
        code: "media-model-required"
      }
    };
  }
  if (!bridgeExecutorOnline()) {
    return {
      error: {
        status: 503,
        message: "The Youth plugin runtime is not connected, so no host model can run this. Keep the plugin active and retry.",
        code: "host-executor-offline"
      }
    };
  }
  const firstString = (...values) => values.find((value) => typeof value === "string" && value.trim().length > 0)?.trim();
  const requestSize = firstString(body?.size, body?.aspect_ratio, body?.aspectRatio);
  const requestRatio = firstString(body?.aspect_ratio, body?.aspectRatio, /^\d+:\d+$/.test(requestSize ?? "") ? requestSize : void 0);
  const requestResolution = firstString(body?.resolution, body?.quality, body?.vquality);
  const durationValue = Number(body?.seconds ?? body?.durationSeconds ?? body?.duration ?? body?.video_seconds);
  return {
    kind,
    prompt,
    model,
    ...requestSize && /^\d+x\d+$/i.test(requestSize) ? { size: requestSize } : {},
    ...requestRatio ? { aspectRatio: requestRatio } : {},
    ...requestResolution ? { resolution: requestResolution } : {},
    ...Number.isFinite(durationValue) && durationValue > 0 ? { seconds: durationValue } : {}
  };
}
var BRIDGE_VIDEO_TASKS = /* @__PURE__ */ new Map();
function sweepVideoTasks() {
  const now = Date.now();
  for (const [id, task] of BRIDGE_VIDEO_TASKS) {
    if (now - task.createdAt > 30 * 6e4) BRIDGE_VIDEO_TASKS.delete(id);
  }
}
function bridgeServeVideoTaskCreate(req, res) {
  void readJsonBody(req).then((body) => {
    const parsed = parseMediaRequest(body, "video");
    if ("error" in parsed) {
      bridgeJson(res, parsed.error.status, { error: { message: parsed.error.message, code: parsed.error.code } });
      return;
    }
    const id = `video-${crypto6.randomUUID()}`;
    sweepVideoTasks();
    BRIDGE_VIDEO_TASKS.set(id, { id, status: "queued", createdAt: Date.now(), model: parsed.model });
    bridgeJson(res, 200, {
      id,
      task_id: id,
      object: "video",
      status: "queued",
      model: parsed.model,
      created_at: Math.floor(Date.now() / 1e3),
      created: Math.floor(Date.now() / 1e3)
    });
    const { kind, ...input } = parsed;
    void enqueueMediaJob({ kind, ...input }).then(({ url }) => {
      const task = BRIDGE_VIDEO_TASKS.get(id);
      if (task) Object.assign(task, { status: "completed", url });
    }).catch((error) => {
      const task = BRIDGE_VIDEO_TASKS.get(id);
      if (task) Object.assign(task, { status: "failed", error: error?.message ?? String(error) });
    });
  }).catch((error) => bridgeJson(res, 400, { error: { message: error?.message ?? "bad request" } }));
}
function bridgeServeVideoTaskGet(res, id) {
  const task = BRIDGE_VIDEO_TASKS.get(id);
  if (!task) {
    bridgeJson(res, 404, { error: { message: "Unknown video task", code: "video-task-missing" } });
    return;
  }
  if (task.status === "queued" || task.status === "in_progress") {
    bridgeJson(res, 200, {
      id: task.id,
      task_id: task.id,
      object: "video",
      status: task.status === "queued" ? "queued" : "in_progress",
      progress: task.status === "queued" ? 0 : 50
    });
    return;
  }
  if (task.status === "failed") {
    bridgeJson(res, 200, {
      id: task.id,
      task_id: task.id,
      object: "video",
      status: "failed",
      error: { message: task.error ?? "video generation failed" }
    });
    return;
  }
  const url = task.url ?? "";
  bridgeJson(res, 200, {
    id: task.id,
    task_id: task.id,
    object: "video",
    status: "completed",
    state: "succeeded",
    progress: 100,
    url,
    video_url: url,
    output: url,
    data: [{ url }],
    result: { url, video_url: url }
  });
}
function bridgeServeMedia(req, res, pathname) {
  const kind = /\/videos?(\/|$)/.test(pathname) ? "video" : "image";
  void readJsonBody(req).then((body) => {
    const parsed = parseMediaRequest(body, kind);
    if ("error" in parsed) {
      bridgeJson(res, parsed.error.status, { error: { message: parsed.error.message, code: parsed.error.code } });
      return;
    }
    const { kind: requestKind, ...input } = parsed;
    return enqueueMediaJob({ kind: requestKind, ...input }).then(({ url }) => {
      bridgeJson(res, 200, { created: Math.floor(Date.now() / 1e3), data: [{ url }] });
    }).catch((error) => {
      bridgeJson(res, 502, {
        error: { message: error?.message ?? String(error), code: error?.code ?? "host-media-failed" }
      });
    });
  }).catch((error) => bridgeJson(res, 400, { error: { message: error?.message ?? "bad request" } }));
}
function bridgeServeMediaBlob(res, id) {
  const blob = readMediaBlob(id);
  if (!blob) {
    bridgeJson(res, 404, { error: { message: "Media blob expired or missing", code: "media-blob-missing" } });
    return;
  }
  res.writeHead(200, {
    "Content-Type": blob.mimeType,
    "Content-Length": String(blob.data.length),
    "Cache-Control": "no-store"
  });
  res.end(blob.data);
}
function bridgeServeMediaJobs(res) {
  const job = takeMediaJob();
  bridgeJson(res, 200, { job });
}
function bridgeServeMediaResult(req, res, jobId) {
  void readJsonBody(req).then((body) => {
    let url = typeof body?.url === "string" && body.url ? body.url : void 0;
    if (body?.blob && typeof body.blob.data === "string") {
      const blobId = storeMediaBlob(typeof body.blob.mimeType === "string" ? body.blob.mimeType : "application/octet-stream", body.blob.data);
      if (blobId) {
        const host = typeof req.headers?.host === "string" && req.headers.host ? req.headers.host : "127.0.0.1";
        url = `http://${host}/bridge/media/blob/${encodeURIComponent(blobId)}?token=${encodeURIComponent(bridgeToken())}`;
      }
    }
    const ok2 = completeMediaJob(jobId, {
      ...url ? { url } : {},
      ...typeof body?.error === "string" && body.error ? { error: body.error } : {}
    });
    bridgeJson(res, ok2 ? 200 : 404, ok2 ? { ok: true } : { error: { message: "Unknown job", code: "bridge-job-missing" } });
  }).catch((error) => bridgeJson(res, 400, { error: { message: error?.message ?? "bad request" } }));
}
function bridgeCanvasFailure(res, status, body) {
  const canvasMessage = body && (body.msg || body.message || body.error?.message) || `Canvas returned ${status}`;
  if (status === 401) {
    bridgeJson(res, 401, { error: { message: "Canvas session expired. Log in to the canvas again.", code: "canvas-login-required" } });
    return;
  }
  if (status === 502) {
    bridgeJson(res, 502, { error: { message: String(canvasMessage), code: "canvas-unreachable" } });
    return;
  }
  if (status === 404) {
    bridgeJson(res, 404, { error: { message: String(canvasMessage), code: "canvas-task-missing" } });
    return;
  }
  bridgeJson(res, 422, { error: { message: String(canvasMessage), code: "canvas-task-rejected" } });
}
function bridgeAdminFailure(res, status, body) {
  const canvasMessage = body && (body.msg || body.message || body.error?.message);
  if (status === 401) {
    bridgeJson(res, 401, { error: { message: "Canvas session expired. Log in to the canvas again.", code: "canvas-login-required" } });
    return;
  }
  if (status === 502) {
    bridgeJson(res, 502, { error: { message: String(canvasMessage || "canvas is not reachable"), code: "canvas-unreachable" } });
    return;
  }
  const code = status >= 500 ? "canvas-unreachable" : "canvas-channel-write-failed";
  bridgeJson(res, status >= 500 ? 502 : 422, {
    error: { message: String(canvasMessage || `Canvas returned ${status}`), code }
  });
}
function bridgeWriteResult(res, result) {
  if (result.status >= 200 && result.status < 300) {
    bridgeJson(res, result.status, result.body);
    return;
  }
  bridgeAdminFailure(res, result.status, result.body);
}
var CANVAS_KINDS = ["text", "image", "video", "audio"];
function readCanvasTaskRequest(body) {
  const logicalModelId = typeof body?.logicalModelId === "string" ? body.logicalModelId.trim() : "";
  const kind = typeof body?.kind === "string" ? body.kind.trim().toLowerCase() : "";
  const operation = typeof body?.operation === "string" ? body.operation.trim() : "";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (!logicalModelId) return { message: "logicalModelId is required" };
  if (!prompt) return { message: "prompt is required" };
  if (!CANVAS_KINDS.includes(kind)) return { message: `Unsupported kind ${kind}` };
  if (!operation) return { message: "operation is required" };
  const options = body?.options && typeof body.options === "object" && !Array.isArray(body.options) ? body.options : {};
  const projectId = typeof body?.projectId === "string" ? body.projectId.trim() : "";
  return {
    request: { logicalModelId, kind, operation, prompt, options, ...projectId ? { projectId } : {} }
  };
}
function serveBridge(req, res, pathname, pinOrigin) {
  if (!pathname.startsWith("/bridge/")) return false;
  if (req.method === "GET" && pathname === "/bridge/v1/models") {
    bridgeServeModels(res);
    return true;
  }
  const mediaBlobMatch = pathname.match(/^\/bridge\/media\/blob\/([^/]+)$/);
  if (req.method === "GET" && mediaBlobMatch) {
    const query = new URLSearchParams(String(req.url ?? "").split("?")[1] ?? "");
    if (query.get("token") !== bridgeToken()) {
      bridgeUnauthorized(res);
      return true;
    }
    bridgeServeMediaBlob(res, decodeURIComponent(mediaBlobMatch[1]));
    return true;
  }
  if (!bridgeAuthorized(req)) {
    bridgeUnauthorized(res);
    return true;
  }
  if (req.method === "POST" && pathname === "/bridge/v1/chat/completions") {
    bridgeServeChat(req, res);
    return true;
  }
  if (req.method === "GET" && pathname === "/bridge/canvas/v1/models") {
    void readCanvasCatalog().then((result) => {
      if (result.status !== 200) {
        bridgeJson(res, 502, { error: { message: "canvas unreachable", code: "canvas-unreachable" } });
        return;
      }
      const data = (result.body?.models ?? []).filter((model) => model.kind === "text" && model.available !== false).map((model) => ({ id: model.id, object: "model", owned_by: "canvas" }));
      bridgeJson(res, 200, { object: "list", data });
    });
    return true;
  }
  if (req.method === "POST" && pathname === "/bridge/canvas/v1/chat/completions") {
    void bridgeServeCanvasText(req, res);
    return true;
  }
  if (req.method === "POST" && /^\/bridge\/v1\/(images|videos)\/generations$/.test(pathname)) {
    bridgeServeMedia(req, res, pathname);
    return true;
  }
  if (req.method === "POST" && (pathname === "/bridge/v1/videos" || pathname === "/bridge/v1/video/generations")) {
    bridgeServeVideoTaskCreate(req, res);
    return true;
  }
  const videoTaskMatch = pathname.match(/^\/bridge\/v1\/(?:videos|video\/generations)\/([^/]+)$/);
  if (req.method === "GET" && videoTaskMatch && videoTaskMatch[1] !== "generations") {
    bridgeServeVideoTaskGet(res, decodeURIComponent(videoTaskMatch[1]));
    return true;
  }
  if (req.method === "GET" && pathname === "/bridge/jobs") {
    BRIDGE.lastPollAt = Date.now();
    const hasPending = [...BRIDGE.jobs.values()].some((job) => !job.assigned);
    if (hasPending) {
      bridgeCollectJobs(res);
      return true;
    }
    const waiter = { res, timer: null };
    waiter.timer = setTimeout(() => {
      const index = BRIDGE.waiters.indexOf(waiter);
      if (index >= 0) BRIDGE.waiters.splice(index, 1);
      bridgeJson(res, 200, { jobs: [] });
    }, BRIDGE_LONGPOLL_MS);
    waiter.timer.unref?.();
    BRIDGE.waiters.push(waiter);
    req.on("close", () => {
      const index = BRIDGE.waiters.indexOf(waiter);
      if (index >= 0) BRIDGE.waiters.splice(index, 1);
      clearTimeout(waiter.timer);
    });
    return true;
  }
  const chunkMatch = pathname.match(/^\/bridge\/jobs\/([^/]+)\/(chunk|done)$/);
  if (req.method === "POST" && chunkMatch) {
    const [, jobId, action] = chunkMatch;
    const job = BRIDGE.jobs.get(jobId);
    if (!job) {
      bridgeJson(res, 404, { error: { message: "Unknown job", code: "bridge-job-missing" } });
      return true;
    }
    void readJsonBody(req).then((body) => {
      if (action === "chunk") {
        if (typeof body.delta === "string" && body.delta.length > 0) bridgeWriteChunk(job, body.delta);
      } else {
        const error = body.error ? Object.assign(new Error(body.error), { code: "bridge-executor-error" }) : null;
        bridgeFinishJob(job, error);
      }
      bridgeJson(res, 200, { ok: true });
    }).catch((err) => bridgeJson(res, 400, { error: { message: err.message } }));
    return true;
  }
  if (req.method === "POST" && pathname === "/bridge/models") {
    void readJsonBody(req).then((body) => {
      const models = Array.isArray(body.models) ? body.models : [];
      BRIDGE.models = models.filter((model) => model && typeof model.id === "string");
      BRIDGE.modelsAt = Date.now();
      BRIDGE.lastPollAt = Date.now();
      bridgeJson(res, 200, { ok: true, count: BRIDGE.models.length });
    }).catch((err) => bridgeJson(res, 400, { error: { message: err.message } }));
    return true;
  }
  if (req.method === "GET" && pathname === "/bridge/media/jobs") {
    bridgeServeMediaJobs(res);
    return true;
  }
  const mediaResult = pathname.match(/^\/bridge\/media\/jobs\/([^/]+)\/result$/);
  if (req.method === "POST" && mediaResult) {
    bridgeServeMediaResult(req, res, mediaResult[1]);
    return true;
  }
  if (req.method === "GET" && pathname === "/bridge/status") {
    bridgeJson(res, 200, {
      executorOnline: bridgeExecutorOnline(),
      models: BRIDGE.models.length,
      pending: BRIDGE.jobs.size,
      tokenConfigured: Boolean(loadBridgeState().token)
    });
    return true;
  }
  if (req.method === "GET" && pathname === "/bridge/admin/channels") {
    void bridgeAdminChannels("GET", null, null).then((result) => bridgeWriteResult(res, result));
    return true;
  }
  if (req.method === "POST" && pathname === "/bridge/admin/channels") {
    void readJsonBody(req).then((body) => bridgeAdminChannels("POST", null, pinChannelOrigin(body, pinOrigin))).then((result) => bridgeWriteResult(res, result)).catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  const adminChannelMatch = pathname.match(/^\/bridge\/admin\/channels\/([^/]+)$/);
  if (req.method === "PATCH" && adminChannelMatch) {
    void readJsonBody(req).then((body) => bridgeAdminChannels("PATCH", adminChannelMatch[1], pinChannelOrigin(body, pinOrigin))).then((result) => bridgeWriteResult(res, result)).catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  const adminChannelModelsMatch = pathname.match(/^\/bridge\/admin\/channels\/([^/]+)\/models$/);
  if (adminChannelModelsMatch && (req.method === "GET" || req.method === "POST")) {
    const method = req.method;
    const channelId = adminChannelModelsMatch[1];
    if (method === "GET") {
      void bridgeAdminChannelModels("GET", channelId).then((result) => bridgeWriteResult(res, result));
      return true;
    }
    void readJsonBody(req).then((body) => bridgeAdminChannelModels("POST", channelId, null, body)).then((result) => bridgeWriteResult(res, result)).catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  const adminChannelModelMatch = pathname.match(/^\/bridge\/admin\/channels\/([^/]+)\/models\/([^/]+)$/);
  if (adminChannelModelMatch && (req.method === "PATCH" || req.method === "DELETE")) {
    const method = req.method;
    const [, channelId, modelId] = adminChannelModelMatch;
    if (method === "DELETE") {
      void bridgeAdminChannelModels("DELETE", channelId, modelId).then((result) => bridgeWriteResult(res, result));
      return true;
    }
    void readJsonBody(req).then((body) => bridgeAdminChannelModels("PATCH", channelId, modelId, body)).then((result) => bridgeWriteResult(res, result)).catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  if (req.method === "GET" && pathname === "/bridge/admin/logical-models") {
    void rawCanvasApi("GET", "/api/admin/logical-models").then((result) => bridgeWriteResult(res, result));
    return true;
  }
  if (req.method === "POST" && pathname === "/bridge/admin/logical-models") {
    void readJsonBody(req).then((body) => rawCanvasApi("POST", "/api/admin/logical-models", body)).then((result) => bridgeWriteResult(res, result)).catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  const logicalModelMatch = pathname.match(/^\/bridge\/admin\/logical-models\/([^/]+)$/);
  if (logicalModelMatch && req.method === "PATCH") {
    void readJsonBody(req).then((body) => rawCanvasApi("PATCH", `/api/admin/logical-models/${logicalModelMatch[1]}`, body)).then((result) => bridgeWriteResult(res, result)).catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  if (req.method === "GET" && pathname === "/bridge/canvas/model-catalog") {
    void readCanvasModelCatalog().then((result) => {
      if (result.status !== 200) {
        bridgeCanvasFailure(res, result.status, result.body);
        return;
      }
      bridgeJson(res, 200, result.body);
    });
    return true;
  }
  if (req.method === "GET" && pathname === "/bridge/canvas/models") {
    void readCanvasCatalog().then((result) => {
      if (result.status !== 200) {
        bridgeCanvasFailure(res, result.status, result.body);
        return;
      }
      bridgeJson(res, 200, result.body);
    });
    return true;
  }
  if (req.method === "POST" && pathname === "/bridge/canvas/tasks") {
    void readJsonBody(req).then((body) => {
      const checked = readCanvasTaskRequest(body);
      if (!checked.request) {
        bridgeJson(res, 400, { error: { message: checked.message ?? "bad request", code: "bridge-bad-request" } });
        return;
      }
      return createCanvasTask(checked.request).then((result) => {
        if (result.status < 200 || result.status >= 300) {
          bridgeCanvasFailure(res, result.status, result.body);
          return;
        }
        bridgeJson(res, 200, result.body);
      });
    }).catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  const canvasTaskMatch = pathname.match(/^\/bridge\/canvas\/tasks\/([^/]+)$/);
  if (req.method === "GET" && canvasTaskMatch) {
    void readCanvasTask(canvasTaskMatch[1]).then((result) => {
      if (result.status !== 200) {
        bridgeCanvasFailure(res, result.status, result.body);
        return;
      }
      bridgeJson(res, 200, result.body);
    });
    return true;
  }
  const mediaMatch = pathname.match(/^\/bridge\/media\/([^/]+)$/);
  if (req.method === "GET" && mediaMatch) {
    streamCanvasResource(decodeURIComponent(mediaMatch[1]), res);
    return true;
  }
  bridgeJson(res, 404, { error: { message: `Unknown bridge route ${pathname}`, code: "bridge-not-found" } });
  return true;
}

// server/src/agent/agent-overlay-script.ts
var OVERLAY_PATH = "/__canvas/agent/overlay.js";
var OVERLAY_MARKER = "data-open-ai-canvas-agent-overlay";
var SCRIPT = `(function () {
  "use strict";
  var w = window;
  if (w.__openAiCanvasAgentOverlay) return;
  w.__openAiCanvasAgentOverlay = true;
  try {
    if (w.localStorage && w.localStorage.getItem("openAiCanvas.agentCursor") === "off") return;
  } catch (e) {}

  var reduced = !!(w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var host = null;
  var shadow = null;
  var cursorEl = null;
  var rippleLayer = null;
  var hudEl = null;
  var curX = 0;
  var curY = 0;
  var targetX = 0;
  var targetY = 0;
  // 人味移动：从起点到终点沿一条微弯的曲线，缓入缓出，而不是直线匀速。
  var startX = 0;
  var startY = 0;
  var startTime = 0;
  var moveDuration = 420;
  var ctrlX = 0;
  var ctrlY = 0;
  var pressing = false;
  var placed = false;
  var lastEventAt = 0;
  var frame = 0;
  var hudTimer = 0;
  // 用户自己在用鼠标时不画虚拟指针：两个指针同屏只会互相干扰。
  var userActiveUntil = 0;
  var idleTimer = 0;
  var dockEl = null;
  var dockText = null;
  var dockSteps = null;
  var dockTitle = null;
  var dockFollow = true;
  var dockCollapsed = false;
  // 用户在底部 dock 上点了「接管」：暂停智能体控制、把页面交还给人；再点一次交还控制。
  var userTakeover = false;
  // 用户点了「终止任务」：本页停止执行并隐藏 dock，直到收到新的控制指令。
  var stoppedByUser = false;
  var lastClickAt = 0;
  var stepCount = 0;
  // 活动栏内嵌：画布在 /__canvas/open 外壳页里，外壳页又在宿主的活动栏 iframe 里（三层）；
  // 外部浏览器打开同一个外壳页时只有两层。用 parent !== top 区分，而不是只看 !== top。
  var embedded = false;
  try { embedded = w.self !== w.top && w.parent !== w.top; } catch (e) { embedded = true; }
  var controlPolicy = { controlTab: true, controlExternal: true, active: false };
  var viewerCounts = { tab: 0, external: 0 };
  var surfaceEl = null;
  var surfaceBadge = null;
  var surfaceTimer = 0;
  var snapshotNodes = {};
  var snapshotSeq = 0;
  var shieldEl = null;
  var agentActive = false;

  function postResult(commandId, result) {
    if (!commandId) return;
    try {
      fetch("/__canvas/agent/command-result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: commandId, result: result }),
      }).catch(function () {});
    } catch (e) {}
  }

  function elementLabelOf(node) {
    var text = (node.textContent || "").trim();
    if (text) return text.replace(/s+/g, " ").slice(0, 80);
    var attr = node.getAttribute("aria-label") || node.getAttribute("title") || node.getAttribute("alt") || node.getAttribute("placeholder") || "";
    return String(attr).trim().slice(0, 80);
  }

  function isVisibleRect(rect) {
    return rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.right >= 0 && rect.top <= w.innerHeight && rect.left <= w.innerWidth;
  }

  /**
   * 页面快照：把可见的可交互元素整理成带稳定 ref 的列表（参考 ego 的 snapshot + @ref）。
   * Agent 用 ref 点击，不再依赖文本猜测；下一次快照会重建映射，旧的 ref 明确失效。
   */
  function collectInteractive() {
    snapshotSeq += 1;
    snapshotNodes = {};
    var next = 0;
    var elements = [];
    var nodes = document.querySelectorAll(
      'button, a, input, textarea, select, [role="button"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [contenteditable="true"]'
    );
    for (var i = 0; i < nodes.length && elements.length < 160; i += 1) {
      var node = nodes[i];
      var rect = node.getBoundingClientRect();
      if (!isVisibleRect(rect)) continue;
      var style = w.getComputedStyle(node);
      if (style.visibility === "hidden" || style.display === "none" || style.pointerEvents === "none") continue;
      next += 1;
      var ref = "e" + next;
      snapshotNodes[ref] = node;
      elements.push({
        ref: ref,
        tag: node.tagName.toLowerCase(),
        role: node.getAttribute("role") || node.tagName.toLowerCase(),
        name: elementLabelOf(node),
        rect: { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) },
        inViewport: true,
        disabled: Boolean(node.disabled) || node.getAttribute("aria-disabled") === "true",
      });
    }
    return {
      canvasId: shownCanvasId(),
      path: w.location.pathname,
      title: document.title,
      snapshotId: snapshotSeq,
      elements: elements,
    };
  }

  function waitCondition(command) {
    // 之前这里每次轮询（150ms）都先做一次全页 querySelectorAll(div, span, ...)，
    // 哪怕调用方给的是 ref/selector；大画布上一次就要几十毫秒，轮询一开宿主就卡住。
    // 现在只在真的需要按文本猜时才查，并且 findByText 本身已换成不触发布局的文本读取。
    var found = null;
    if (command.ref) {
      found = snapshotNodes[command.ref] || null;
      if (found && !document.body.contains(found)) found = null;
    } else if (command.selector) {
      try { found = document.querySelector(String(command.selector)); } catch (e) { found = null; }
    } else if (command.text) {
      found = findByText(command.text);
    }
    if (!found) return { matched: false, satisfied: command.state === "hidden" };
    var rect = found.getBoundingClientRect();
    var visible = isVisibleRect(rect);
    var state = command.state || "visible";
    if (state === "hidden") return { matched: true, satisfied: !visible, node: found };
    if (state === "enabled") return { matched: true, satisfied: visible && !found.disabled && found.getAttribute("aria-disabled") !== "true", node: found };
    if (state === "disabled") return { matched: true, satisfied: Boolean(found.disabled) || found.getAttribute("aria-disabled") === "true", node: found };
    return { matched: true, satisfied: visible, node: found };
  }

  function doScroll(command) {
    function centerNode(node) {
      if (!node) return false;
      try { node.scrollIntoView({ block: "center", inline: "center" }); } catch (e) {}
      var rect = node.getBoundingClientRect();
      return isVisibleRect(rect);
    }
    if (command.toRef) {
      var node = snapshotNodes[command.toRef];
      centerNode(node);
      var r = node ? node.getBoundingClientRect() : null;
      return { ok: Boolean(node), rect: r ? { x: Math.round(r.left), y: Math.round(r.top) } : null };
    }
    if (command.toNodeId) {
      var n = document.querySelector('[data-node-id="' + String(command.toNodeId).replace(/"/g, "") + '"]');
      if (n && !isVisibleRect(n.getBoundingClientRect())) runFit();
      centerNode(n);
      return { ok: Boolean(n) };
    }
    var dx = Number(command.dx || 0);
    var dy = Number(command.dy || 0);
    try {
      var el = document.elementFromPoint(Math.round(w.innerWidth / 2), Math.round(w.innerHeight / 2)) || w;
      el.dispatchEvent(new w.WheelEvent("wheel", { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true, clientX: w.innerWidth / 2, clientY: w.innerHeight / 2 }));
      w.scrollBy(dx, dy);
    } catch (e) {}
    return { ok: true, scrollY: w.scrollY, scrollX: w.scrollX };
  }

  function doKeyboard(command) {
    var target = null;
    if (command.ref) target = snapshotNodes[command.ref] || null;
    if (!target && command.selector) {
      try { target = document.querySelector(String(command.selector)); } catch (e) { target = null; }
    }
    if (!target) target = document.activeElement || document.body;
    try { if (target && typeof target.focus === "function") target.focus(); } catch (e) {}
    if (command.mode === "type") {
      var text = String(command.text || "");
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        var proto = target.tagName === "TEXTAREA" ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
        var setter = Object.getOwnPropertyDescriptor(proto, "value");
        if (setter && setter.set) setter.set.call(target, text);
        else target.value = text;
        target.dispatchEvent(new w.Event("input", { bubbles: true }));
        return { ok: true, typed: text.length };
      }
      if (target && target.isContentEditable) {
        target.textContent = text;
        target.dispatchEvent(new w.InputEvent("input", { bubbles: true }));
        return { ok: true, typed: text.length };
      }
      return { ok: false, error: "target-not-editable" };
    }
    var key = String(command.key || "");
    if (!key) return { ok: false, error: "key-required" };
    var keyTarget = (command.selector || command.ref) ? target : (document.activeElement || w);
    var eventTarget = command.selector || command.ref ? target : w;
    var init = { key: key, bubbles: true, cancelable: true };
    try {
      eventTarget.dispatchEvent(new w.KeyboardEvent("keydown", init));
      eventTarget.dispatchEvent(new w.KeyboardEvent("keyup", init));
    } catch (e) {}
    return { ok: true, key: key };
  }


  var TOOL_LABELS = {
    add_node: "新增节点", update_node: "修改节点", delete_node: "删除节点", duplicate_node: "复制节点",
    connect_nodes: "连线", delete_connection: "删除连线", list_connections: "查看连线",
    apply_workflow: "套用工作流", apply_operations: "批量操作", export_workflow: "导出工作流",
    run_generation: "执行生成", run_nodes: "顺序生成", wait_for_task: "等待任务", get_task: "查看任务",
    cancel_task: "取消任务", list_canvas_projects: "查看画布列表", get_canvas_project: "读取画布",
    create_canvas_project: "新建画布", delete_canvas_project: "删除画布",
    list_node_types: "查看节点类型", get_node_schema: "查看节点结构",
    focus_canvas_node: "定位节点", click_canvas: "点击页面", get_canvas_snapshot: "读取画布快照",
    get_canvas_state: "读取画布状态", list_canvas_models: "查看可用模型", get_account_quota: "查看额度",
    get_sync_status: "查看同步状态", share_canvas: "分享画布", list_workspace_projects: "查看工作区",
    list_workspace_units: "查看单元", list_assets: "查看素材", list_skills: "查看技能",
    get_skill: "读取技能", list_skill_files: "查看技能文件", read_skill_file: "读取技能文件",
    search_skill_files: "搜索技能", list_added_skills: "查看已加技能", set_skill_added: "增删技能",
    list_skill_presets: "查看技能预设"
  };

  function toolNameZh(tool) {
    return TOOL_LABELS[tool] || "画布操作";
  }

  function hitTest(x, y) {
    // 操控锁定时页面盖着交互盾；命中测试要把盾临时让开，否则 elementFromPoint 会命中盾本身。
    if (!shieldEl) return document.elementFromPoint(x, y);
    var prev = shieldEl.style.pointerEvents;
    shieldEl.style.pointerEvents = "none";
    var el = document.elementFromPoint(x, y);
    shieldEl.style.pointerEvents = prev;
    return el;
  }

  function setInteractionLock(locked) {
    if (!shieldEl) return;
    shieldEl.style.display = locked ? "block" : "none";
  }

  function box(style, html) {
    var el = document.createElement("div");
    el.style.cssText = style;
    if (html) el.innerHTML = html;
    return el;
  }

  function mount() {
    if (host) return;
    host = box("position:fixed;inset:0;z-index:2147483000;pointer-events:none;");
    host.setAttribute("aria-hidden", "true");
    shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

    var styleEl = document.createElement("style");
    styleEl.textContent =
      "@keyframes oac-surface-breathe{0%,100%{opacity:.55}50%{opacity:.95}}" +
      "@keyframes oac-dot-pulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.72);opacity:.45}}";
    shadow.appendChild(styleEl);

    // 智能体接管表面：整页青色描边 + 呼吸光晕 + 顶部徽标，表示「这一页正被智能体操作」。
    surfaceEl = box(
      "position:absolute;inset:0;pointer-events:none;border:2px solid rgba(34,211,238,.55);" +
        "box-shadow:inset 0 0 0 1px rgba(34,211,238,.18),inset 0 0 38px rgba(34,211,238,.10);" +
        "opacity:0;transition:opacity .35s ease;"
    );
    surfaceBadge = box(
      "position:absolute;top:12px;left:50%;transform:translate(-50%,-8px);pointer-events:none;" +
        "display:flex;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;" +
        "background:rgba(9,14,24,.86);color:#e0f2fe;border:1px solid rgba(34,211,238,.45);" +
        "box-shadow:0 8px 22px rgba(0,0,0,.35);font:12px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;" +
        "opacity:0;transition:opacity .25s ease,transform .25s ease;white-space:nowrap;",
      '<span style="width:7px;height:7px;border-radius:99px;background:#22d3ee;box-shadow:0 0 8px #22d3ee;animation:oac-dot-pulse 1.4s ease-in-out infinite;"></span>' +
        '<span>影策智能体正在操作</span>'
    );
    surfaceEl.appendChild(surfaceBadge);

    // 交互盾：智能体操控期间挡住人类对页面的点击/滚轮；取消跟随（暂停）后才允许操作。
    shieldEl = box("position:absolute;inset:0;display:none;pointer-events:auto;cursor:not-allowed;background:transparent;");
    var blockUser = function (event) {
      if (dockFollow) {
        event.preventDefault();
        event.stopPropagation();
        hud("影策智能体正在操作；点底部「接管」后可手动操作");
      }
    };
    ["pointerdown", "mousedown", "click", "dblclick", "contextmenu", "wheel", "touchstart"].forEach(function (name) {
      shieldEl.addEventListener(name, blockUser, { passive: false, capture: true });
    });

    rippleLayer = box("position:absolute;inset:0;");
    cursorEl = box(
      "position:absolute;left:0;top:0;width:28px;height:28px;opacity:0;" +
        "transform:translate3d(-4000px,-4000px,0);will-change:transform;" +
        "filter:drop-shadow(0 3px 6px rgba(0,0,0,.55)) drop-shadow(0 0 2px rgba(255,255,255,.9));",
      '<svg width="28" height="28" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M4.8 2.8 19.2 12.6l-6.6 1-3.5 6.4L4.8 2.8Z" fill="#0ea5e9" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>' +
        "</svg>"
    );
    hudEl = box(
      "position:absolute;left:0;top:0;max-width:min(320px,64vw);padding:5px 10px;border-radius:999px;" +
        "background:rgba(17,17,17,.86);color:#ffffff;opacity:0;" +
        "font:12px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;" +
        "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" +
        "box-shadow:0 4px 14px rgba(0,0,0,.28);transform:translate3d(-4000px,-4000px,0);" +
        "transition:opacity .18s ease;"
    );

    dockEl = box(
      "position:absolute;left:50%;bottom:18px;transform:translateX(-50%) translateY(6px);display:none;" +
        "align-items:center;gap:8px;width:auto;max-width:min(460px,calc(100vw - 24px));min-width:0;" +
        "padding:7px 8px 7px 10px;border-radius:16px;" +
        "background:#0b0d12;color:#f8fafc;" +
        "border:1px solid rgba(255,255,255,.10);" +
        "box-shadow:0 18px 48px rgba(0,0,0,.45),0 0 0 1px rgba(0,0,0,.5);" +
        "font:12px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;" +
        "pointer-events:auto;user-select:none;transition:opacity .2s ease,transform .2s ease;opacity:0;"
    );
    dockEl.innerHTML =
      '<span style="width:22px;height:22px;border-radius:7px;background:rgba(59,130,246,.18);display:grid;place-items:center;flex:0 0 auto;">' +
        '<span data-dot style="width:7px;height:7px;border-radius:99px;background:#60a5fa;box-shadow:0 0 8px #60a5fa;display:block;"></span>' +
      '</span>' +
      '<span style="display:flex;min-width:0;flex:1 1 auto;flex-direction:column;gap:0;">' +
        '<span data-title style="font-weight:650;font-size:12px;white-space:nowrap;">正在控制</span>' +
        '<span data-text style="color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:240px;font-size:11px;"></span>' +
      '</span>' +
      '<span data-steps style="color:#64748b;font-variant-numeric:tabular-nums;white-space:nowrap;font-size:10.5px;flex:0 0 auto;"></span>' +
      '<button data-takeover type="button" style="cursor:pointer;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.10);color:#f8fafc;border-radius:999px;padding:4px 10px;font:11.5px/1.25 inherit;font-weight:600;white-space:nowrap;flex:0 0 auto;">接管</button>' +
      '<button data-stop type="button" style="cursor:pointer;border:1px solid rgba(248,113,113,.45);background:rgba(239,68,68,.16);color:#fecaca;border-radius:999px;padding:4px 10px;font:11.5px/1.25 inherit;font-weight:600;white-space:nowrap;flex:0 0 auto;">终止任务</button>';
    dockText = dockEl.querySelector("[data-text]");
    dockSteps = dockEl.querySelector("[data-steps]");
    dockTitle = dockEl.querySelector("[data-title]");
    var takeoverBtn = dockEl.querySelector("[data-takeover]");
    var stopBtn = dockEl.querySelector("[data-stop]");
    if (takeoverBtn) takeoverBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (!canControl()) {
        postPolicyEnable();
        return;
      }
      var nextMode = userTakeover ? "resume" : "takeover";
      postAgentControl(nextMode);
    });
    if (stopBtn) stopBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      postAgentControl("stop");
    });
    shadow.appendChild(surfaceEl);
    shadow.appendChild(rippleLayer);
    shadow.appendChild(shieldEl);
    shadow.appendChild(dockEl);
    shadow.appendChild(cursorEl);
    shadow.appendChild(hudEl);
    document.documentElement.appendChild(host);
    watchUserInput();
  }

  function postAgentControl(action) {
    try {
      fetch("/__canvas/agent/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: action }),
      }).catch(function () {});
    } catch (e) {}
    applyControl(action === "takeover" ? "takeover" : action);
  }

  function postPolicyEnable() {
    try {
      fetch("/__canvas/agent/policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ controlTab: true, controlExternal: true }),
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (!data) return;
          controlPolicy.controlTab = data.controlTab !== false;
          controlPolicy.controlExternal = data.controlExternal !== false;
          applyPolicyUi();
        })
        .catch(function () {});
    } catch (e) {}
  }

  function applyControl(mode) {
    if (mode === "stop") {
      stoppedByUser = true;
      agentActive = false;
      dockFollow = false;
      setInteractionLock(false);
      if (dockEl) { dockEl.style.opacity = "0"; dockEl.style.display = "none"; }
      if (surfaceEl) { surfaceEl.style.opacity = "0"; surfaceEl.style.animation = ""; }
      if (surfaceBadge) { surfaceBadge.style.opacity = "0"; }
      if (cursorEl) cursorEl.style.opacity = "0";
      if (hudEl) hudEl.style.opacity = "0";
      return;
    }
    if (mode === "takeover") {
      userTakeover = true;
      stoppedByUser = false;
      dockFollow = false;
      setInteractionLock(false);
      if (dockTitle) dockTitle.textContent = "你已接管";
      var takeBtn = dockEl && dockEl.querySelector("[data-takeover]");
      if (takeBtn) {
        takeBtn.textContent = "交还控制";
        takeBtn.style.background = "rgba(96,165,250,.22)";
        takeBtn.style.borderColor = "rgba(96,165,250,.55)";
      }
      return;
    }
    if (mode === "resume") {
      userTakeover = false;
      stoppedByUser = false;
      dockFollow = true;
      refreshPolicy();
      return;
    }
  }

  /** 智能体回合结束：收起 dock / 交互盾 / 光标，绝不把页面继续锁住。 */
  function deactivateAgent() {
    agentActive = false;
    setInteractionLock(false);
    if (surfaceTimer) { clearTimeout(surfaceTimer); surfaceTimer = null; }
    if (dockEl) { dockEl.style.opacity = "0"; dockEl.style.display = "none"; }
    if (surfaceEl) { surfaceEl.style.opacity = "0"; surfaceEl.style.animation = ""; }
    if (surfaceBadge) { surfaceBadge.style.opacity = "0"; }
    if (cursorEl) cursorEl.style.opacity = "0";
    if (hudEl) hudEl.style.opacity = "0";
  }

  /** 策略变化/回合状态变化后的界面反应。 */
  function applyPolicyUi() {
    mount();
    var takeBtn = dockEl && dockEl.querySelector("[data-takeover]");
    if (!canControl()) {
      // 关闭操控后仍保留可恢复入口，但绝不锁页面。
      deactivateAgent();
      resetTakeoverButton(takeBtn, "恢复操控", "rgba(96,165,250,.22)", "rgba(96,165,250,.55)");
      if (dockTitle) dockTitle.textContent = "智能体操控已暂停";
      if (dockText) dockText.textContent = "已暂停。点右侧「恢复操控」或在影策侧栏重新开启。";
      if (dockSteps) dockSteps.textContent = "";
      if (dockEl) {
        dockEl.style.display = "flex";
        dockEl.style.opacity = "1";
      }
      return;
    }
    if (stoppedByUser) {
      deactivateAgent();
      return;
    }
    // 权威 active 来自 shim：没有在跑的工具调用就立刻解除接管与交互盾。
    if (controlPolicy.active && !agentActive) {
      markAgentActive();
    } else if (!controlPolicy.active && agentActive) {
      agentActive = false;
    }
    if (!agentActive) {
      userTakeover = false;
      deactivateAgent();
      return;
    }
    if (takeBtn) {
      if (userTakeover) resetTakeoverButton(takeBtn, "交还控制", "rgba(96,165,250,.22)", "rgba(96,165,250,.55)");
      else resetTakeoverButton(takeBtn, "接管", "rgba(255,255,255,.10)", "rgba(255,255,255,.22)");
    }
    setInteractionLock(dockFollow && agentActive && !userTakeover);
    if (dockTitle) dockTitle.textContent = userTakeover ? "你已接管" : "正在控制";
    if (dockText && (!dockText.textContent || dockText.textContent.indexOf("已暂停") === 0 || dockText.textContent.indexOf("等待智能体") === 0)) {
      dockText.textContent = "智能体操作进行中…";
    }
    if (dockEl) {
      dockEl.style.display = "flex";
      w.requestAnimationFrame(function () { dockEl.style.opacity = "1"; });
    }
  }

  function resetTakeoverButton(btn, text, bg, border) {
    if (!btn) return;
    btn.textContent = text;
    btn.style.background = bg;
    btn.style.borderColor = border;
  }

  function markAgentActive() {
    if (stoppedByUser) return;
    mount();
    agentActive = true;
    if (dockTitle) dockTitle.textContent = userTakeover ? "你已接管" : "正在控制";
    if (dockText && !userTakeover) dockText.textContent = "智能体操作进行中…";
    if (dockEl && dockEl.style.display !== "flex") {
      dockEl.style.display = "flex";
      w.requestAnimationFrame(function () { dockEl.style.opacity = "1"; });
    }
    setInteractionLock(dockFollow && !userTakeover);
    if (!surfaceEl) return;
    surfaceEl.style.opacity = "1";
    if (surfaceBadge) {
      surfaceBadge.style.opacity = "1";
      surfaceBadge.style.transform = "translate(-50%,0)";
    }
    surfaceEl.style.animation = "oac-surface-breathe 2.6s ease-in-out infinite";
    if (surfaceTimer) clearTimeout(surfaceTimer);
    surfaceTimer = w.setTimeout(function () {
      if (!surfaceEl) return;
      surfaceEl.style.opacity = "0";
      surfaceEl.style.animation = "";
      if (surfaceBadge) {
        surfaceBadge.style.opacity = "0";
        surfaceBadge.style.transform = "translate(-50%,-8px)";
      }
    }, 9000);
  }

  function canControl() {
    // 两个面各自独立开关：活动栏内嵌页 / 外部浏览器分别决定是否执行点击与定位。
    return embedded ? controlPolicy.controlTab !== false : controlPolicy.controlExternal !== false;
  }

  function refreshPolicy() {
    try {
      fetch("/__canvas/agent/policy", { cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (!data) return;
          if (typeof data.controlTab === "boolean") controlPolicy.controlTab = data.controlTab;
          if (typeof data.controlExternal === "boolean") controlPolicy.controlExternal = data.controlExternal;
          if (typeof data.active === "boolean") controlPolicy.active = data.active;
          if (!controlPolicy.active) {
            // 回合已经结束：终止标记与接管态都归零，下一次对话仍能正常接管。
            if (stoppedByUser) stoppedByUser = false;
            if (userTakeover) userTakeover = false;
          }
          if (data.viewers) {
            viewerCounts.tab = Number(data.viewers.tab || 0);
            viewerCounts.external = Number(data.viewers.external || 0);
          }
          applyPolicyUi();
        })
        .catch(function () {});
    } catch (e) {}
  }

  function paint() {
    frame = 0;
    if (!placed) return;
    if (reduced) {
      curX = targetX;
      curY = targetY;
    } else {
      var now = Date.now();
      var t = Math.min(1, (now - startTime) / moveDuration);
      // 缓入缓出，前段稍慢、中途加速、末段减速——像真的把鼠标移过去。
      var eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      var inv = 1 - eased;
      // 二次贝塞尔：起点 → 控制点 → 终点，控制点带一点横向偏移形成弧线。
      curX = inv * inv * startX + 2 * inv * eased * ctrlX + eased * eased * targetX;
      curY = inv * inv * startY + 2 * inv * eased * ctrlY + eased * eased * targetY;
      if (t < 1) frame = w.requestAnimationFrame(paint);
      else { curX = targetX; curY = targetY; }
    }
    cursorEl.style.transform =
      "translate3d(" + curX + "px," + curY + "px,0) scale(" + (pressing ? 0.82 : 1) + ")";
    hudEl.style.transform = "translate3d(" + (curX + 18) + "px," + (curY + 20) + "px,0)";
  }

  /** 点击时的按下-回弹：让观看者看出“真的按了一下”，而不是只闪一圈。 */
  function pressCursor() {
    if (!cursorEl) return;
    pressing = true;
    if (!frame && placed) {
      cursorEl.style.transform =
        "translate3d(" + curX + "px," + curY + "px,0) scale(0.82)";
    }
    w.setTimeout(function () {
      pressing = false;
      if (cursorEl) {
        cursorEl.style.transform =
          "translate3d(" + curX + "px," + curY + "px,0) scale(1)";
      }
    }, 140);
  }

  /**
   * 让 iframe 里的画布用上和顶层窗口同一套存储。
   *
   * 活动栏里的画布是「第三方 iframe」：Chrome 从 115 起按顶层站点分区
   * localStorage / cookie，于是用户在外部浏览器登录过，回到面板里仍然看到登录框——
   * 不是没登录，是存储被分成了两份。
   *
   * Storage Access API 就是浏览器为这种场景留的口子：必须在用户手势里调用。
   * 这里在首次真实点击后请求一次，失败就静默放弃（Safari 不允许，也不能伪造手势）。
   */
  function ensureStorageAccess() {
    try {
      if (!document.requestStorageAccess) return;
      var ask = function () {
        document.requestStorageAccess().catch(function () {});
      };
      if (document.hasStorageAccess) {
        document.hasStorageAccess().then(function (granted) {
          if (!granted) ask();
        }).catch(ask);
      }
    } catch (e) {}
  }

  // 用户动鼠标就暂时收起虚拟指针；停手一会儿再露出来，并能立刻接着跟随。
  function watchUserInput() {
    var hide = function (event) {
      if (event && event.isTrusted === false) return; // 自己合成的事件不算用户
      // 操控锁定（跟随中）时人类的移动不算「抢回控制」：光标继续保持可见并显示锁提示。
      if (dockFollow && agentActive) return;
      userActiveUntil = Date.now() + 1600;
      if (cursorEl && cursorEl.style.opacity !== "0") cursorEl.style.opacity = "0";
      if (idleTimer) return; // 已经在计时：指针已隐藏，不用每个 pointermove 重置定时器
      idleTimer = w.setTimeout(function () {
        idleTimer = 0;
        if (!placed || !cursorEl) return;
        if (Date.now() < userActiveUntil) {
          // 期间仍有移动，稍后再检查
          idleTimer = w.setTimeout(function () { idleTimer = 0; if (placed && cursorEl && Date.now() >= userActiveUntil) cursorEl.style.opacity = "1"; }, Math.max(50, userActiveUntil - Date.now()));
          return;
        }
        cursorEl.style.opacity = "1";
      }, 1700);
    };
    ["pointermove", "pointerdown", "wheel", "keydown"].forEach(function (name) {
      w.addEventListener(name, hide, { passive: true, capture: true });
    });
    // 登录态要在用户的真实点击里争取；只听一次动作就够，重复请求浏览器会直接拒绝。
    ["pointerdown", "click"].forEach(function (name) {
      w.addEventListener(name, function once(event) {
        if (event && event.isTrusted === false) return;
        ensureStorageAccess();
        w.removeEventListener(name, once, true);
      }, { passive: true, capture: true });
    });
  }

  function moveTo(x, y) {
    mount();
    lastEventAt = Date.now();
    if (!placed) {
      curX = x;
      curY = y;
      placed = true;
      cursorEl.style.opacity = "1";
    }
    // 用户刚动过鼠标时不抢注意力——但要记住位置，等他一停手就跟上。
    cursorEl.style.opacity = Date.now() < userActiveUntil ? "0" : "1";
    var dx = x - curX;
    var dy = y - curY;
    var dist = Math.sqrt(dx * dx + dy * dy);
    startX = curX;
    startY = curY;
    targetX = x;
    targetY = y;
    if (reduced || dist < 3) {
      curX = x;
      curY = y;
      if (!frame) frame = w.requestAnimationFrame(paint);
      return;
    }
    // 控制点取中点向法线方向偏一点：离得越远弧度越明显，但不超过距离的 12%。
    var bend = Math.min(90, dist * 0.12) * (dy >= 0 ? 1 : -1);
    ctrlX = (curX + x) / 2 - (dy / dist) * bend;
    ctrlY = (curY + y) / 2 + (dx / dist) * bend;
    moveDuration = Math.max(260, Math.min(720, 180 + dist * 0.55));
    startTime = Date.now();
    if (!frame) frame = w.requestAnimationFrame(paint);
  }

  function dockShow(text) {
    if (!dockEl) return;
    if (dockTitle) dockTitle.textContent = userTakeover ? "你已接管" : "正在控制";
    if (dockText) dockText.textContent = text;
    if (dockSteps) dockSteps.textContent = "";
    dockEl.style.display = "flex";
    w.requestAnimationFrame(function () { dockEl.style.opacity = "1"; });
  }

  function hud(text) {
    if (!hudEl) return;
    if (dockText) dockText.textContent = text;
    if (dockSteps) dockSteps.textContent = stepCount > 0 ? "第 " + stepCount + " 步" : "";
    if (dockEl && dockEl.style.display === "none") {
      dockEl.style.display = "flex";
      w.requestAnimationFrame(function () { dockEl.style.opacity = "1"; });
    }
    if (dockFollow) hudEl.textContent = text;
    hudEl.style.opacity = "1";
    clearTimeout(hudTimer);
    hudTimer = w.setTimeout(function () {
      hudEl.style.opacity = "0";
    }, 2600);
  }

  function ripple(x, y, ok) {
    if (!rippleLayer) return;
    var color = ok === false ? "#f87171" : "#22d3ee";
    var dot = box(
      "position:absolute;left:0;top:0;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:999px;" +
        "border:2px solid " + color + ";opacity:.95;" +
        "transform:translate3d(" + x + "px," + y + "px,0) scale(.4);" +
        "transition:transform .52s cubic-bezier(.22,.61,.36,1),opacity .52s ease;"
    );
    rippleLayer.appendChild(dot);
    w.requestAnimationFrame(function () {
      dot.style.transform = "translate3d(" + x + "px," + y + "px,0) scale(2.4)";
      dot.style.opacity = "0";
    });
    w.setTimeout(function () {
      if (dot.parentNode) dot.parentNode.removeChild(dot);
    }, 620);
  }

  // 圈出被操作的那个节点：涟漪只说“在这里点了一下”，矩形只能说“我改的是这一块”。
  function escapedAttr(value) {
    try {
      if (w.CSS && typeof w.CSS.escape === "function") return w.CSS.escape(String(value));
    } catch (e) {}
    return String(value).replace(/"/g, "");
  }

  function flash(nodeId) {
    if (!rippleLayer || !nodeId) return;
    var match = document.querySelectorAll('[data-node-id="' + escapedAttr(nodeId) + '"]');
    for (var i = 0; i < match.length; i += 1) {
      var rect = match[i].getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      var ring = box(
        "position:absolute;left:0;top:0;border-radius:10px;opacity:.95;" +
          "width:" + Math.round(rect.width) + "px;height:" + Math.round(rect.height) + "px;" +
          "border:2px solid #22d3ee;box-shadow:0 0 0 3px rgba(34,211,238,.22);" +
          "transform:translate3d(" + Math.round(rect.left) + "px," + Math.round(rect.top) + "px,0);" +
          "transition:opacity .45s ease;"
      );
      rippleLayer.appendChild(ring);
      w.setTimeout(function () {
        ring.style.opacity = "0";
      }, 1100);
      w.setTimeout(function () {
        if (ring.parentNode) ring.parentNode.removeChild(ring);
      }, 1700);
      return;
    }
  }


  // 节点在带平移/缩放的 world layer 里，getBoundingClientRect() 已经是屏幕坐标。
  // 找不到就是没渲染（别的画布、或者还没挂载），交给调用方降级，绝不编一个位置。
  function pointFor(nodeId) {
    if (!nodeId) return null;
    var nodes = document.querySelectorAll('[data-node-id="' + escapedAttr(nodeId) + '"]');
    for (var i = 0; i < nodes.length; i += 1) {
      var rect = nodes[i].getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      return {
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + Math.min(rect.height / 2, 140))
      };
    }
    return null;
  }

  function shownCanvasId() {
    var match = /\\/canvas\\/([^/?#]+)/.exec(w.location.pathname);
    if (!match) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch (e) {
      return match[1];
    }
  }

  function label(event) {
    var text = toolNameZh(event.tool);
    if (event.title) text += " · " + event.title;
    if (event.phase === "settle") text += event.ok === false ? " ✗" : " ✓";
    return text;
  }

  function apply(event) {
    if (!event || typeof event.tool !== "string") return;
    if (!canControl() || stoppedByUser) return;
    mount();
    markAgentActive();
    var text = label(event);
    if (event.phase === "start") {
      stepCount += 1;
      if (!dockFollow) { hud(text); return; }
      var early = pointFor(event.nodeId);
      if (early) {
        if (!insideViewport(early)) runFit();
        moveTo(early.x, early.y);
        flash(event.nodeId);
      }
      hud(text);
      return;
    }

    // 别的画布上的操作不该在本页面里画一个光标：画布 id 对不上就只留文字。
    var open = shownCanvasId();
    if (open && event.canvasId && open !== event.canvasId) {
      hud(text);
      return;
    }

    if (!dockFollow) { hud(text); return; }
    // settle 后很快刷新策略：最后一个工具结束后 2.5 秒内就收起 dock/交互盾。
    if (event.phase === "settle") w.setTimeout(refreshPolicy, 1200);
    var point = pointFor(event.nodeId);
    if (!point) {
      // 刚落地的节点可能不在当前视口：自动适应画布，让画面跟着操作记录变化。
      runFit();
      var deadline = Date.now() + 5000;
      var waitPoint = function () {
        var later = pointFor(event.nodeId);
        if (later) { moveTo(later.x, later.y); hud(text); return; }
        if (Date.now() < deadline) w.setTimeout(waitPoint, 220);
        else hud(text);
      };
      w.setTimeout(waitPoint, 320);
      return;
    }
    if (!insideViewport(point)) runFit();
    moveTo(point.x, point.y);
    hud(text);
    w.setTimeout(function () {
      var fresh = pointFor(event.nodeId) || point;
      moveTo(fresh.x, fresh.y);
      // 业务写入没有鼠标点击：到达节点时做一次按下回弹 + 涟漪 + 节点高亮，
      // 让用户看到「智能体在这里动了一下」，而不是只有底部文字在变。
      pressCursor();
      flash(event.nodeId);
      ripple(fresh.x, fresh.y, event.ok);
    }, 380);
  }

  // 按可见文字找一个可点元素：优先精确匹配、最内层、可见且可接收指针的元素。
  function findByText(text) {
    var wanted = String(text || "").trim();
    if (!wanted) return null;
    var nodes = document.querySelectorAll(
      'button, [role="button"], a, [role="tab"], [role="menuitem"], [aria-label], [title], li, span, div'
    );
    var best = null;
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      // textContent 不触发 layout；innerText 会对每个候选元素强制回流，这是最贵的一步。
      var rawText = node.textContent || "";
      if (rawText.length > 160) rawText = "";
      var labels = [
        rawText.trim(),
        (node.getAttribute && (node.getAttribute("aria-label") || "")).trim(),
        (node.getAttribute && (node.getAttribute("title") || "")).trim()
      ];
      var matchRank = -1;
      for (var l = 0; l < labels.length; l += 1) {
        var label = labels[l];
        if (!label || label.length > 80) continue;
        if (label === wanted) { matchRank = 3; break; }
        if (label.indexOf(wanted) === 0) matchRank = Math.max(matchRank, 2);
        else if (label.indexOf(wanted) > 0) matchRank = Math.max(matchRank, 1);
      }
      if (matchRank < 0) continue;
      var rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.bottom < 0 || rect.right < 0 || rect.top > w.innerHeight || rect.left > w.innerWidth) continue;
      var style = w.getComputedStyle(node);
      if (style.pointerEvents === "none" || style.visibility === "hidden" || style.display === "none") continue;
      // 取最内层那个：外层容器也含同样的文字，点它只会点到空白。
      if (node.querySelector && node.querySelector("button, a, [role='button']")) continue;
      var area = rect.width * rect.height;
      var score = matchRank * 1000000 - area;
      if (!best || score > best.score) best = { node: node, score: score };
    }
    return best ? best.node : null;
  }

  function centerOf(node) {
    var rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
  }

  /**
   * 在页面上真的点一下。
   *
   * 三种定位方式（selector / text / x,y）都落到同一个屏幕坐标，然后往那个坐标上的
   * 元素派发一整套 pointer/mouse 事件——React 在根节点上监听冒泡，所以合成事件对
   * 画布自己的按钮和节点是有效的。
   *
   * 它不能跨出这个页面：Youth 主界面的侧边栏在另一个 origin 的另一个文档里，
   * 这里看不见也点不到。
   */
  function resolveClickPoint(spec) {
    var node = null;
    if (spec.ref) {
      node = snapshotNodes[String(spec.ref)] || null;
      if (node && !document.body.contains(node)) node = null;
    }
    if (!node && spec.selector) {
      try {
        var matches = document.querySelectorAll(String(spec.selector));
        for (var m = 0; m < matches.length; m += 1) {
          var mr = matches[m].getBoundingClientRect();
          if (mr.width > 0 && mr.height > 0) { node = matches[m]; break; }
        }
      } catch (e) {
        node = null;
      }
    }
    if (!node && spec.text) node = findByText(spec.text);

    var point = node ? centerOf(node) : null;
    if (!point && typeof spec.x === "number" && typeof spec.y === "number") {
      point = { x: Math.round(spec.x), y: Math.round(spec.y) };
    }
    if (!point) return null;

    if (node && typeof node.scrollIntoView === "function") {
      try { node.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
    }

    function hitsTarget(x, y, target) {
      var el = hitTest(x, y);
      if (!el) return null;
      if (!target) return el;
      if (el === target || target.contains(el) || el.contains(target)) return el;
      return null;
    }

    if (node) {
      var nr = node.getBoundingClientRect();
      // 在元素内部按 5x5 网格找真正能命中的像素点：中心被浮层盖住时换一个点。
      var fractions = [0.5, 0.35, 0.65, 0.2, 0.8];
      for (var fi = 0; fi < fractions.length; fi += 1) {
        for (var fj = 0; fj < fractions.length; fj += 1) {
          var px = Math.round(nr.left + nr.width * fractions[fi]);
          var py = Math.round(nr.top + nr.height * fractions[fj]);
          if (px < 0 || py < 0 || px > w.innerWidth || py > w.innerHeight) continue;
          var hit = hitsTarget(px, py, node);
          if (hit) return { x: px, y: py, node: hit, anchor: node };
        }
      }
      // 全被遮挡：退回中心点与元素本身（可能被别的组件覆盖，但坐标仍指对位置）。
      return { x: point.x, y: point.y, node: node, anchor: node };
    }
    return { x: point.x, y: point.y, node: hitTest(point.x, point.y) };
  }

  function dispatchClick(point, node) {
    var hit = hitTest(point.x, point.y);
    var target = hit || node;
    if (!target) return;
    var base = { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, button: 0 };
    var downTypes = ["pointerdown", "mousedown"];
    var upTypes = ["pointerup", "mouseup"];
    for (var i = 0; i < downTypes.length; i += 1) {
      var dt = downTypes[i];
      var DC = dt.indexOf("pointer") === 0 ? w.PointerEvent : w.MouseEvent;
      try { target.dispatchEvent(new DC(dt, Object.assign({}, base, { buttons: 1 }))); } catch (e) {}
    }
    for (var j = 0; j < upTypes.length; j += 1) {
      var ut = upTypes[j];
      var UC = ut.indexOf("pointer") === 0 ? w.PointerEvent : w.MouseEvent;
      try { target.dispatchEvent(new UC(ut, Object.assign({}, base, { buttons: 0 }))); } catch (e) {}
    }
    // 只触发一次 click：再调 target.click() 会派发第二个 click，按钮被点两次、
    // 页面在选中/未选中之间来回跳——用户看到的就是“一直在同一个页面跳动”。
    if (typeof target.click === "function") {
      try { target.click(); } catch (e) {}
    } else {
      try { target.dispatchEvent(new w.MouseEvent("click", base)); } catch (e) {}
    }
  }

  function performClick(spec) {
    var resolved = resolveClickPoint(spec);
    if (!resolved) return null;
    dispatchClick(resolved, resolved.node);
    return { x: resolved.x, y: resolved.y };
  }

  // 指令：用户想看到的那一下。活动事件是“刚才发生了什么”，指令是“现在给我看这个”。
  /**
   * 目标在视口外时的边缘指示。
   *
   * 为什么不直接平移画布：画布的视口是 React Flow 式的 transform，被应用自己持有；
   * 我们从外面改 transform，下一次应用重算就会跳回去，还会把用户的缩放弄坏。
   * 所以只做没有副作用的那一半：先礼貌地 scrollIntoView（有滚动容器时有效），
   * 再在屏幕边缘画一个箭头指向目标所在方向——"它在右下方"比"什么都没有"有用得多。
   */
  function edgeIndicator(point) {
    if (!rippleLayer) return;
    var vw = w.innerWidth;
    var vh = w.innerHeight;
    var margin = 28;
    var cx = Math.min(Math.max(point.x, margin), vw - margin);
    var cy = Math.min(Math.max(point.y, margin), vh - margin);
    var angle = Math.atan2(point.y - cy, point.x - cx) * 180 / Math.PI;

    var arrow = box(
      "position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:999px;" +
        "background:rgba(34,211,238,.16);border:1.5px solid #22d3ee;opacity:.95;" +
        "display:flex;align-items:center;justify-content:center;color:#22d3ee;" +
        "transform:translate3d(" + cx + "px," + cy + "px,0);transition:opacity .4s ease;",
      '<svg width="16" height="16" viewBox="0 0 24 24" style="transform:rotate(' + angle + 'deg)">' +
        '<path d="M4 12h12M13 7l5 5-5 5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    );
    rippleLayer.appendChild(arrow);
    w.setTimeout(function () { arrow.style.opacity = "0"; }, 2200);
    w.setTimeout(function () { if (arrow.parentNode) arrow.parentNode.removeChild(arrow); }, 2700);
  }

  /** 目标是否在视口里（留一点余量，贴边的也算不在）。 */
  function insideViewport(point) {
    return point.x > 40 && point.y > 40 && point.x < w.innerWidth - 40 && point.y < w.innerHeight - 40;
  }

  var lastFitAt = 0;
  function runFit(force) {
    // 智能体连续操作时每个事件都可能触发 fit，画布每次 fit 都会重排整张图——
    // 1.2 秒内重复触发直接跳过，保证不把宿主 renderer 拖死。
    if (!force && Date.now() - lastFitAt < 1200) return;
    lastFitAt = Date.now();
    // 画布自带「适应画布」快捷键 Ctrl/Cmd+2：写完一批节点后如果视口还停在原处，
    // 用户会以为画布是空的/打不开。合成键盘事件触发，兜底点界面上的「适应画布」按钮。
    var sendKey = function (target, type, mod) {
      try {
        target.dispatchEvent(
          new w.KeyboardEvent(type, {
            key: "2",
            code: "Digit2",
            keyCode: 50,
            which: 50,
            ctrlKey: mod === "ctrl",
            metaKey: mod === "meta",
            bubbles: true,
            cancelable: true,
          })
        );
      } catch (e) {}
    };
    var mods = w.navigator && /Mac/i.test(w.navigator.platform || "") ? ["meta", "ctrl"] : ["ctrl", "meta"];
    var targets = [w, document];
    for (var ti = 0; ti < targets.length; ti += 1) {
      for (var mi = 0; mi < mods.length; mi += 1) {
        sendKey(targets[ti], "keydown", mods[mi]);
        sendKey(targets[ti], "keyup", mods[mi]);
      }
    }
    var fitButton = findByText("适应画布") || findByText("适应");
    if (fitButton && typeof fitButton.click === "function") fitButton.click();
  }

  function runCommand(command, commandId) {
    if (!command || typeof command.type !== "string") return;
    if (command.type === "control") {
      applyControl(command.mode);
      return;
    }
    if (command.type === "policy") {
      if (typeof command.controlTab === "boolean") controlPolicy.controlTab = command.controlTab;
      if (typeof command.controlExternal === "boolean") controlPolicy.controlExternal = command.controlExternal;
      applyPolicyUi();
      return;
    }
    if (stoppedByUser) return;
    if (!canControl()) return;
    if (command.type === "click" && Date.now() - lastClickAt < 500) return;
    if (userTakeover && (command.type === "click" || command.type === "focus" || command.type === "scroll")) return;
    markAgentActive();
    if (command.type === "toast") {
      mount();
      hud(String(command.text || ""));
      return;
    }

    if (command.type === "fit") {
      if (!canControl()) return;
      runFit(true);
      postResult(commandId, { ok: true });
      return;
    }

    if (command.type === "snapshot") {
      var snap = collectInteractive();
      postResult(commandId, { ok: true, ...snap });
      return;
    }

    if (command.type === "wait") {
      var timeoutMs = Math.max(200, Math.min(30000, Number(command.timeoutMs) || 3000));
      var deadline = Date.now() + timeoutMs;
      var pollWait = function () {
        var check = waitCondition(command);
        if (check.satisfied) {
          postResult(commandId, { ok: true, matched: check.matched });
          return;
        }
        if (Date.now() >= deadline) {
          postResult(commandId, { ok: true, matched: check.matched, satisfied: false, timeout: true });
          return;
        }
        w.setTimeout(pollWait, 250);
      };
      pollWait();
      return;
    }

    if (command.type === "scroll") {
      if (!canControl()) return;
      markAgentActive();
      postResult(commandId, doScroll(command));
      return;
    }

    if (command.type === "keyboard") {
      if (!canControl()) return;
      markAgentActive();
      postResult(commandId, doKeyboard(command));
      return;
    }

    if (command.type === "click") {
      stepCount += 1;
      pressCursor();
      mount();
      // 用户自己正握着鼠标时不抢：等他停手那一刻再点，否则两个指针互相打架。
      var run = function () {
        var resolved = resolveClickPoint(command);
        if (!resolved) {
          hud("没找到可点的目标: " + (command.text || command.selector || "坐标"));
          return;
        }
        // 先让光标沿弧线走到目标，到了再按下与点击：先点后移会让人以为点错了位置。
        moveTo(resolved.x, resolved.y);
        // 目标高亮框：让用户在看点击前就知道「要点的是这个」。
        if (resolved.anchor) {
          var ar = resolved.anchor.getBoundingClientRect();
          var ring = box(
            "position:absolute;left:0;top:0;border-radius:8px;border:2px solid #22d3ee;opacity:.95;" +
              "width:" + Math.max(8, Math.round(ar.width + 6)) + "px;height:" + Math.max(8, Math.round(ar.height + 6)) + "px;" +
              "transform:translate3d(" + Math.round(ar.left - 3) + "px," + Math.round(ar.top - 3) + "px,0);" +
              "box-shadow:0 0 0 3px rgba(34,211,238,.22);transition:opacity .35s ease;"
          );
          rippleLayer.appendChild(ring);
          w.setTimeout(function () { ring.style.opacity = "0"; }, 900);
          w.setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 1300);
        }
        var delay = reduced ? 30 : moveDuration + 40;
        w.setTimeout(function () {
          lastClickAt = Date.now();
          pressCursor();
          dispatchClick(resolved, resolved.node);
          ripple(resolved.x, resolved.y, true);
          hud(command.label || ("点击 " + (command.text || command.selector || command.ref || "坐标")));
          postResult(commandId, {
            ok: true,
            point: { x: resolved.x, y: resolved.y },
            target: resolved.anchor ? elementLabelOf(resolved.anchor) : "",
          });
        }, delay);
      };
      var wait = Math.max(0, userActiveUntil - Date.now());
      if (wait > 0) w.setTimeout(run, wait + 60);
      else run();
      return;
    }

    if (command.type !== "focus") return;
    pressCursor();

    mount();
    var text = command.label || command.nodeId || "focus";
    var open = shownCanvasId();
    if (open && command.canvasId && open !== command.canvasId) {
      hud(text);
      return;
    }
    var point = pointFor(command.nodeId);
    hud(text);
    if (point) {
      var node = document.querySelector('[data-node-id="' + String(command.nodeId).replace(/"/g, "") + '"]');
      if (node && typeof node.scrollIntoView === "function") {
        // 画布是 transform 视口，这一步通常无效，但代价为零，有滚动容器时能省一次手动平移。
        try { node.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }); } catch (e) {}
      }
      if (!insideViewport(point)) { runFit(); }
      moveTo(point.x, point.y);
      flash(command.nodeId);
      w.setTimeout(function () { ripple(point.x, point.y, true); }, reduced ? 30 : moveDuration + 40);
      return;
    }

    // 数据刚写完时节点可能还没上屏（画布自己的同步有延迟）。等它出现再落光标，
    // 而不是把指令丢掉——用户看到的就是“光标随后跟上来”。
    var deadline = Date.now() + 6000;
    var waitNode = function () {
      var later = pointFor(command.nodeId);
      if (later) {
        moveTo(later.x, later.y);
        flash(command.nodeId);
        ripple(later.x, later.y, true);
        return;
      }
      if (Date.now() < deadline) w.setTimeout(waitNode, 250);
    };
    w.setTimeout(waitNode, 250);
  }

  /**
   * 打开页面后的驻留光标。
   *
   * 光标原本只在收到第一条事件时才出现——用户因此以为「虚拟鼠标没显示」。
   * 这里在页面右下角先放一个半透明指针，作为「通道已就绪」的可视信号；
   * 12 秒没有事件就淡出，不长期占屏。收到事件时 moveTo 会接管。
   */

  function connect() {
    if (!w.EventSource) {
      hud("这个页面由画布自己打开，光标不可用");
      return;
    }
    refreshPolicy();
    setInterval(refreshPolicy, 2000);
    w.addEventListener("focus", refreshPolicy);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) refreshPolicy();
    });
    var source = new w.EventSource("/__canvas/agent/events?surface=" + (embedded ? "tab" : "external"));
    var failures = 0;
    source.onopen = function () {
      failures = 0;
    };
    source.onerror = function () {
      failures += 1;
      // EventSource 自己会重连；连不上三次说明这个页面不是由影策托管打开的，
      // 说清楚比让用户对着一个不动的光标猜要好。
      if (failures === 3) hud("光标通道断开：这个画布可能不是由影策打开的");
    };
    source.onmessage = function (message) {
      var payload = null;
      try {
        payload = JSON.parse(message.data);
      } catch (e) {
        return;
      }
      if (payload && payload.type === "command") {
        runCommand(payload.command, payload.id);
        return;
      }
      if (payload && payload.type === "activity" && payload.replay === true) return;
      apply(payload);
    };
    // 断线由 EventSource 自己重连，这里不留定时器，也不在重连时清掉已有光标。
  }

  // 供诊断面板/控制台查看：光标有没有挂上、有没有收到过事件。
  w.__openAiCanvasAgentState = function () {
    return {
      mounted: !!host,
      placed: placed,
      cursorVisible: !!cursorEl && cursorEl.style.opacity !== "0",
      compact: compactMarks.length,
    };
  };

  /**
   * 窄宽下的顶部栏防换行。
   *
   * 画布顶栏在活动面板里被拖窄时，创作 / 时间线 这类标签会折成两行、挤压彼此。
   * 画布 CSS 允许换行，我们没有它的构建钩子，所以只能做**精确的最小干预**：
   *   1. 只看视口顶部 180px 内的元素；
   *   2. 用 Range 统计一段文字实际渲染成几行（rectCount > 1 才是真的换行，
   *      scrollWidth 判断不了换行）；
   *   3. 只给确实换行的元素加 "white-space:nowrap"，并用属性记下来，放宽后原样撤回。
   * 不用全局 nowrap 规则：那会把正文段落也一并毁掉。
   */
  var compactMarks = [];
  var compactTimer = 0;

  function textLineCount(el) {
    try {
      var range = document.createRange();
      range.selectNodeContents(el);
      var rects = range.getClientRects();
      if (!rects || rects.length === 0) return 0;
      // 同一个盒子的多行会给出多个 rect；水平并排的片段要去重，按 top 计数。
      var tops = {};
      for (var i = 0; i < rects.length; i += 1) {
        if (rects[i].width < 1 || rects[i].height < 1) continue;
        tops[Math.round(rects[i].top)] = true;
      }
      return Object.keys(tops).length;
    } catch (e) {
      return 0;
    }
  }

  function relaxCompact() {
    for (var i = 0; i < compactMarks.length; i += 1) {
      var el = compactMarks[i];
      el.style.whiteSpace = "";
      el.removeAttribute("data-oac-nowrap");
    }
    compactMarks = [];
  }

  function compactHeader() {
    // 关键：不要先全部撤回再重新加。每次撤回都会让顶栏实时折行又展开，
    // 看起来就是面板一直在闪烁跳动。只处理真正需要变化的元素。
    if (!w.innerWidth || w.innerWidth >= 1000) {
      if (compactMarks.length) relaxCompact();
      return;
    }
    var candidates = document.body ? document.body.querySelectorAll("header *, [role='tablist'] *, nav *") : [];
    var keep = [];
    for (var i = 0; i < candidates.length; i += 1) {
      var el = candidates[i];
      if (!el || el.nodeType !== 1) continue;
      var rect = el.getBoundingClientRect();
      if (rect.top > 180 || rect.height < 8 || rect.width < 8) continue;
      if (!el.firstChild || el.childElementCount > 3) continue;
      var already = el.getAttribute("data-oac-nowrap") === "1";
      if (!already && textLineCount(el) < 2) continue;
      if (!already) {
        el.style.whiteSpace = "nowrap";
        el.setAttribute("data-oac-nowrap", "1");
      }
      keep.push(el);
    }
    for (var j = 0; j < compactMarks.length; j += 1) {
      var old = compactMarks[j];
      if (keep.indexOf(old) >= 0) continue;
      old.style.whiteSpace = "";
      old.removeAttribute("data-oac-nowrap");
    }
    compactMarks = keep;
  }

  var compactRunning = false;
  var compactPending = false;
  function scheduleCompact() {
    if (!w.innerWidth || w.innerWidth >= 1000) {
      if (compactMarks.length) relaxCompact();
      return;
    }
    compactPending = true;
    // 连续 DOM 变更时不要每次 clearTimeout/setTimeout：只保留一个定时器，
    // 跑完如果期间又有变更再排下一次。旧写法在流式输出期间每秒上百次 timer 重排。
    if (compactTimer || compactRunning) return;
    compactTimer = w.setTimeout(function () {
      compactTimer = 0;
      compactPending = false;
      compactRunning = true;
      try { compactHeader(); } finally { compactRunning = false; }
      if (compactPending) scheduleCompact();
    }, 250);
  }

  function boot() {
    connect();
    scheduleCompact();
    // 面板被拖动改宽时也要重算；ResizeObserver 不存在就退回 resize。
    try {
      if (w.ResizeObserver && document.documentElement) {
        new w.ResizeObserver(scheduleCompact).observe(document.documentElement);
      } else {
        w.addEventListener("resize", scheduleCompact);
      }
    } catch (e) {
      w.addEventListener("resize", scheduleCompact);
    }
    // 画布是 SPA：路由切换会重建顶栏，DOM 变了要重新判定。节流在 scheduleCompact 里。
    try {
      new w.MutationObserver(scheduleCompact).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();`;
var OVERLAY_SCRIPT = SCRIPT;
function injectOverlay(html) {
  if (html.includes(OVERLAY_MARKER)) return html;
  const tag = `<script src="${OVERLAY_PATH}" ${OVERLAY_MARKER}></script>`;
  const headEnd = html.search(/<\/head\s*>/i);
  if (headEnd >= 0) return `${html.slice(0, headEnd)}${tag}${html.slice(headEnd)}`;
  return `${tag}${html}`;
}

// server/src/http/open-shell-page.ts
var OPEN_SHELL_PATH = "/__canvas/open";
var SHELL_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Open AI Canvas</title>
<style>
  html, body { margin: 0; height: 100%; background: #0b0b0c; color: #e6e6e8;
    font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
  #frame { border: 0; width: 100%; height: 100%; display: block; background: #0b0b0c; }
  #bar { position: fixed; inset: 0 0 auto 0; height: 0; }
  #hint { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%);
    background: rgba(17,17,19,.92); border: 1px solid rgba(255,255,255,.12); border-radius: 999px;
    padding: 6px 14px; opacity: 0; transition: opacity .2s ease; pointer-events: none; }
  #hint.show { opacity: 1; }
</style>
</head>
<body>
<iframe id="frame" title="Open AI Canvas" allow="clipboard-read; clipboard-write; fullscreen; download"></iframe>
<div id="bar"></div>
<div id="hint"></div>
<script>
(function () {
  "use strict";
  var frame = document.getElementById("frame");
  var hint = document.getElementById("hint");
  var current = "";

  function flash(text) {
    hint.textContent = text;
    hint.className = "show";
    setTimeout(function () { hint.className = ""; }, 2200);
  }

  function load(path) {
    if (!path || path === current) return;
    current = path;
    // 绝对地址 + 当前 origin：外壳页一旦被钉到固定 origin，iframe 必须跟着，
    // 否则 localStorage 会分成两套，用户在外面登录过、回到这里仍然看到登录框。
    frame.src = new URL(path, window.location.origin).href;
  }

  // 目标画布由服务端记住：MCP 工具改哪个画布，这里就跟到哪个。
  function poll() {
    fetch("/__canvas/open-target", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data) return;
        if (data.canvasId && data.path !== current) {
          load(data.path);
          flash("已切到画布 " + data.canvasId.slice(0, 6));
        } else if (!current) {
          load(data.path || "/");
        }
        if (data && data.origin && data.origin !== window.location.origin) {
          // 服务端自述的固定 origin 与当前页面不一致：整页搬过去，让两处用同一套存储。
          window.location.replace(data.origin + "/__canvas/open");
        }
      })
      .catch(function () { /* shim 重启中：下一次轮询自然会接上 */ });
  }

  poll();
  setInterval(poll, 1500);

  // iframe 里的画布自己跳路由（点项目卡片）时不改外层地址，只跟着换 src 之外什么都不做。
  frame.addEventListener("load", function () {
    try {
      var p = frame.contentWindow.location.pathname;
      if (p && p.indexOf("/canvas/") === 0) current = p;
    } catch (e) { /* 跨源时读不到，忽略 */ }
  });
})();
</script>
</body>
</html>`;
function openShellPage() {
  return SHELL_HTML;
}

// server/src/http/service-routes.ts
function sendJson(res, body, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(JSON.stringify(body));
}
function readJsonBody2(req, limit = 8 * 1024) {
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
function focusCommandOf(body) {
  if (!body || typeof body !== "object" || body.type !== "focus") return null;
  const text2 = (value) => typeof value === "string" && value.trim().length > 0 ? value.trim() : void 0;
  const nodeId = text2(body.nodeId);
  const canvasId = text2(body.canvasId);
  const label = text2(body.label);
  if (!nodeId && !canvasId) return null;
  return {
    type: "focus",
    ...canvasId ? { canvasId } : {},
    ...nodeId ? { nodeId } : {},
    ...label ? { label } : {}
  };
}
function directorySize(dir) {
  let total = 0;
  try {
    for (const entry of fs11.readdirSync(dir, { withFileTypes: true })) {
      const target2 = path13.join(dir, entry.name);
      total += entry.isDirectory() ? directorySize(target2) : statSize(target2);
    }
  } catch {
  }
  return total;
}
function handlePayloadReset(res) {
  const removed = [];
  let freedBytes = 0;
  const current = String(MANIFEST.payloadVersion || "");
  const versionOf = (name) => name.replace(/^agent-/, "");
  const looksLikeVersionDir = (name) => /^agent-\d+(\.\d+)+$/.test(name) || /^\d+(\.\d+)+$/.test(name);
  const roots = [PROVISION_DIR, AGENT_DIR].filter((dir) => typeof dir === "string" && dir.length > 0);
  for (const dir of roots) {
    let entries = [];
    try {
      entries = fs11.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const target2 = path13.join(dir, entry.name);
      if (entry.isFile() && /\.(partial\.zip|zip\.tmp)(\.part\d+)?$/.test(entry.name)) {
        try {
          freedBytes += statSize(target2);
          fs11.rmSync(target2, { force: true });
          removed.push(entry.name);
        } catch {
        }
        continue;
      }
      if (entry.isDirectory() && looksLikeVersionDir(entry.name) && versionOf(entry.name) !== current) {
        const before = directorySize(target2);
        try {
          fs11.rmSync(target2, { recursive: true, force: true });
          freedBytes += before;
          removed.push(entry.name);
        } catch {
        }
      }
    }
  }
  const payloadDir = path13.join(DATA_DIR, "payload");
  try {
    for (const entry of fs11.readdirSync(payloadDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.zip$/.test(entry.name)) continue;
      const target2 = path13.join(payloadDir, entry.name);
      const match = entry.name.match(/payload-(\d+(?:\.\d+)+)-/);
      const version = match ? match[1] : "";
      const unpacked = version && roots.some((dir) => {
        try {
          return fs11.existsSync(path13.join(dir, version));
        } catch {
          return false;
        }
      });
      if (!unpacked) continue;
      try {
        freedBytes += statSize(target2);
        fs11.rmSync(target2, { force: true });
        removed.push(entry.name);
      } catch {
      }
    }
  } catch {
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
    message: removed.length > 0 ? `已清理 ${(freedBytes / 1048576).toFixed(1)} MB 下载残留` : "没有需要清理的分片"
  });
}
function stateSnapshot(runtime = {}) {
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
    session: { present: Boolean(SESSION_TOKEN), storage: SESSION_KEY ? "aes-256-gcm" : "plaintext" }
  };
}
function servePreparation(req, res) {
  if (req.method === "GET" && req.url === OPEN_SHELL_PATH) {
    const body = Buffer.from(openShellPage(), "utf8");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(body);
    return;
  }
  if (req.method === "GET" && req.url?.startsWith("/__canvas/agent/summary")) {
    const query = new URLSearchParams(req.url.split("?")[1] ?? "");
    const minutes = Math.min(240, Math.max(1, Number(query.get("minutes")) || 30));
    sendJson(res, activitySummary(minutes * 60 * 1e3));
    return;
  }
  if (req.method === "POST" && req.url === "/__canvas/agent/command") {
    void readJsonBody2(req).then((body) => {
      const command = focusCommandOf(body);
      if (!command) {
        sendJson(res, { ok: false, code: "invalid-command" }, 400);
        return;
      }
      const frame = publishCanvasCommand(command);
      sendJson(res, { ok: true, id: frame.id, viewers: canvasPageViewerCount() });
    }).catch((error) => {
      if (res.writableEnded || req.destroyed) return;
      sendJson(
        res,
        { ok: false, code: error?.message === "body-too-large" ? "body-too-large" : "invalid-body" },
        400
      );
    });
    return;
  }
  if (req.method === "GET" && req.url === "/__canvas/open-target") {
    const canvasId = openTarget();
    if (!canvasId) {
      sendJson(res, { canvasId: null, path: canvasPathFor(null), origin: publicOrigin() || null });
      return;
    }
    const cached = openTargetCheck;
    const now = Date.now();
    if (cached.id === canvasId && now - cached.at < 2e3) {
      if (cached.ok) sendJson(res, { canvasId, path: canvasPathFor(canvasId), origin: publicOrigin() || null });
      else sendJson(res, { canvasId: null, path: canvasPathFor(null), origin: publicOrigin() || null });
      return;
    }
    void rawCanvasApi("GET", `/api/canvas-projects/${encodeURIComponent(canvasId)}`).then((check) => {
      const ok2 = check.status < 400 && check.body && check.body.code !== 404 && check.body?.data !== null;
      openTargetCheck = { id: canvasId, ok: ok2, at: Date.now() };
      if (!ok2) {
        clearOpenTarget();
        sendJson(res, { canvasId: null, path: canvasPathFor(null), origin: publicOrigin() || null, dropped: canvasId });
        return;
      }
      sendJson(res, { canvasId, path: canvasPathFor(canvasId), origin: publicOrigin() || null });
    });
    return;
  }
  if (req.method === "POST" && req.url === "/__canvas/agent/command-result") {
    void readJsonBody2(req).then((body) => {
      const id = Number(body?.id);
      if (!Number.isFinite(id)) {
        sendJson(res, { ok: false, code: "invalid-id" }, 400);
        return;
      }
      const accepted = resolveCanvasCommandResult(id, body?.result ?? null);
      sendJson(res, { ok: true, accepted });
    }).catch(() => sendJson(res, { ok: false, code: "invalid-body" }, 400));
    return;
  }
  if (req.url === "/__canvas/agent/control" && req.method === "POST") {
    void readJsonBody2(req).then((body) => {
      const action = String(body?.action || "");
      const mode = action === "stop" ? "stop" : action === "resume" ? "resume" : action === "takeover" ? "takeover" : "";
      if (!mode) {
        sendJson(res, { ok: false, code: "invalid-action" }, 400);
        return;
      }
      publishCanvasCommand({ type: "control", mode });
      sendJson(res, { ok: true, mode });
    }).catch(() => sendJson(res, { ok: false, code: "invalid-body" }, 400));
    return;
  }
  if (req.url === "/__canvas/agent/policy") {
    if (req.method === "GET") {
      sendJson(res, { ok: true, ...agentPolicy, active: agentIsActive(), viewers: { ...surfaceCounts } });
      return;
    }
    if (req.method === "POST") {
      void readJsonBody2(req).then((body) => {
        const next = {};
        if (typeof body?.controlTab === "boolean") next.controlTab = body.controlTab;
        if (typeof body?.controlExternal === "boolean") next.controlExternal = body.controlExternal;
        const saved = saveAgentPolicy(next);
        publishCanvasCommand({ type: "policy", controlTab: saved.controlTab, controlExternal: saved.controlExternal });
        sendJson(res, { ok: true, ...saved, active: agentIsActive(), viewers: { ...surfaceCounts } });
      }).catch(() => sendJson(res, { ok: false, code: "invalid-body" }, 400));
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
  if ((req.method === "GET" || req.method === "HEAD") && req.url === OVERLAY_PATH) {
    const body = Buffer.from(OVERLAY_SCRIPT, "utf8");
    res.writeHead(200, {
      "Content-Type": "text/javascript; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(req.method === "HEAD" ? void 0 : body);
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
  if (req.method === "GET" && req.url === "/__canvas/tools") {
    sendJson(res, {
      tools: MCP_TOOLS.map((tool) => ({
        name: tool.name,
        description: tool.description,
        group: MCP_TOOL_GROUPS[tool.name] ?? "other"
      }))
    });
    return;
  }
  if (req.method === "GET" && req.url === "/__canvas/features") {
    void readFeatureSwitches().then(
      (result) => sendJson(res, result),
      (error) => sendJson(res, { ok: false, code: error?.code ?? "features-unavailable" })
    );
    return;
  }
  if (req.method === "GET" && req.url === "/__canvas/update-check") {
    void checkPayloadUpdate().then((result) => sendJson(res, { ok: true, ...result })).catch((error) => {
      sendJson(res, { ok: false, code: error?.code ?? "update-check-failed", message: error?.message ?? String(error) });
    });
    return;
  }
  if (req.method === "POST" && req.url === "/__canvas/upgrade") {
    void upgradePayload().then((result) => sendJson(res, { ok: true, ...result })).catch((error) => {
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
          error: { code: -32e3, message: "Runtime is still preparing" }
        })
      );
    });
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  res.end(progressPage());
}
var AGENT_POLICY_FILE = path13.join(DATA_DIR, "agent-policy.json");
var agentPolicy = { controlTab: true, controlExternal: true };
try {
  const raw = fs11.readFileSync(AGENT_POLICY_FILE, "utf8");
  const parsed = JSON.parse(raw);
  if (typeof parsed?.controlTab === "boolean") agentPolicy.controlTab = parsed.controlTab;
  if (typeof parsed?.controlExternal === "boolean") agentPolicy.controlExternal = parsed.controlExternal;
  if (typeof parsed?.controlBoth === "boolean" && parsed.controlTab === void 0 && parsed.controlExternal === void 0) {
    agentPolicy.controlTab = parsed.controlBoth;
    agentPolicy.controlExternal = parsed.controlBoth;
  }
} catch {
}
var surfaceCounts = { tab: 0, external: 0 };
var openTargetCheck = { id: null, ok: false, at: 0 };
function saveAgentPolicy(next) {
  agentPolicy = { ...agentPolicy, ...next };
  try {
    fs11.mkdirSync(DATA_DIR, { recursive: true });
    fs11.writeFileSync(AGENT_POLICY_FILE, JSON.stringify(agentPolicy), "utf8");
  } catch {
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
    "X-Accel-Buffering": "no"
  });
  res.write("retry: 2000\n\n");
  const push = (frame) => {
    try {
      res.write(`data: ${JSON.stringify(frame)}

`);
    } catch {
    }
  };
  const pushActivity = (event, replay = false) => push({ type: "activity", ...event, ...replay ? { replay: true } : {} });
  for (const event of agentActivityBacklog().slice(-6)) pushActivity(event, true);
  const unsubscribe = subscribeAgentActivity((event) => pushActivity(event, false));
  const unsubscribeCommands = subscribeCanvasCommands(push);
  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
    }
  }, 15e3);
  const close = () => {
    clearInterval(heartbeat);
    unsubscribe();
    unsubscribeCommands();
  };
  req.on("close", close);
  res.on("close", close);
}
async function readFeatureSwitches() {
  const { status, body } = await rawCanvasApi("GET", "/api/features");
  if (status === 401) return { ok: false, code: "canvas-login-required" };
  if (status !== 200) {
    return { ok: false, code: body?.code ?? "canvas-unreachable", message: body?.message ?? null };
  }
  const features = body?.data?.features;
  if (!features || typeof features !== "object") return { ok: false, code: "features-missing" };
  const seeded2 = await seedLocalFeatureDefaults(features).catch(() => void 0);
  return { ok: true, features: seeded2 ?? features, settingsPath: "/admin/settings/features" };
}

// server/src/http/web-dist-hosting.ts
import fs12 from "node:fs";
import path14 from "node:path";
var WEB_MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".pdf": "application/pdf"
};
function webCacheControl(relativePath) {
  return /^\/assets\//.test(relativePath) ? "public, max-age=31536000, immutable" : "no-cache";
}
function contentTypeOf(filePath) {
  return WEB_MIME[path14.extname(filePath).toLowerCase()] ?? "application/octet-stream";
}
function overlayDisabled() {
  try {
    return fs12.existsSync(path14.join(DATA_DIR, "no-agent-overlay"));
  } catch {
    return false;
  }
}
function sendWebHtml(req, res, filePath, relativePath) {
  let html = "";
  try {
    html = fs12.readFileSync(filePath, "utf8");
  } catch {
    sendWebNotFound(res, relativePath);
    return;
  }
  const body = Buffer.from(overlayDisabled() ? html : injectOverlay(html), "utf8");
  res.writeHead(200, {
    "Content-Type": contentTypeOf(filePath),
    "Content-Length": body.length,
    "Cache-Control": webCacheControl(relativePath),
    "X-Content-Type-Options": "nosniff"
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}
function sendWebFile(req, res, filePath, relativePath) {
  let stat = null;
  try {
    stat = fs12.statSync(filePath);
  } catch {
    stat = null;
  }
  if (!stat || !stat.isFile()) {
    sendWebNotFound(res, relativePath);
    return;
  }
  if (path14.extname(filePath).toLowerCase() === ".html") {
    sendWebHtml(req, res, filePath, relativePath);
    return;
  }
  res.writeHead(200, {
    "Content-Type": contentTypeOf(filePath),
    "Content-Length": stat.size,
    "Cache-Control": webCacheControl(relativePath),
    "X-Content-Type-Options": "nosniff"
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const stream = fs12.createReadStream(filePath);
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}
function sendWebNotFound(res, pathname) {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end(`Not found: ${pathname}`);
}
function resolveWebAsset(pathname) {
  let decoded = "";
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { file: null, relative: pathname, reason: "bad-path" };
  }
  if (decoded.includes("\0") || decoded.includes("\\")) {
    return { file: null, relative: pathname, reason: "bad-path" };
  }
  if (decoded.split(/[\\/]+/).some((segment) => segment === "..")) {
    return { file: null, relative: pathname, reason: "bad-path" };
  }
  const normalized = path14.posix.normalize(decoded);
  if (normalized.includes("..")) {
    return { file: null, relative: pathname, reason: "bad-path" };
  }
  const root = path14.resolve(WEB_DIST);
  const target2 = path14.resolve(root, `.${normalized}`);
  if (target2 !== root && !target2.startsWith(root + path14.sep)) {
    return { file: null, relative: pathname, reason: "bad-path" };
  }
  const candidate = fs12.existsSync(target2) && fs12.statSync(target2).isDirectory() ? path14.join(target2, "index.html") : target2;
  if (!fs12.existsSync(candidate)) {
    return { file: null, relative: normalized, reason: "missing" };
  }
  return { file: candidate, relative: candidate === target2 ? normalized : `${normalized.replace(/\/$/, "")}/index.html` };
}
function isNavigationRequest(req, pathname) {
  const accept = String(req.headers.accept ?? "");
  if (accept.includes("text/html")) return true;
  return path14.posix.extname(pathname) === "";
}
function isApiPath(pathname) {
  return pathname === "/api" || pathname.startsWith("/api/");
}
function serveWebAsset(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  if (!hasWebBundle()) return false;
  const resolved = resolveWebAsset(pathname);
  if (resolved.reason === "bad-path") {
    sendWebNotFound(res, pathname);
    return true;
  }
  if (resolved.file) {
    sendWebFile(req, res, resolved.file, resolved.relative);
    return true;
  }
  if (isNavigationRequest(req, pathname)) {
    sendWebFile(req, res, webIndexPath(), "/index.html");
    return true;
  }
  sendWebNotFound(res, pathname);
  return true;
}

// server/src/canvas/canvas-operation-sanitizer.ts
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function isValidPosition(value) {
  return Boolean(value) && typeof value === "object" && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}
function sanitizeCanvasOperationsBody(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.operations)) return { body, changed: 0 };
  let changed = 0;
  const operations = [];
  for (const operation of body.operations) {
    if (!operation || typeof operation !== "object") {
      operations.push(operation);
      continue;
    }
    if (operation.type === "create_node" && operation.node && typeof operation.node === "object") {
      const node = operation.node;
      const fallbackSize = defaultNodeSize(node.type, node.metadata);
      const nextNode = { ...node };
      let touched = false;
      if (!isValidPosition(node.position)) {
        nextNode.position = { x: 0, y: 0 };
        touched = true;
      }
      if (!isFiniteNumber(node.width) || node.width <= 0) {
        nextNode.width = fallbackSize.width;
        touched = true;
      }
      if (!isFiniteNumber(node.height) || node.height <= 0) {
        nextNode.height = fallbackSize.height;
        touched = true;
      }
      if (touched) {
        operations.push({ ...operation, node: nextNode });
        changed += 1;
      } else {
        operations.push(operation);
      }
      continue;
    }
    if (operation.type !== "patch_node" || !operation.patch || typeof operation.patch !== "object") {
      operations.push(operation);
      continue;
    }
    const patch = { ...operation.patch };
    const before = operation.before && typeof operation.before === "object" ? { ...operation.before } : null;
    const dropped = [];
    if (Object.prototype.hasOwnProperty.call(patch, "position") && !isValidPosition(patch.position)) {
      delete patch.position;
      dropped.push("position");
    }
    if (Object.prototype.hasOwnProperty.call(patch, "width") && (!isFiniteNumber(patch.width) || patch.width <= 0)) {
      delete patch.width;
      dropped.push("width");
    }
    if (Object.prototype.hasOwnProperty.call(patch, "height") && (!isFiniteNumber(patch.height) || patch.height <= 0)) {
      delete patch.height;
      dropped.push("height");
    }
    for (const key of Object.keys(patch)) {
      if ((key === "position.x" || key === "position.y") && !isFiniteNumber(patch[key])) {
        delete patch[key];
        dropped.push(key);
      }
      if ((key === "width" || key === "height") && (!isFiniteNumber(patch[key]) || patch[key] <= 0)) {
        delete patch[key];
        dropped.push(key);
      }
    }
    if (dropped.length === 0) {
      operations.push(operation);
      continue;
    }
    changed += 1;
    if (before) for (const key of dropped) delete before[key];
    if (Object.keys(patch).length === 0) continue;
    operations.push({ ...operation, patch, ...before ? { before } : {} });
  }
  if (changed === 0) return { body, changed: 0 };
  return { body: { ...body, operations }, changed };
}

// server/src/http/stable-origin-binding.ts
var STABLE_SERVER = null;
var REQUEST_HANDLER = null;
function loadRememberedPort() {
  try {
    const port2 = Number(JSON.parse(fs13.readFileSync(ORIGIN_FILE, "utf8"))?.port);
    return Number.isInteger(port2) && port2 > 0 ? port2 : 0;
  } catch {
    return 0;
  }
}
function rememberPort(port2) {
  try {
    fs13.mkdirSync(DATA_DIR, { recursive: true });
    const body = { port: port2, origin: `http://127.0.0.1:${port2}`, savedAt: (/* @__PURE__ */ new Date()).toISOString() };
    fs13.writeFileSync(ORIGIN_FILE, `${JSON.stringify(body, null, 2)}
`);
  } catch (err) {
    console.error("[open-ai-canvas] Failed to remember browser origin:", err.message);
  }
}
function stablePortCandidates() {
  const raw = process.env.CANVAS_STABLE_PORTS;
  const override = typeof raw === "string" ? raw.trim() : "";
  if (/^(off|none|false|0)$/i.test(override)) return [];
  const explicit = override ? override.split(",").map((value) => Number(value.trim())).filter((value) => Number.isInteger(value) && value > 0) : [];
  const remembered = loadRememberedPort();
  const list = explicit.length ? [...explicit, remembered] : [...remembered ? [remembered] : [], ...STABLE_ORIGIN_PORTS];
  return [...new Set(list)].filter((port2) => port2 > 0 && port2 !== HOST_PORT && port2 < 65536);
}
function listenStable(port2) {
  return new Promise((resolve) => {
    const server = http4.createServer((req, res) => {
      if (!REQUEST_HANDLER) {
        res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
        res.end("starting");
        return;
      }
      REQUEST_HANDLER(req, res);
    });
    server.once("error", (err) => resolve({ server: null, error: err }));
    server.listen(port2, "127.0.0.1", () => resolve({ server, error: null }));
  });
}
async function bindStableOrigin() {
  if (fs13.existsSync(path15.join(DATA_DIR, "no-stable-origin"))) {
    console.log("[open-ai-canvas] no-stable-origin present; keeping the host port as browser origin");
    return;
  }
  for (const port2 of stablePortCandidates()) {
    const { server, error } = await listenStable(port2);
    if (!server) {
      console.error(`[open-ai-canvas] Port ${port2} unavailable (${error?.code || error?.message}); trying next`);
      continue;
    }
    STABLE_SERVER = server;
    assignPublicOrigin(`http://127.0.0.1:${port2}`, port2);
    rememberPort(port2);
    console.log(`[open-ai-canvas] Browser origin ${publicOrigin()}`);
    return;
  }
  console.error("[open-ai-canvas] No stable origin port available; browser state will not survive a restart");
}
function shouldPinOrigin(req, pathname) {
  if (!stablePort()) return false;
  if (req.socket?.localPort !== HOST_PORT) return false;
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  if (!String(req.headers.accept || "").includes("text/html")) return false;
  if (pathname === OPEN_SHELL_PATH) return true;
  if (/^\/(api|bridge|__canvas|mcp)(\/|$)/.test(pathname)) return false;
  return true;
}
function redirectToPinnedOrigin(req, res) {
  res.writeHead(302, { Location: `${publicOrigin()}${req.url || "/"}`, "Cache-Control": "no-store" });
  res.end();
}
async function verifyCapturedSession(token) {
  if (!goPort) return false;
  return await new Promise((resolve) => {
    const req = http4.request(
      {
        hostname: "127.0.0.1",
        port: goPort,
        path: "/api/auth/profile",
        method: "GET",
        headers: { Cookie: `open_ai_canvas_session=${token}` },
        timeout: 5e3
      },
      (res) => {
        res.resume();
        if (res.statusCode === 401 || res.statusCode === 403) {
          if (currentSessionToken() === token) {
            setSessionToken(null);
            saveSession(null);
            console.log("[open-ai-canvas] Captured session rejected by this canvas; dropped");
            resolve(false);
            return;
          }
        }
        resolve(res.statusCode === 200);
      }
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}
function startProxy() {
  try {
    bridgeToken();
  } catch (err) {
    console.error("[open-ai-canvas] Failed to initialise bridge token:", err.message);
  }
  const server = http4.createServer((req, res) => {
    const pathname = (req.url || "/").split("?")[0];
    if (isPluginServicePath(pathname)) {
      const cors = corsHeadersFor(req.headers.origin);
      if (cors) {
        for (const [key, value] of Object.entries(cors)) res.setHeader(key, value);
      }
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }
    }
    if (shouldPinOrigin(req, pathname)) {
      redirectToPinnedOrigin(req, res);
      return;
    }
    if (req.method === "GET" && pathname === "/__canvas/state") {
      sendJson(res, stateSnapshot({ origin: publicOrigin(), originPinned: Boolean(stablePort()) }));
      return;
    }
    if (req.method === "POST" && pathname === "/__canvas/payload/reset") {
      handlePayloadReset(res);
      return;
    }
    if (serveBridge(req, res, pathname, publicOrigin())) return;
    const ownsCanvasRoute = pathname === "/__canvas" || pathname.startsWith("/__canvas/");
    if (!goPort || ownsCanvasRoute) {
      servePreparation(req, res);
      return;
    }
    if (req.method === "POST" && pathname === "/mcp") {
      handleMcpRequest(req, res);
      return;
    }
    if (pathname === "/mcp") {
      res.writeHead(405, { Allow: "POST", "Content-Type": "text/plain; charset=utf-8" });
      res.end("Method Not Allowed");
      return;
    }
    {
      const cookieHeader = String(req.headers.cookie || "");
      const match = cookieHeader.match(/open_ai_canvas_session=([^;]+)/);
      const candidate = match?.[1];
      if (candidate && candidate !== currentSessionToken()) {
        void verifyCapturedSession(candidate).then((valid) => {
          if (valid) {
            setSessionToken(candidate);
            saveSession(candidate);
          }
        });
      }
    }
    if (!isApiPath(pathname) && serveWebAsset(req, res, pathname)) return;
    const writeOperations = req.method === "PATCH" && /^\/api\/canvas-projects\/[^/]+\/operations$/.test(pathname);
    const sendToBackend = (headers, body) => {
      const proxyReq2 = http4.request(
        {
          hostname: "127.0.0.1",
          port: goPort,
          path: req.url,
          method: req.method,
          headers
        },
        (proxyRes) => {
          const setCookie = proxyRes.headers["set-cookie"];
          if (setCookie) {
            const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
            for (const cookie of cookies) {
              const match = cookie.match(/open_ai_canvas_session=([^;]+)/);
              if (match) {
                setSessionToken(match[1]);
                saveSession(match[1]);
                console.log("[open-ai-canvas] Session captured");
                void verifyCapturedSession(match[1]);
              }
            }
          }
          res.writeHead(proxyRes.statusCode, embeddableResponseHeaders(proxyRes.headers));
          proxyRes.pipe(res);
        }
      );
      proxyReq2.on("error", (err) => {
        res.writeHead(502, { "Content-Type": "text/plain" });
        res.end(`Bad Gateway: ${err.message}`);
      });
      if (body !== void 0) proxyReq2.end(body);
      else req.pipe(proxyReq2);
    };
    if (writeOperations && String(req.headers["content-type"] || "").includes("application/json")) {
      const chunks = [];
      let size = 0;
      req.on("data", (chunk) => {
        size += chunk.length;
        if (size > 64 * 1024 * 1024) {
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        let bodyText = raw;
        try {
          const parsed = JSON.parse(raw);
          const sanitized = sanitizeCanvasOperationsBody(parsed);
          if (sanitized.changed > 0) {
            bodyText = JSON.stringify(sanitized.body);
            console.log(`[open-ai-canvas] Dropped ${sanitized.changed} invalid node position write(s) before canvas operations`);
          }
          const headers = { ...req.headers };
          delete headers["content-length"];
          delete headers["accept-encoding"];
          headers["content-length"] = String(Buffer.byteLength(bodyText));
          sendToBackend(headers, bodyText);
        } catch {
          const headers = { ...req.headers };
          sendToBackend(headers, raw);
        }
      });
      return;
    }
    const proxyReq = http4.request(
      {
        hostname: "127.0.0.1",
        port: goPort,
        path: req.url,
        method: req.method,
        headers: req.headers
      },
      (proxyRes) => {
        const setCookie = proxyRes.headers["set-cookie"];
        if (setCookie) {
          const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
          for (const cookie of cookies) {
            const match = cookie.match(/open_ai_canvas_session=([^;]+)/);
            if (match) {
              setSessionToken(match[1]);
              saveSession(match[1]);
              console.log("[open-ai-canvas] Session captured");
              void verifyCapturedSession(match[1]);
            }
          }
        }
        res.writeHead(proxyRes.statusCode, embeddableResponseHeaders(proxyRes.headers));
        proxyRes.pipe(res);
      }
    );
    proxyReq.on("error", (err) => {
      res.writeHead(502, { "Content-Type": "text/plain" });
      res.end(`Bad Gateway: ${err.message}`);
    });
    req.pipe(proxyReq);
  });
  REQUEST_HANDLER = (req, res) => server.emit("request", req, res);
  server.on("upgrade", (req, socket, head) => {
    if (!goPort) {
      socket.destroy();
      return;
    }
    const targetSocket = net3.connect(goPort, "127.0.0.1", () => {
      let upgradeReq = `${req.method} ${req.url} HTTP/${req.httpVersion}\r
`;
      for (const [key, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) {
          for (const v of value) upgradeReq += `${key}: ${v}\r
`;
        } else {
          upgradeReq += `${key}: ${value}\r
`;
        }
      }
      upgradeReq += "\r\n";
      targetSocket.write(upgradeReq);
      if (head && head.length) targetSocket.write(head);
      targetSocket.pipe(socket);
      socket.pipe(targetSocket);
    });
    targetSocket.on("error", () => socket.destroy());
    socket.on("error", () => targetSocket.destroy());
  });
  if (STABLE_SERVER) {
    STABLE_SERVER.on("upgrade", (req, socket, head) => server.emit("upgrade", req, socket, head));
  }
  server.listen(HOST_PORT, "127.0.0.1", () => {
    console.log(`[open-ai-canvas] Proxy listening on http://127.0.0.1:${HOST_PORT}`);
  });
  return server;
}

// server/src/canvas/canvas-layout-guard.ts
var LAYOUT_STEP_X2 = 520;
var LAYOUT_STEP_Y2 = 360;
var GUARD_INTERVAL_MS = 2500;
var lastRepairAt = /* @__PURE__ */ new Map();
var lastRevision = /* @__PURE__ */ new Map();
var running = false;
function validPos(pos) {
  return Boolean(pos && typeof pos === "object" && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)));
}
function repairOperations(project) {
  const nodes = Array.isArray(project?.nodes) ? project.nodes : [];
  const connections = Array.isArray(project?.connections) ? project.connections : [];
  if (nodes.length === 0) return [];
  const badPosition = nodes.filter((node) => !validPos(node?.position));
  const badSize = nodes.filter((node) => {
    const width = Number(node?.width);
    const height = Number(node?.height);
    return !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0;
  });
  const parents = /* @__PURE__ */ new Map();
  const children = /* @__PURE__ */ new Map();
  for (const conn of connections) {
    const from = conn?.fromNodeId;
    const to = conn?.toNodeId;
    if (!from || !to) continue;
    if (!parents.has(to)) parents.set(to, []);
    parents.get(to).push(from);
    if (!children.has(from)) children.set(from, []);
    children.get(from).push(to);
  }
  const positions = /* @__PURE__ */ new Map();
  for (const node of nodes) if (validPos(node.position)) positions.set(node.id, { x: Number(node.position.x), y: Number(node.position.y) });
  const anchorOf = (id, seen) => {
    if (positions.has(id)) return positions.get(id);
    if (seen.has(id)) return null;
    seen.add(id);
    for (const parent of parents.get(id) ?? []) {
      const base = anchorOf(parent, seen);
      if (base) return { x: base.x + LAYOUT_STEP_X2, y: base.y };
    }
    for (const child of children.get(id) ?? []) {
      const base = anchorOf(child, seen);
      if (base) return { x: base.x - LAYOUT_STEP_X2, y: base.y };
    }
    return null;
  };
  const used = /* @__PURE__ */ new Set();
  for (const pos of positions.values()) used.add(`${pos.x}:${pos.y}`);
  let maxY = 0;
  for (const pos of positions.values()) maxY = Math.max(maxY, pos.y);
  let fallbackRow = Math.floor(maxY / LAYOUT_STEP_Y2) + 1;
  const patches = /* @__PURE__ */ new Map();
  const addPatch = (id, patch) => {
    patches.set(id, { ...patches.get(id) ?? {}, ...patch });
    positions.set(id, patch.position ?? positions.get(id));
  };
  for (const node of badPosition) {
    let pos = anchorOf(node.id, /* @__PURE__ */ new Set());
    if (pos) {
      while (used.has(`${pos.x}:${pos.y}`)) pos = { x: pos.x, y: pos.y + LAYOUT_STEP_Y2 };
    } else {
      let posFallback = { x: 0, y: fallbackRow * LAYOUT_STEP_Y2 };
      while (used.has(`${posFallback.x}:${posFallback.y}`)) {
        fallbackRow += 1;
        posFallback = { x: 0, y: fallbackRow * LAYOUT_STEP_Y2 };
      }
      fallbackRow += 1;
      pos = posFallback;
    }
    used.add(`${pos.x}:${pos.y}`);
    addPatch(node.id, { position: pos });
  }
  for (const node of badSize) {
    const size = defaultNodeSize(node?.type, node?.metadata);
    const patch = {};
    const width = Number(node?.width);
    const height = Number(node?.height);
    if (!Number.isFinite(width) || width <= 0) patch.width = size.width;
    if (!Number.isFinite(height) || height <= 0) patch.height = size.height;
    if (Object.keys(patch).length > 0) addPatch(node.id, patch);
  }
  const effective = nodes.map((node) => {
    const patch = patches.get(node.id);
    return {
      ...node,
      ...patch?.position ? { position: patch.position } : {},
      ...patch?.width !== void 0 ? { width: patch.width } : {},
      ...patch?.height !== void 0 ? { height: patch.height } : {}
    };
  });
  for (const moved of resolveOverlaps(effective)) addPatch(moved.id, { position: moved.position });
  return [...patches.entries()].map(([id, patch]) => ({ type: "patch_node", id, patch }));
}
async function repairOnce() {
  if (running) return;
  running = true;
  try {
    const listed = await rawCanvasApi("GET", "/api/canvas-projects?page=1&pageSize=8");
    if (listed.status !== 200) return;
    const projects = Array.isArray(listed.body?.data?.projects) ? listed.body.data.projects : [];
    for (const summary of projects.slice(0, 5)) {
      const id = summary?.id;
      if (typeof id !== "string" || !id) continue;
      const summaryRevision = `${summary?.revision ?? ""}:${summary?.updatedAt ?? ""}`;
      if (lastRevision.get(id) === summaryRevision) continue;
      lastRevision.set(id, summaryRevision);
      const fetched = await rawCanvasApi("GET", `/api/canvas-projects/${encodeURIComponent(id)}`);
      if (fetched.status !== 200) continue;
      const project = fetched.body?.data?.project ?? fetched.body?.data;
      const operations = repairOperations(project);
      if (operations.length === 0) continue;
      const now = Date.now();
      if (now - (lastRepairAt.get(id) ?? 0) < 5e3) continue;
      lastRepairAt.set(id, now);
      const revision = project?.revision;
      const patched = await rawCanvasApi("PATCH", `/api/canvas-projects/${encodeURIComponent(id)}/operations`, {
        operations,
        ...revision !== void 0 ? { baseRevision: revision } : {},
        mutationId: `layout-guard-${now}-${Math.random().toString(36).slice(2, 10)}`
      });
      if (patched.status >= 200 && patched.status < 300) {
        publishCanvasCommand({ type: "fit", canvasId: id });
      }
    }
  } catch {
  } finally {
    running = false;
  }
}
function startCanvasLayoutGuard() {
  const timer = setInterval(() => void repairOnce(), GUARD_INTERVAL_MS);
  timer.unref?.();
  void repairOnce();
}

// server/src/boot.ts
await bindStableOrigin();
startProxy();
void prepareRuntime();
startCanvasLayoutGuard();
