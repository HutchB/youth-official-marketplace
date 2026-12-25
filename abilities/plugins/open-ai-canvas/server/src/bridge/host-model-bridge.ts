/**
 * 宿主智能体 ↔ 画布的作业通道
 *
 * 由 server/src/boot.ts 按职责切出。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../core/service-config.ts";
import { bridgeAdminChannelModels, bridgeAdminChannels, rawCanvasApi, readCanvasModelCatalog } from "../protocol/mcp-protocol-server.ts";
import {
  createCanvasTask,
  readCanvasCatalog,
  readCanvasTask,
  streamCanvasResource,
  type CanvasModelKind,
} from "../canvas/canvas-catalog.ts";
import { sendJson } from "../http/service-routes.ts";
import { pinChannelOrigin } from "./bridge-channel-pin.ts";
import {
  completeMediaJob,
  enqueueMediaJob,
  readMediaBlob,
  storeMediaBlob,
  takeMediaJob,
} from "./media-bridge-queue.ts";

export const BRIDGE_FILE = path.join(DATA_DIR, "bridge.json");
export const BRIDGE_JOB_TTL_MS = 5 * 60_000;
export const BRIDGE_IDLE_MS = 180_000;
export const BRIDGE_LONGPOLL_MS = 25_000;
export const BRIDGE_EXECUTOR_STALE_MS = 45_000;

export function loadBridgeState() {
  try {
    return JSON.parse(fs.readFileSync(BRIDGE_FILE, "utf8"));
  } catch {
    return {};
  }
}

export function saveBridgeState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(BRIDGE_FILE, JSON.stringify(state, null, 2), { mode: 0o600 });
}

// token 只存在本机数据目录，画布渠道里那一份是它自己的渠道密钥，两边不共用。
export function bridgeToken() {
  const state = loadBridgeState();
  if (typeof state.token === "string" && state.token.length >= 32) return state.token;
  const token = crypto.randomBytes(24).toString("hex");
  saveBridgeState({ ...state, token, createdAt: new Date().toISOString() });
  return token;
}

/**
 * 一条桥接任务：画布发起的补全请求在这里排队，插件视图里的执行者长轮询取走之后回填。
 */
export type BridgeJob = {
  id: string;
  createdAt: number;
  created: number;
  model: any;
  messages: any[];
  temperature: any;
  max_tokens: any;
  stream: boolean;
  text: string;
  headersSent: boolean;
  finished: boolean;
  assigned: boolean;
  res: any;
  idleTimer?: any;
  [key: string]: any;
};

export const BRIDGE = {
  models: [],
  modelsAt: 0,
  lastPollAt: 0,
  jobs: new Map(),
  waiters: [],
};

// 「执行者在线」= 最近一次长轮询还在窗口内。插件视图被关掉时它会自然过期，
// 于是画布拿到的是明确的 503 而不是无限等下去。
export function bridgeExecutorOnline() {
  return BRIDGE.lastPollAt > 0 && Date.now() - BRIDGE.lastPollAt < BRIDGE_EXECUTOR_STALE_MS;
}

export function bridgeJson(res, status, body) {
  sendJson(res, body, status);
}

export function bridgeUnauthorized(res) {
  res.writeHead(401, { "Content-Type": "application/json", "WWW-Authenticate": "Bearer" });
  res.end(JSON.stringify({ error: { message: "Invalid bridge token", code: "bridge-unauthorized" } }));
}

export function bridgeAuthorized(req) {
  const header = String(req.headers.authorization ?? "");
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token.length > 0 && token === bridgeToken();
}

