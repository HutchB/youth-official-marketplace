/**
 * apply_workflow 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, errorResult, fetchCanvasDocument, jsonResult, withCanvasUrl, canvasGraphOf, compileWorkflow, setLastWorkflow, publishCanvasCommand } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";
import { attachLogicalModel, resolveNodeModel } from "../shared/canvas-model-selection.ts";

export async function handle(_name: string, args: any, deps: ToolDeps): Promise<ToolResult> {
  // 先读当前图：幂等（按 __key）与连线去重都依赖它。读不到就直报错——
  // 在不知道现有节点的情况下提交 create_node 会把节点再造一份。
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const existing = { nodes: payload.nodes || [], connections: payload.connections || [] };

  // 媒体节点（image/video/audio）在落地前自动带上模型选择：画布只在节点 metadata 有
  // channelId/channelModelKey（或 logicalModelId）时才认这个节点的模型；不带的话节点
  // 看似建好了，生成时必然报"缺少模型选择"。优先用节点自带的，否则按能力挑一个可用模型。
  const workflowNodes = Array.isArray(args.workflow?.nodes) ? args.workflow.nodes : [];
  const autoSelected = [];
  for (const node of workflowNodes) {
    const kind = node?.type === "image" ? "image" : node?.type === "video" ? "video" : node?.type === "audio" ? "audio" : "";
    if (!kind) continue;
    const md = node.metadata && typeof node.metadata === "object" ? node.metadata : {};
    if ((md.channelId && md.channelModelKey) || md.logicalModelId) continue;
    const preferred = typeof md.model === "string" ? md.model : undefined;
    const resolved = await resolveNodeModel(kind, preferred);
    if (!resolved.model) continue;
    const attached = await attachLogicalModel(kind, {
      channelId: resolved.model.channelId,
      channelModelKey: resolved.model.channelModelKey,
    }).catch(() => ({}) as { logicalModelId?: string });
    node.metadata = {
      ...md,
      channelId: resolved.model.channelId,
      channelModelKey: resolved.model.channelModelKey,
      ...(attached.logicalModelId ? { logicalModelId: attached.logicalModelId } : {}),
    };
    autoSelected.push({
      key: node.key,
      channelId: resolved.model.channelId,
      modelKey: resolved.model.channelModelKey,
      ...(attached.logicalModelId ? { logicalModelId: attached.logicalModelId } : {}),
    });
  }

  let compiled;
  try {
    compiled = compileWorkflow(args.workflow, existing);
  } catch (err) {
    return errorResult(`${err.code || "workflow-invalid"}: ${err.message}`);
  }

  // 修复历史上写坏的节点坐标（position 为 {} / 非数值）：它们在节点列表里存在，
  // 但画布视口里看不见。只补缺失/非法坐标，不改已有合法位置。
  const existingNodes = Array.isArray((existing as any).nodes) ? (existing as any).nodes : [];
  let healed = 0;
  const patchedIds = new Set(
    compiled.operations.filter((op: any) => op?.type === "patch_node").map((op: any) => op.id),
  );
  existingNodes.forEach((node: any, index: number) => {
    const pos = node?.position;
    const valid = pos && typeof pos === "object" && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y));
    if (valid || patchedIds.has(node?.id)) return;
    const column = index % 4;
    const row = Math.floor(index / 4);
    compiled.operations.push({
      type: "patch_node",
      id: node.id,
      patch: { position: { x: column * 520, y: row * 360 } },
    });
    healed += 1;
  });

  if (compiled.operations.length === 0) {
    return jsonResult({ applied: false, reason: "nothing-to-do", mapping: compiled.mapping, depth: compiled.depth });
  }

  const baseRevision = args.base_revision ?? payload.revision;
  const applied = await applyCanvasOperations(args.canvas_id, compiled.operations, baseRevision);
  if (applied.isError) {
    // 409 是 revision 冲突：把当前 revision 一起告诉调用方，方便它读完重试。
    const text = applied.content?.[0]?.text ?? "";
    if (/\b409\b|revision/i.test(text)) {
      return errorResult(`revision_conflict: ${text}（当前 revision ${payload.revision}，请重新读取后再提交）`);
    }
    return applied;
  }

  // 一次落地了多列节点：让画布页面自动适应内容（快捷键 Ctrl/Cmd+2），
  // 否则新节点可能落在视口外，用户看到的是一张“打不开/看不清”的画布。
  publishCanvasCommand({ type: "fit", canvasId: args.canvas_id });

  // 生成需要显式开启：一句「搭 20 镜分镜」不该把 20 次付费生成打出去。
  const mediaKindOf = (node: any) =>
    ["image", "video", "audio"].includes(node?.type) ? node.type : undefined;
  const runTargets = args.run
    ? (args.workflow.nodes ?? []).filter((node) => node?.run === true || (mediaKindOf(node) && node?.run !== false))
    : [];
  const results = [];
  for (const node of runTargets) {
    const nodeId = compiled.mapping[node.key];
    if (!nodeId) continue;
    const result = await deps.dispatch("run_generation", {
      canvas_id: args.canvas_id,
      node_id: nodeId,
      prompt: node.metadata?.prompt || node.metadata?.content || node.title || "",
    });
    results.push({ key: node.key, node_id: nodeId, ...(result.isError ? { error: result.content[0].text } : {}) });
  }

  // 记一笔最近一次应用，供插件视图显示：用户点不点、agent 做了什么，
  // 应当在界面里能看到，而不是只能靠读会话记录。
  setLastWorkflow({
    at: Date.now(),
    canvasId: args.canvas_id,
    revision: baseRevision + 1,
    nodes: (args.workflow.nodes ?? []).length,
    edges: (args.workflow.edges ?? []).length,
    operations: compiled.operations.length,
    generationCount: results.length,
    idempotent: compiled.operations.every((operation) => operation.type !== "create_node"),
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
      ...(healed > 0 ? { healed_positions: healed } : {}),
      ...(autoSelected.length > 0 && { auto_model_selection: autoSelected }),
      ...(results.length > 0 && { generations: results }),
    }),
    args.canvas_id,
  );
}
