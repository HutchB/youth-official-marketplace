/**
 * build_drama_workflow：把一份短剧镜头表一次落成「文本 + 角色/场景图 + 每镜首帧图 + 每镜视频」工作流。
 *
 * 为什么需要它：只靠 apply_workflow，模型很容易把短剧写成纯文本/脚本节点——没有 image/video
 * 节点，用户得到的就是一页「普通文本界面」。这个工具把短剧的最小可生产结构固化成确定性的图：
 * 角色/场景资产图 → 每镜首帧 image → 每镜视频 video，全部一次 apply_workflow 落地并自动选模型。
 */
import { errorResult, jsonResult } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

interface DramaShot {
  id?: string;
  title?: string;
  prompt?: string;
  imagePrompt?: string;
  videoPrompt?: string;
  durationSeconds?: number;
  aspectRatio?: string;
}

export async function handle(_name: string, args: any, deps: ToolDeps): Promise<ToolResult> {
  if (typeof args.canvas_id !== "string" || !args.canvas_id) {
    return errorResult("canvas_id is required.");
  }
  const shots: DramaShot[] = Array.isArray(args.shots) ? args.shots.filter((item) => item && typeof item === "object") : [];
  if (shots.length === 0) return errorResult("shots must be a non-empty array (each with id/title/prompt).");

  const style = typeof args.style === "string" && args.style.trim() ? args.style.trim() : "";
  const characters: Array<{ name?: string; description?: string; prompt?: string }> = Array.isArray(args.characters)
    ? args.characters.filter((item) => item && typeof item === "object")
    : [];
  const scenes: Array<{ name?: string; description?: string; prompt?: string }> = Array.isArray(args.scenes)
    ? args.scenes.filter((item) => item && typeof item === "object")
    : [];
  const aspectRatio = typeof args.aspect_ratio === "string" ? args.aspect_ratio : "9:16";
  const durationSeconds = Number.isFinite(args.duration_seconds) ? Number(args.duration_seconds) : 5;

  const nodes: any[] = [];
  const edges: Array<{ from: string; to: string }> = [];
  if (style) {
    nodes.push({
      key: "style",
      type: "text",
      title: "画风与统一设定",
      metadata: { content: style },
    });
  }
  const characterKeys: string[] = [];
  characters.forEach((character, index) => {
    const name = String(character.name || `角色${index + 1}`).trim();
    const key = `char-${index + 1}`;
    characterKeys.push(key);
    nodes.push({
      key,
      type: "image",
      title: `角色定妆 · ${name}`,
      ...(style ? { depends_on: ["style"] } : {}),
      metadata: {
        prompt: String(character.prompt || character.description || `角色设定图：${name}`),
        aspectRatio: "1:1",
      },
    });
  });

  const sceneKeys: string[] = [];
  scenes.forEach((scene, index) => {
    const name = String(scene.name || `场景${index + 1}`).trim();
    const key = `scene-${index + 1}`;
    sceneKeys.push(key);
    nodes.push({
      key,
      type: "image",
      title: `场景概念 · ${name}`,
      ...(style ? { depends_on: ["style"] } : {}),
      metadata: {
        prompt: String(scene.prompt || scene.description || `场景设定图：${name}`),
        aspectRatio,
      },
    });
  });

  const assetDeps = [...characterKeys.slice(0, 2), ...sceneKeys.slice(0, 1)];
  const shotIds: string[] = [];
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
      ...(assetDeps.length > 0 ? { depends_on: [...assetDeps] } : {}),
      metadata: {
        prompt: String(shot.imagePrompt || prompt),
        aspectRatio,
      },
    });
    nodes.push({
      key: videoKey,
      type: "video",
      title: `镜头 ${id} 视频 · ${title}`,
      depends_on: [imageKey],
      metadata: {
        prompt: String(shot.videoPrompt || prompt),
        aspectRatio,
        durationSeconds: Number.isFinite(shot.durationSeconds) ? Number(shot.durationSeconds) : durationSeconds,
      },
    });
    edges.push({ from: imageKey, to: videoKey });
  });

  const applied = await deps.dispatch("apply_workflow", {
    canvas_id: args.canvas_id,
    workflow: {
      nodes,
      edges,
    },
    ...(args.run === true ? { run: true } : {}),
  });
  if (applied.isError) return applied;

  let payload: any = null;
  try {
    payload = JSON.parse(applied.content?.[0]?.text ?? "");
  } catch {
    payload = null;
  }
  const byType = { image: 0, video: 0, text: 0 } as Record<string, number>;
  for (const node of nodes) byType[node.type] = (byType[node.type] ?? 0) + 1;

  return jsonResult({
    canvas_id: args.canvas_id,
    shots: shotIds.length,
    nodes_created: nodes.length,
    by_type: byType,
    image_nodes: shotIds.length + characters.length + scenes.length,
    video_nodes: shotIds.length,
    ...(payload?.mapping ? { mapping: payload.mapping } : {}),
    ...(payload?.auto_model_selection ? { auto_model_selection: payload.auto_model_selection } : {}),
    ...(payload?.generations ? { generations: payload.generations } : {}),
    ...(payload?.revision ? { revision: payload.revision } : {}),
    note:
      args.run === true
        ? "Workflow written and media nodes submitted for generation."
        : "Workflow written with image + video nodes. Call run_nodes on the video nodes (or apply_workflow with run=true) to generate.",
  });
}