// 返回 any：请求体是外部输入，字段形状由调用点各自校验（不在这里造假类型）。
export function readJsonBody(req: any): Promise<any> {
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

export function sweepBridgeJobs() {
  const now = Date.now();
  for (const [id, job] of BRIDGE.jobs) {
    if (now - job.createdAt < BRIDGE_JOB_TTL_MS) continue;
    job.finished = true;
    BRIDGE.jobs.delete(id);
    try {
      job.res.destroy();
    } catch {}
  }
}

/** 把一条排队中的 chat 请求转成 SSE；首次写之前不锁状态码，错能报成 502。 */
export function bridgeWriteChunk(job, delta) {
  if (job.finished) return;
  if (!job.headersSent) {
    job.res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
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
      choices: [{ index: 0, delta: { content: delta }, finish_reason: null }],
    })}\n\n`,
  );
}

export function bridgeFinishJob(job, error) {
  if (job.finished) return;
  job.finished = true;
  BRIDGE.jobs.delete(job.id);
  clearTimeout(job.idleTimer);
  if (error) {
    if (!job.headersSent) {
      bridgeJson(job.res, 502, {
        error: { message: error.message || String(error), code: error.code || "bridge-executor-error" },
      });
      return;
    }
    job.res.write(
      `data: ${JSON.stringify({ error: { message: error.message || String(error), code: error.code || "bridge-executor-error" } })}\n\n`,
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
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      })}\n\n`,
    );
    job.res.write("data: [DONE]\n\n");
    job.res.end();
    return;
  }

  bridgeJson(job.res, 200, {
    id: job.id,
    object: "chat.completion",
    created: Math.floor(job.created / 1000),
    model: job.model || "youth-host",
    choices: [{ index: 0, message: { role: "assistant", content: job.text }, finish_reason: "stop" }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  });
}

/** 给最近一条长轮询立刻回话；没有挂在里面的请求就只能等下一次轮询。 */
export function bridgeWakeWaiter() {
  const waiter = BRIDGE.waiters.shift();
  if (!waiter) return;
  clearTimeout(waiter.timer);
  const jobs = [...BRIDGE.jobs.values()].filter((job) => !job.assigned).slice(0, 4);
  for (const job of jobs) job.assigned = true;
  bridgeJson(waiter.res, 200, { jobs: jobs.map(bridgeJobEnvelope) });
}

export function bridgeJobEnvelope(job) {
  return {
    id: job.id,
    kind: "chat",
    stream: job.stream,
    model: job.model,
    messages: job.messages,
    ...(job.temperature !== undefined && { temperature: job.temperature }),
    ...(job.max_tokens !== undefined && { max_tokens: job.max_tokens }),
  };
}

export function bridgeCollectJobs(res) {
  const jobs = [...BRIDGE.jobs.values()].filter((job) => !job.assigned).slice(0, 4);
  for (const job of jobs) job.assigned = true;
  bridgeJson(res, 200, { jobs: jobs.map(bridgeJobEnvelope) });
}

/**
 * 画布文本模型代理：把 OpenAI chat 请求转成画布 canvas_text 任务并轮询结果。
 * 只支持非流式请求的 SSE 简单回放（一次性输出一个 delta 再 [DONE]）。
 */
async function bridgeServeCanvasText(req, res) {
  try {
    const body = await readJsonBody(req);
    const model = typeof body?.model === "string" ? body.model.trim() : "";
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const prompt = messages
      .map((message) => {
        const role = typeof message?.role === "string" ? message.role : "user";
        const content =
          typeof message?.content === "string"
            ? message.content
            : Array.isArray(message?.content)
              ? message.content.map((part) => (typeof part?.text === "string" ? part.text : "")).join("")
              : "";
        return content ? `${role}:\n${content}` : "";
      })
      .filter(Boolean)
      .join("\n\n");
    if (!model || !prompt) {
      bridgeJson(res, 400, { error: { message: "model and messages are required", code: "bridge-bad-request" } });
      return;
    }
    const created = await createCanvasTask({
      logicalModelId: model,
      kind: "text",
      operation: "text",
      prompt,
      options: {},
    } as any);
    const createdId = created?.body?.data?.id ?? created?.body?.id ?? created?.body?.data?.taskId;
    if (created.status >= 400 || !createdId) {
      bridgeJson(res, created.status >= 400 ? created.status : 502, {
        error: { message: created?.body?.message || created?.body?.error?.message || "canvas text task failed", code: "canvas-task-rejected" },
      });
      return;
    }
    const deadline = Date.now() + 120_000;
    let text = "";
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
        text = extractCanvasText(task);
        break;
      }
    }
    if (!text) {
      bridgeJson(res, 504, { error: { message: "canvas text task timed out", code: "canvas-task-timeout" } });
      return;
    }
    if (body?.stream === true) {
      res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" });
      res.write(
        `data: ${JSON.stringify({ id: "chatcmpl-canvas", object: "chat.completion.chunk", created: Math.floor(Date.now() / 1000), model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] })}\n\n`,
      );
      res.write(
        `data: ${JSON.stringify({ id: "chatcmpl-canvas", object: "chat.completion.chunk", created: Math.floor(Date.now() / 1000), model, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\n`,
      );
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }
    bridgeJson(res, 200, {
      id: "chatcmpl-canvas",
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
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
    } catch {}
  }
  return "";
}

