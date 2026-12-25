/**
 * 画布节点契约：内置节点类型、已知 metadata 字段、自动布局步长。
 *
 * 这些是**声明式编排**的输入侧常量，不含任何运行状态，所以单独成文件：
 * 工具表、编排编译、路由三处都要读它，放在启动流程里会让依赖方向倒过来。
 *
 * 注意 `NODE_SCHEMAS` 只用于在提交前拦住「类型不存在」这类一眼能看出的错误，
 * 不做严格校验：插件节点与画布新增字段都在这里之外，后端才是权威。
 */

/** 画布内置的节点类型。画布新增类型时这里会滞后，但只影响提前校验，不影响调用。 */
/**
 * 把 agent 自然写出的 `content` 落到该类型真正读取的字段上。
 *
 * 三种节点读的位置各不相同（实测 1.9.0）：
 *   text   → metadata.content（prompt 同文，作为生成提示）
 *   script → metadata.composerContent（storyboard 另给）
 *   image/video/audio → metadata.prompt（content 只是产物地址）
 * 不统一的话，节点会建出来但正文是空的——用户看到的就是"分镜脚本没写进去"。
 */
export function normalizeNodeMetadata(type: string, metadata: any) {
  const md = { ...(metadata ?? {}) };
  const text =
    typeof md.content === "string" && md.content.length > 0
      ? md.content
      : typeof md.text === "string" && md.text.length > 0
        ? md.text
        : undefined;

  if (type === "script") {
    if (text !== undefined && !md.composerContent) md.composerContent = text;
  } else if (type === "text" || type === "markdown" || type === "html" || type === "svg") {
    if (text !== undefined && !md.content) md.content = text;
    if (text !== undefined && !md.prompt) md.prompt = text;
  } else if (text !== undefined && !md.prompt) {
    md.prompt = text;
  }
  return md;
}

export const BUILTIN_NODE_TYPES: string[] = [
  "image", "text", "drawing", "script", "skill", "config",
  "video", "audio", "frame", "markdown", "svg", "html",
  "panorama", "compare", "chart", "colorgrade", "media-conversion", "batch-table",
];

export interface NodeSchema {
  fields: string[];
  description: string;
}

export const NODE_SCHEMAS: Record<string, NodeSchema> = {
  image: { fields: ["content", "storageKey", "prompt", "model", "parameters", "generationTaskId"], description: "Image generation node." },
  text: { fields: ["content", "prompt", "model"], description: "Text generation node." },
  config: { fields: ["model", "parameters", "provider"], description: "Generation configuration node. Connect to image/text/video nodes to set their model." },
  video: { fields: ["content", "storageKey", "prompt", "model", "referenceImages"], description: "Video generation node." },
  audio: { fields: ["content", "storageKey", "prompt", "model"], description: "Audio generation node." },
  // 实测（1.9.0 真实画布）：正文在 composerContent，分镜表在 storyboard，没有 content 字段。
  // 早先写成 shots/title，agent 照着写 content，节点建出来是空的。
  script: {
    fields: ["composerContent", "storyboard", "title", "status"],
    description: "Storyboard script node. Body text goes in metadata.composerContent; the shot table in metadata.storyboard.",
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
  "batch-table": { fields: ["rows", "columns"], description: "Batch processing table node." },
};

/** ：自动布局的网格尺寸。改这里只影响没给 position 的节点。 */
export const LAYOUT_STEP_X = 520;
export const LAYOUT_STEP_Y = 360;

/**
 * 画布节点的默认宽高。
 *
 * 前端「自动整理节点」/对齐/分布等按钮直接使用 node.width/node.height 计算坐标；
 * 如果节点没有有限宽高，布局结果会变成 NaN，整张图看起来消失。所以插件创建节点时
 * 必须写入合法尺寸，历史缺失节点也由布局守卫补齐。
 */
export function defaultNodeSize(type: string, metadata: any) {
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
