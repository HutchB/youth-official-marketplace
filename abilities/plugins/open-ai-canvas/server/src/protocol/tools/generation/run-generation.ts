/**
 * run_generation 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, callCanvasApi, errorResult, fetchCanvasDocument, inferGenerationMode, jsonResult, canvasGraphOf, normalizeNodeMetadata } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";
import { attachLogicalModel, resolveNodeModel } from "../shared/canvas-model-selection.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  // 1. 读取节点 config
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: runGraph } = canvasGraphOf(doc);
  const nodes = runGraph.nodes || [];
  const node = nodes.find((n) => n.id === args.node_id);
  if (!node) return errorResult(`Node ${args.node_id} not found in canvas.`);

  const metadata = node.metadata || {};
  const config = metadata.config && typeof metadata.config === "object" ? metadata.config : {};
  const model = config.model || metadata.model || "";
  const prompt =
    args.prompt ||
    (typeof metadata.prompt === "string" && metadata.prompt) ||
    (typeof metadata.content === "string" && metadata.content) ||
    (typeof metadata.composerContent === "string" && metadata.composerContent) ||
    "";

  // 文本类节点不花额度：正文直接落盘，generate 在这里没有意义。
  // script 的正文在 composerContent（实测），写成 content 的话节点看起来还是空的。
  if (["text", "markdown", "script"].includes(node.type)) {
    if (!prompt) {
      return jsonResult({ node_id: node.id, status: "skipped", reason: "no-content", note: "Nothing to write: give prompt/content." });
    }
    const patch = normalizeNodeMetadata(node.type, { content: prompt });
    if (node.type === "script" && prompt && !patch.composerContent) patch.composerContent = prompt;
    const written = await applyCanvasOperations(args.canvas_id, [
      { type: "patch_node", id: node.id, patch: { metadata: { ...metadata, ...patch } } },
    ]);
    if (written.isError) return written;
    return jsonResult({
      node_id: node.id,
      status: "written",
      field: node.type === "script" ? "metadata.composerContent" : "metadata.content",
      chars: prompt.length,
      note: "Text nodes are written, not generated — no quota spent.",
    });
  }

  if (!prompt) {
    return jsonResult({ node_id: node.id, status: "skipped", reason: "no-prompt", note: "Give a prompt or set metadata.prompt." });
  }

  // 2. 模型：画布任务要求显式给出 modelSelection（logicalModelId 或 channelId+channelModelKey），
  //    只给一个 model 字符串会被拒（"媒体生成必须显式指定模型"）。节点 metadata 里通常没有
  //    模型——所以这里读一次画布模型目录，优先用节点自己带的，否则自动挑一个可用的
  //    （优先 youth 桥渠道，也就是宿主同步过去的图片/视频模型）。
  const mode = inferGenerationMode(node.type);
  const nodeChannelId = typeof metadata.channelId === "string" ? metadata.channelId : "";
  const nodeChannelKey = typeof metadata.channelModelKey === "string" ? metadata.channelModelKey : "";
  const nodeLogicalId = typeof metadata.logicalModelId === "string" ? metadata.logicalModelId : "";
  const preferred = nodeChannelKey || model || undefined;

  // 任务体顶层的模型字段：画布 1.9.0 只认两种，且互斥——
  //   logicalModelId                    （前台模型模式，优先）
  //   channelId + channelModelKey       （渠道模式）
  // 之前的 `modelSelection` 顶层对象 1.9.0 的后端任务接口不认（报「必须指定 logicalModelId」）。
  let chosen: { channelId: string; channelModelKey: string; displayName?: string } | null = null;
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
        note:
          "No available " + mode + " model in the canvas catalog. Configure an image/video service in the host settings (it syncs to the canvas channel), then retry — do NOT fabricate placeholder media.",
      });
    }
    chosen = resolved.model;
  }

  // 有前台模型指向这条渠道时优先用它：画布运行在「前台模型模式」下只认 logicalModelId。
  let logicalOptions: Record<string, unknown> = {};
  if (!logicalModelId && chosen) {
    const attached = await attachLogicalModel(mode, {
      channelId: chosen.channelId,
      channelModelKey: chosen.channelModelKey,
    }).catch(() => ({}) as { logicalModelId?: string; defaultOptions?: Record<string, unknown> });
    if (attached.logicalModelId) logicalModelId = attached.logicalModelId;
    if (attached.defaultOptions) logicalOptions = attached.defaultOptions;
  }

  // 把节点 config 的几种写法归一成画布视频任务认的参数名（size / videoSeconds / vquality）。
  const normalizedConfig: Record<string, unknown> = {
    ...logicalOptions,
    ...config,
    ...(config.aspectRatio !== undefined && config.size === undefined ? { size: config.aspectRatio } : {}),
    ...(config.durationSeconds !== undefined && config.videoSeconds === undefined
      ? { videoSeconds: String(config.durationSeconds) }
      : {}),
    ...(config.resolution !== undefined && config.vquality === undefined ? { vquality: config.resolution } : {}),
  };
  // 画布 Go 结构体 videoSeconds 是 string（实测报错：cannot unmarshal number into ... string）。
  if (typeof normalizedConfig.videoSeconds === "number") {
    normalizedConfig.videoSeconds = String(normalizedConfig.videoSeconds);
  }

  const taskBody = {
    type: `canvas_${mode}`,
    operation: mode,
    prompt,
    ...(logicalModelId
      ? { logicalModelId }
      : chosen
        ? { channelId: chosen.channelId, channelModelKey: chosen.channelModelKey }
        : {}),
    ...(chosen && !logicalModelId ? { model: chosen.channelModelKey } : {}),
    input: { mode, prompt, config: normalizedConfig },
  };
  const taskResult = await callCanvasApi("POST", "/api/tasks", taskBody);

  // 自动挑的模型写回节点 metadata：画布节点卡片上会显示选中的模型，下次直接复用。
  const needsMetaPatch = (chosen && !nodeChannelId) || (logicalModelId && !nodeLogicalId);
  if (needsMetaPatch) {
    void applyCanvasOperations(args.canvas_id, [
      {
        type: "patch_node",
        id: node.id,
        patch: {
          metadata: {
            ...metadata,
            ...(chosen ? { channelId: chosen.channelId, channelModelKey: chosen.channelModelKey } : {}),
            ...(logicalModelId ? { logicalModelId } : {}),
          },
        },
      },
    ]).catch(() => undefined);
  }
  // 失败不抛：批量里一个节点没模型/超时不代表整轮作废，调用方要能继续。
  if (taskResult.isError) {
    return jsonResult({
      node_id: node.id,
      status: "failed",
      ok: false,
      error: String(taskResult.content?.[0]?.text ?? "").slice(0, 300),
      note: "This node failed to start; other nodes can still run. Do NOT fabricate images/videos with code, SVG or placeholder art — report the missing model or error to the user.",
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

  // 3. 轮询任务状态
  const timeoutMs = (args.timeout_seconds || 120) * 1000;
  const deadline = Date.now() + timeoutMs;
  const pollIntervalMs = 2000;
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

  // 4. 提取结果 URL 和 resource_id
  const resultUrl = finalResult.outputUrl || finalResult.resultUrl || finalResult.url || finalResult.output?.url || null;
  const resourceId = finalResult.resourceId || finalResult.outputResourceId || finalResult.output?.resourceId || null;

  return jsonResult({
    task_id: taskId,
    status: finalResult.status,
    result_url: resultUrl,
    resource_id: resourceId,
    ...(finalResult.error ? { error: String(finalResult.error).slice(0, 200) } : {}),
  });
}