export function bridgeServeModels(res) {
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Bridge-Executor": bridgeExecutorOnline() ? "online" : "offline",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(
    JSON.stringify({
      object: "list",
      data: BRIDGE.models.map((model) => ({ id: model.id, object: "model", owned_by: "youth" })),
    }),
  );
}

export function bridgeServeChat(req, res) {
  void readJsonBody(req)
    .then((body) => {
      if (!bridgeExecutorOnline()) {
        // 明确告诉画布「执行者不在」，别让它把这当成模型推理失败。
        bridgeJson(res, 503, {
          error: {
            message:
              "Youth is not currently relaying model calls. Open the Open AI Canvas view in Youth and try again.",
            code: "bridge-executor-offline",
          },
        });
        return;
      }
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (messages.length === 0) {
        bridgeJson(res, 400, { error: { message: "messages is required", code: "bridge-bad-request" } });
        return;
      }
      // 视觉输入没有接口可用：`ctx.ai` 的请求体只接受文本。画布带图过来时直接告知
      // 不支持，不默默截断——截断后模型会以为自己看过了图。
      if (messages.some((message) => Array.isArray(message?.content))) {
        bridgeJson(res, 422, {
          error: {
            message:
              "Image input is not bridged: the host text API accepts text only. Remove the image parts or configure a vision channel inside the canvas.",
            code: "bridge-vision-unsupported",
          },
        });
        return;
      }
      sweepBridgeJobs();
      // idleTimer 是运行期挂上去的看门狗句柄，不在字面量里，所以单独声明形状。
      const job: BridgeJob = {
        id: `job_${crypto.randomUUID()}`,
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
        res,
      };
      job.idleTimer = setTimeout(() => {
        bridgeFinishJob(job, Object.assign(new Error("Bridge job timed out"), { code: "bridge-timeout" }));
      }, BRIDGE_IDLE_MS);
      job.idleTimer.unref?.();
      BRIDGE.jobs.set(job.id, job);
      // 画布那头断开了就丢掉这条任务，不要让插件运行时去跑一个没人听的结果。
      req.on("close", () => {
        if (!job.finished) {
          job.finished = true;
          BRIDGE.jobs.delete(job.id);
          clearTimeout(job.idleTimer);
        }
      });
      bridgeWakeWaiter();
    })
    .catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
}

/** 媒体：宿主不开放密钥级生成接口，只能回一个可读的 501。 */
/**
 * 画布的图片/视频渠道 → 宿主的媒体模型（`ctx.media`）。
 *
 * 这条链路以前是 501：当时没有插件侧的媒体执行器，也没有队列。现在两头都齐了——
 * 画布按 OpenAI 语义 POST 一个生成请求，这里挂起作业等插件真正生成完再回 URL。
 * 失败原样回报（4xx/5xx + code），不要把"没有可用模型"写成成功。
 */
type ParsedMediaRequest =
  | { error: { status: number; message: string; code: string } }
  | {
      kind: "image" | "video";
      prompt: string;
      model: string;
      size?: string;
      aspectRatio?: string;
      resolution?: string;
      seconds?: number;
    };

function parseMediaRequest(body: any, kind: "image" | "video"): ParsedMediaRequest {
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const model = typeof body?.model === "string" ? body.model.trim() : "";
  if (!prompt) return { error: { status: 400, message: "prompt is required", code: "media-prompt-required" } };
  if (!model) {
    return {
      error: {
        status: 400,
        message: "model is required (pick a model the canvas registered from the host)",
        code: "media-model-required",
      },
    };
  }
  if (!bridgeExecutorOnline()) {
    return {
      error: {
        status: 503,
        message: "The Youth plugin runtime is not connected, so no host model can run this. Keep the plugin active and retry.",
        code: "host-executor-offline",
      },
    };
  }
  // 画布/OpenAI 风格的字段名不统一：size/aspect_ratio/aspectRatio 都可能出现。
  const firstString = (...values: unknown[]) =>
    values.find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim();
  const requestSize = firstString(body?.size, body?.aspect_ratio, body?.aspectRatio);
  const requestRatio = firstString(body?.aspect_ratio, body?.aspectRatio, /^\d+:\d+$/.test(requestSize ?? "") ? requestSize : undefined);
  const requestResolution = firstString(body?.resolution, body?.quality, body?.vquality);
  const durationValue = Number(body?.seconds ?? body?.durationSeconds ?? body?.duration ?? body?.video_seconds);
  return {
    kind,
    prompt,
    model,
    ...(requestSize && /^\d+x\d+$/i.test(requestSize) ? { size: requestSize } : {}),
    ...(requestRatio ? { aspectRatio: requestRatio } : {}),
    ...(requestResolution ? { resolution: requestResolution } : {}),
    ...(Number.isFinite(durationValue) && durationValue > 0 ? { seconds: durationValue } : {}),
  };
}

const BRIDGE_VIDEO_TASKS = new Map<
  string,
  { id: string; status: "queued" | "in_progress" | "completed" | "failed"; url?: string; error?: string; createdAt: number; model: string }
>();

function sweepVideoTasks() {
  const now = Date.now();
  for (const [id, task] of BRIDGE_VIDEO_TASKS) {
    if (now - task.createdAt > 30 * 60_000) BRIDGE_VIDEO_TASKS.delete(id);
  }
}

/**
 * POST /bridge/v1/videos —— 画布视频渠道是 newapi 的异步协议：先返回任务 id，再轮询
 * GET /bridge/v1/videos/:id。以前这里只认 /videos/generations，画布直接拿到 404
 * (Unknown bridge route)，表现就是「模型或模型接口不存在」。
 */
export function bridgeServeVideoTaskCreate(req, res) {
  void readJsonBody(req)
    .then((body) => {
      const parsed = parseMediaRequest(body, "video");
      if ("error" in parsed) {
        bridgeJson(res, parsed.error.status, { error: { message: parsed.error.message, code: parsed.error.code } });
        return;
      }
      const id = `video-${crypto.randomUUID()}`;
      sweepVideoTasks();
      BRIDGE_VIDEO_TASKS.set(id, { id, status: "queued", createdAt: Date.now(), model: parsed.model });
      bridgeJson(res, 200, {
        id,
        task_id: id,
        object: "video",
        status: "queued",
        model: parsed.model,
        created_at: Math.floor(Date.now() / 1000),
        created: Math.floor(Date.now() / 1000),
      });
      const { kind, ...input } = parsed;
      void enqueueMediaJob({ kind, ...input })
        .then(({ url }) => {
          const task = BRIDGE_VIDEO_TASKS.get(id);
          if (task) Object.assign(task, { status: "completed", url });
        })
        .catch((error) => {
          const task = BRIDGE_VIDEO_TASKS.get(id);
          if (task) Object.assign(task, { status: "failed", error: error?.message ?? String(error) });
        });
    })
    .catch((error) => bridgeJson(res, 400, { error: { message: error?.message ?? "bad request" } }));
}

export function bridgeServeVideoTaskGet(res, id) {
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
      progress: task.status === "queued" ? 0 : 50,
    });
    return;
  }
  if (task.status === "failed") {
    bridgeJson(res, 200, {
      id: task.id,
      task_id: task.id,
      object: "video",
      status: "failed",
      error: { message: task.error ?? "video generation failed" },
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
    result: { url, video_url: url },
  });
}

export function bridgeServeMedia(req, res, pathname) {
  const kind: "image" | "video" = /\/videos?(\/|$)/.test(pathname) ? "video" : "image";
  void readJsonBody(req)
    .then((body) => {
      const parsed = parseMediaRequest(body, kind);
      if ("error" in parsed) {
        bridgeJson(res, parsed.error.status, { error: { message: parsed.error.message, code: parsed.error.code } });
        return;
      }
      const { kind: requestKind, ...input } = parsed;
      return enqueueMediaJob({ kind: requestKind, ...input })
        .then(({ url }) => {
          bridgeJson(res, 200, { created: Math.floor(Date.now() / 1000), data: [{ url }] });
        })
        .catch((error) => {
          bridgeJson(res, 502, {
            error: { message: error?.message ?? String(error), code: error?.code ?? "host-media-failed" },
          });
        });
    })
    .catch((error) => bridgeJson(res, 400, { error: { message: error?.message ?? "bad request" } }));
}

/** 画布下载生成产物：GET /bridge/media/blob/:id?token=...（免 Cookie，凭桥 token）。 */
export function bridgeServeMediaBlob(res, id) {
  const blob = readMediaBlob(id);
  if (!blob) {
    bridgeJson(res, 404, { error: { message: "Media blob expired or missing", code: "media-blob-missing" } });
    return;
  }
  res.writeHead(200, {
    "Content-Type": blob.mimeType,
    "Content-Length": String(blob.data.length),
    "Cache-Control": "no-store",
  });
  res.end(blob.data);
}

/** 插件执行器取作业（长轮询语义由调用方决定，这里只回一条或 null）。 */
export function bridgeServeMediaJobs(res) {
  const job = takeMediaJob();
  bridgeJson(res, 200, { job });
}

export function bridgeServeMediaResult(req, res, jobId) {
  void readJsonBody(req)
    .then((body) => {
      let url = typeof body?.url === "string" && body.url ? body.url : undefined;
      // blob 优先：执行器回报的 url 是 vetta-media:// 自定义协议，画布 Go 后端下载不了；
      // 必须换成桥的短时 HTTP 地址，否则会出现「作品已生成，但保存未完成：下载结果失败」。
      if (body?.blob && typeof body.blob.data === "string") {
        const blobId = storeMediaBlob(typeof body.blob.mimeType === "string" ? body.blob.mimeType : "application/octet-stream", body.blob.data);
        if (blobId) {
          const host = typeof req.headers?.host === "string" && req.headers.host ? req.headers.host : "127.0.0.1";
          url = `http://${host}/bridge/media/blob/${encodeURIComponent(blobId)}?token=${encodeURIComponent(bridgeToken())}`;
        }
      }
      const ok = completeMediaJob(jobId, {
        ...(url ? { url } : {}),
        ...(typeof body?.error === "string" && body.error ? { error: body.error } : {}),
      });
      bridgeJson(res, ok ? 200 : 404, ok ? { ok: true } : { error: { message: "Unknown job", code: "bridge-job-missing" } });
    })
    .catch((error) => bridgeJson(res, 400, { error: { message: error?.message ?? "bad request" } }));
}

/**
 * 画布侧失败码的统一出口。
 *
 * 画布把「没登录」「后端没起」「参数被拒」放在不同状态码上，插件侧不该靠猜状态码分支，
 * 所以这里压成四个稳定 code：会话失效、连不上、画布拒绝、任务不存在。
 */
export function bridgeCanvasFailure(res, status, body) {
  const canvasMessage =
    (body && (body.msg || body.message || body.error?.message)) || `Canvas returned ${status}`;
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

/**
 * 渠道写入的失败映射。
 *
 * 与任务路径刻意分开：这里的 4xx 意味着「画布拒了这条渠道或这个模型」，而
 * `bridgeCanvasFailure` 会把任何 4xx 压成 `canvas-task-rejected`——那会把用户引到
 * 「参数不被支持」的错误方向去查。写入失败就说写入失败，并把画布原话带回去。
 */
export function bridgeAdminFailure(res, status, body) {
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
    error: { message: String(canvasMessage || `Canvas returned ${status}`), code },
  });
}

/** 2xx 原样给回，其余走渠道写入的失败映射。 */
function bridgeWriteResult(res, result) {
  if (result.status >= 200 && result.status < 300) {
    bridgeJson(res, result.status, result.body);
    return;
  }
  bridgeAdminFailure(res, result.status, result.body);
}

const CANVAS_KINDS: CanvasModelKind[] = ["text", "image", "video", "audio"];

/**
 * `POST /bridge/canvas/tasks` 的入参校验；语义判定（能力/参数是否支持）留给画布。
 *
 * 用可选字段而不是 `ok` 判别式：server 的 tsconfig 是 `strict: false`，没有
 * strictNullChecks 时布尔字面量判别式不参与收窄，`if (!checked.ok)` 拿不到 `message`。
 */
function readCanvasTaskRequest(body: any): { request?: any; message?: string } {
  const logicalModelId = typeof body?.logicalModelId === "string" ? body.logicalModelId.trim() : "";
  const kind = typeof body?.kind === "string" ? body.kind.trim().toLowerCase() : "";
  const operation = typeof body?.operation === "string" ? body.operation.trim() : "";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (!logicalModelId) return { message: "logicalModelId is required" };
  if (!prompt) return { message: "prompt is required" };
  if (!CANVAS_KINDS.includes(kind as CanvasModelKind)) return { message: `Unsupported kind ${kind}` };
  if (!operation) return { message: "operation is required" };
  const options = body?.options && typeof body.options === "object" && !Array.isArray(body.options) ? body.options : {};
  const projectId = typeof body?.projectId === "string" ? body.projectId.trim() : "";
  return {
    request: { logicalModelId, kind: kind as CanvasModelKind, operation, prompt, options, ...(projectId ? { projectId } : {}) },
  };
}

/** 桥的全部分流。返回 true 表示这个请求已经处理完。 */
export function serveBridge(req, res, pathname, pinOrigin) {
  if (!pathname.startsWith("/bridge/")) return false;

  // 模型清单是唯一允许匿名读的：画布加载渠道时会先探测，而探测失败会被显示成
  // 「渠道不可用」，比把这个端点锁起来更难排查。它只含模型 id，不含密钥。
  if (req.method === "GET" && pathname === "/bridge/v1/models") {
    bridgeServeModels(res);
    return true;
  }

  // 画布 Go 后端下载生成产物：没有 Cookie，也不带 Authorization，凭 URL 里的短时 bridge token 取件。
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

  // 画布文本模型 → 宿主（OpenAI 兼容形状）。宿主通过 ctx.models 注册的 Provider 指向这里，
  // 插件把请求落到画布已有的 text 任务上并等待结果；密钥只在本机回环的 bridge token。
  if (req.method === "GET" && pathname === "/bridge/canvas/v1/models") {
    void readCanvasCatalog().then((result) => {
      if (result.status !== 200) {
        bridgeJson(res, 502, { error: { message: "canvas unreachable", code: "canvas-unreachable" } });
        return;
      }
      const data = (result.body?.models ?? [])
        .filter((model: any) => model.kind === "text" && model.available !== false)
        .map((model: any) => ({ id: model.id, object: "model", owned_by: "canvas" }));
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

  // --- 以下给插件运行时用 ---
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
    void readJsonBody(req)
      .then((body) => {
        if (action === "chunk") {
          if (typeof body.delta === "string" && body.delta.length > 0) bridgeWriteChunk(job, body.delta);
        } else {
          const error = body.error ? Object.assign(new Error(body.error), { code: "bridge-executor-error" }) : null;
          bridgeFinishJob(job, error);
        }
        bridgeJson(res, 200, { ok: true });
      })
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message } }));
    return true;
  }

  if (req.method === "POST" && pathname === "/bridge/models") {
    void readJsonBody(req)
      .then((body) => {
        const models = Array.isArray(body.models) ? body.models : [];
        BRIDGE.models = models.filter((model) => model && typeof model.id === "string");
        BRIDGE.modelsAt = Date.now();
        // 执行者能上报模型就说明桥已经接通；首屏不必等第一次 /bridge/jobs 长轮询到达才显示在线。
        BRIDGE.lastPollAt = Date.now();
        bridgeJson(res, 200, { ok: true, count: BRIDGE.models.length });
      })
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message } }));
    return true;
  }

  // 宿主媒体作业：插件执行器在这里取活、回报结果。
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
      tokenConfigured: Boolean(loadBridgeState().token),
    });
    return true;
  }

  // --- 以下给插件运行时管理画布渠道用---
  if (req.method === "GET" && pathname === "/bridge/admin/channels") {
    void bridgeAdminChannels("GET", null, null).then((result) => bridgeWriteResult(res, result));
    return true;
  }
  if (req.method === "POST" && pathname === "/bridge/admin/channels") {
    void readJsonBody(req)
      .then((body) => bridgeAdminChannels("POST", null, pinChannelOrigin(body, pinOrigin)))
      .then((result) => bridgeWriteResult(res, result))
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  const adminChannelMatch = pathname.match(/^\/bridge\/admin\/channels\/([^/]+)$/);
  if (req.method === "PATCH" && adminChannelMatch) {
    void readJsonBody(req)
      .then((body) => bridgeAdminChannels("PATCH", adminChannelMatch[1], pinChannelOrigin(body, pinOrigin)))
      .then((result) => bridgeWriteResult(res, result))
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }

  // 渠道模型与目录读回：模型的启用位、能力配置与价格档只能逐条写。
  const adminChannelModelsMatch = pathname.match(/^\/bridge\/admin\/channels\/([^/]+)\/models$/);
  if (adminChannelModelsMatch && (req.method === "GET" || req.method === "POST")) {
    const method = req.method;
    const channelId = adminChannelModelsMatch[1];
    if (method === "GET") {
      void bridgeAdminChannelModels("GET", channelId).then((result) => bridgeWriteResult(res, result));
      return true;
    }
    void readJsonBody(req)
      .then((body) => bridgeAdminChannelModels("POST", channelId, null, body))
      .then((result) => bridgeWriteResult(res, result))
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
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
    void readJsonBody(req)
      .then((body) => bridgeAdminChannelModels("PATCH", channelId, modelId, body))
      .then((result) => bridgeWriteResult(res, result))
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  // 前台模型（逻辑模型）：画布前台只列 /api/admin/logical-models 里登记的模型，
  // 后台渠道模型即便可用、创作目录里有，也不会出现在前台模型列表里。所以同步渠道后
  // 还要为可用渠道模型补一条前台模型（route 指回该 channelModelId）。
  if (req.method === "GET" && pathname === "/bridge/admin/logical-models") {
    void rawCanvasApi("GET", "/api/admin/logical-models").then((result) => bridgeWriteResult(res, result));
    return true;
  }
  if (req.method === "POST" && pathname === "/bridge/admin/logical-models") {
    void readJsonBody(req)
      .then((body) => rawCanvasApi("POST", "/api/admin/logical-models", body))
      .then((result) => bridgeWriteResult(res, result))
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
    return true;
  }
  const logicalModelMatch = pathname.match(/^\/bridge\/admin\/logical-models\/([^/]+)$/);
  if (logicalModelMatch && req.method === "PATCH") {
    void readJsonBody(req)
      .then((body) => rawCanvasApi("PATCH", `/api/admin/logical-models/${logicalModelMatch[1]}`, body))
      .then((result) => bridgeWriteResult(res, result))
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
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

  // --- 以下给画布模型目录与媒体任务用---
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
    void readJsonBody(req)
      .then((body) => {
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
      })
      .catch((err) => bridgeJson(res, 400, { error: { message: err.message, code: "bridge-bad-request" } }));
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

  // 画布资源取件：宿主主进程没有画布会话 Cookie，所以由 shim 带着会话转发。
  const mediaMatch = pathname.match(/^\/bridge\/media\/([^/]+)$/);
  if (req.method === "GET" && mediaMatch) {
    streamCanvasResource(decodeURIComponent(mediaMatch[1]), res);
    return true;
  }

  bridgeJson(res, 404, { error: { message: `Unknown bridge route ${pathname}`, code: "bridge-not-found" } });
  return true;
}

// --- 前端产物承载---
// 为什么静态文件由 shim 发，而不是交给后端：构建农场钉的是画布发布 tag，而那些 tag 的
// NoRoute 只有 SystemProxyNoRouteHandler——任何非 /api 路径都回 404「请求不存在」
// （backend/internal/handler/auth.go 的 fail 信封）。载荷里的 web-dist 于是没人服务，
// 宿主的健康门照样通过，用户点开画布只看见一段 404 JSON。
//
// 在 shim 里补这一层是成本最低的正确位置：它本来就把载荷解到本地、本来就站在对外端口上、
// 且与平台无关。换成让后端支持 CANVAS_STATIC_DIR，就得把载荷重新钉到一个 fork 分支并重发
// 五个平台各约 200 MB，还丢掉「跟随画布 tag」这条自动化。
