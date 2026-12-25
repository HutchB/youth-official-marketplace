import type { CollectInput, RunData, TemplateEntry, Topic } from "./types";
import { fmt, median } from "./format";

export const PLATFORM_META: Record<string, { label: string; metric: string; color: string }> = {
  yt: { label: "YouTube", metric: "播放", color: "#ff0033" },
  tt: { label: "TikTok", metric: "播放", color: "#00c2c7" },
  ch: { label: "对标频道", metric: "播放", color: "var(--primary)" },
  cm: { label: "热评", metric: "赞", color: "#7c3aed" },
  rd: { label: "Reddit", metric: "赞", color: "#ff4500" },
  x: { label: "X", metric: "浏览", color: "#667085" },
  xhs: { label: "小红书", metric: "赞", color: "#ff2442" },
  dy: { label: "抖音", metric: "赞", color: "#e5197e" },
  bili: { label: "B 站", metric: "播放", color: "#00a1d6" },
  wx: { label: "视频号", metric: "赞", color: "#fa8c16" },
};

export function metricOf(source: string, item: Record<string, unknown>): number {
  if (source === "rd" || source === "xhs" || source === "dy" || source === "wx" || source === "cm") return Number(item.likes ?? 0);
  return Number(item.views ?? 0);
}

export function digest(run: RunData, input: CollectInput): string {
  const lines: string[] = [];
  const cut = (value: unknown, n: number) => String(value ?? "").replace(/\s+/g, " ").slice(0, n);
  const section = <T,>(name: string, items: readonly T[], format: (item: T) => string, n: number) => {
    if (!items.length) return;
    lines.push(`【${name}】`);
    items.slice(0, n).forEach((item) => lines.push(`- ${format(item)}`));
  };
  section("YouTube 搜索 播放最高", run.yt, (x) => `${cut(x.title, 70)}｜${fmt(x.views)}播放`, 8);
  section(
    "TikTok 搜索 播放最高",
    run.tt,
    (x) => `${cut(x.title, 60)}｜${fmt(x.views)}播放${x.open ? "｜开头：" + cut(x.open, 60) : ""}`,
    8,
  );
  if (run.ch.length) {
    const short = run.ch.filter((v) => (v.dur ?? 0) < 400);
    const long = run.ch.filter((v) => (v.dur ?? 0) >= 400);
    const meta = `短视频 ${short.length} 条中位数 ${fmt(median(short.map((v) => v.views ?? 0)))}，长视频 ${long.length} 条中位数 ${fmt(median(long.map((v) => v.views ?? 0)))}`;
    section(
      `对标频道 ${input.channel.trim()}（${meta}）`,
      run.ch,
      (x) => `${cut(x.title, 70)}｜${fmt(x.views)}播放｜${Math.round((x.dur ?? 0) / 60)}分钟`,
      8,
    );
  }
  section("YouTube 热评", run.cm, (x) => `${cut(x.title, 80)}｜${x.likes}赞`, 6);
  section("Reddit 热帖", run.rd, (x) => `r/${x.sub}：${cut(x.title, 70)}｜${x.likes}赞`, 6);
  section("X 推文 浏览最高", run.x, (x) => `@${x.ch ?? ""}：${cut(x.title, 70)}｜${fmt(x.views)}浏览`, 6);
  section("小红书笔记 点赞最高", run.xhs, (x) => `${cut(x.title, 40)}｜${x.likes ?? 0}赞 ${x.collects ?? 0}收藏 ${x.comments ?? 0}评论`, 6);
  section("抖音视频 点赞最高（无播放量）", run.dy, (x) => `${cut(x.title, 40)}｜${x.likes ?? 0}赞 ${x.collects ?? 0}收藏 ${x.comments ?? 0}评论`, 6);
  section("B 站搜索 播放最高", run.bili ?? [], (x) => `${cut(x.title, 50)}｜${fmt(x.views)}播放｜${x.ch ?? ""}`, 6);
  section("微信视频号 公开索引结果", run.wx ?? [], (x) => `${cut(x.title, 50)}｜${x.ch ?? "视频号"}${x.url ? `｜${cut(x.url, 80)}` : ""}`, 6);
  return lines.join("\n").slice(0, 6000);
}

export function topicPrompt(digestText: string, me: string, count = 10): string {
  return `你是自媒体选题策划。我是：${me || "一个做 AI 相关内容的自媒体博主"}。
下面是刚从各平台抓到的真实数据。请给我 ${count} 个能直接做的选题。
要求：每个选题都要能在数据里找到依据，依据写出平台和具体数字，不许编数据；标题用中文，具体、口语化；形式从「短视频 / 图文 / 长文 / 串帖」里选。
只输出 JSON 数组，不要其他文字：[{"t":"选题标题","why":"依据，30字以内","fmt":"形式"}]

${digestText}`;
}

export function parseTopics(raw: string): Topic[] {
  const text = String(raw ?? "");
  const clean = (arr: unknown): Topic[] =>
    Array.isArray(arr)
      ? arr
          .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
          .map((x) => ({ t: String(x.t ?? x.title ?? ""), why: String(x.why ?? x.reason ?? ""), fmt: String(x.fmt ?? x.format ?? "") }))
          .filter((x) => x.t)
      : [];
  try {
    const json = text.slice(text.indexOf("["), text.lastIndexOf("]") + 1);
    const parsed = clean(JSON.parse(json));
    if (parsed.length) return parsed;
  } catch {
    /* fall through */
  }
  const out: Topic[] = [];
  const re = /["']t["']\s*:\s*(["'])(.*?)\1\s*,\s*["']why["']\s*:\s*(["'])(.*?)\3(?:\s*,\s*["']fmt["']\s*:\s*(["'])(.*?)\5)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ t: m[2] ?? "", why: m[4] ?? "", fmt: m[6] ?? "" });
  return out;
}

export function answerOf(output: unknown): string {
  if (!output) return "";
  if (typeof output === "string") return output;
  if (typeof output === "object") {
    const o = output as Record<string, unknown>;
    for (const key of ["text", "answer", "markdown", "content"]) if (typeof o[key] === "string") return o[key] as string;
    const result = o.result as Record<string, unknown> | undefined;
    if (result) return answerOf(result);
    return JSON.stringify(output);
  }
  return String(output);
}

// ---------- 封面 ----------
export const COVER_RATIOS: Record<string, { size: string; label: string; dims: { width: number; height: number } }> = {
  "16:9": { size: "1536x864", label: "YouTube / B 站横版", dims: { width: 1536, height: 864 } },
  "9:16": { size: "864x1536", label: "抖音 / TikTok / 视频号竖版", dims: { width: 864, height: 1536 } },
  "3:4": { size: "1152x1536", label: "小红书竖版", dims: { width: 1152, height: 1536 } },
  "4:3": { size: "1536x1152", label: "横版图文", dims: { width: 1536, height: 1152 } },
  "1:1": { size: "1024x1024", label: "方图", dims: { width: 1024, height: 1024 } },
  "2.35:1": { size: "1888x800", label: "公众号头图", dims: { width: 1888, height: 800 } },
  "5:2": { size: "2000x800", label: "X 文章头图", dims: { width: 2000, height: 800 } },
};

export function coverDef(fmtValue?: string): string {
  if (fmtValue && /图文/.test(fmtValue)) return "3:4";
  if (fmtValue && /长文/.test(fmtValue)) return "5:2";
  if (fmtValue && /短视频/.test(fmtValue)) return "9:16";
  return "16:9";
}

export function coverPrompt(topic: string): string {
  return `为自媒体内容设计一张封面图。选题：「${String(topic).replace(/^「([^」]*)」/, "$1")}」。从选题里提炼一句不超过 12 个字的中文短标题，用醒目的大字写在画面上；主体突出，对比强烈，在信息流里一眼能抓住注意力。不要水印，不要多余的小字。`;
}

// ---------- 复刻同款 ----------
export const REMAKE_PLATFORMS = ["同原平台", "抖音竖屏视频", "视频号", "小红书图文", "X", "TikTok", "YouTube Shorts", "Instagram"] as const;
export const REMAKE_LANGS: ReadonlyArray<readonly [string, string]> = [
  ["中文", "中文"],
  ["英文", "英文"],
  ["与原帖一致", "与原帖一致的语言"],
];
export const REMAKE_SOUNDS: ReadonlyArray<readonly [string, string]> = [
  ["先问我", "拆解时把原片的声音逐段写出来（旁白、口播说了什么，有没有配乐和音效），先问我保留还是换掉，不要自己决定去掉"],
  ["保留原声", "保留原片的声音（旁白、口播、配乐），成片直接用原片音轨，画面跟着原声的节奏走"],
  ["保留台词，换成自己的声音", "把原片的旁白、口播逐句写出来，按同样的节奏和语气改成我的内容，重新配音；配乐换成同风格的"],
  ["全部换掉", "原片的声音全部换成新的：新台词、新配音、同风格的新配乐"],
];

export const TARGET_SPECS: Record<string, readonly [string, string]> = {
  抖音竖屏视频: ["9:16", "时长 30～60 秒"],
  视频号: ["9:16", "时长 30～60 秒"],
  小红书图文: ["3:4", "6～9 页"],
  X: ["16:9 或 1:1", "时长 30～90 秒"],
  TikTok: ["9:16", "时长 30～60 秒"],
  "YouTube Shorts": ["9:16", "时长 60 秒以内"],
  Instagram: ["9:16（Reels）或 4:5", "时长 30～60 秒"],
};

export function remakeInstruction(input: {
  url: string;
  platform: string;
  brief: string;
  targetPlatform: string;
  language: string;
  sound: string;
  isImages?: boolean;
  ratioHint?: string;
}): string {
  const isImg = input.isImages || input.targetPlatform === "小红书图文";
  const spec =
    input.targetPlatform === "同原平台"
      ? [`同原平台（${input.platform}）`, input.ratioHint || "与原内容一致", isImg ? "页数与原图文相近" : "时长与原视频相近"]
      : [input.targetPlatform, ...(TARGET_SPECS[input.targetPlatform] ?? ["与原内容一致", "时长与原内容相近"])];
  const look = isImg ? "封面钩子、一共几页、每页放什么、版式和文字层级、配图风格" : "开头几秒的钩子、一共几个镜头（是不是一镜到底）、人物动作、画面文字、口播和音乐";
  const lines = [
    `参考内容：${input.url}`,
    `用爆款复刻做同款，我的内容是：${input.brief || "（在这里写你的主题）"}`,
    `第一步先拆解原${isImg ? "帖" : "片"}，不要直接生成：先用第一次刷到的观众视角说一遍，为什么会停下、看到哪里想继续；再拆${look}；分清看到的和推测的；列出「这条独有的」和「可以照着用的」，再列「保留什么、换掉什么」给我确认。`,
    ...(isImg ? [] : [`原片的声音：${input.sound}。`]),
    "默认换掉：原人物、原文案、品牌" + (isImg ? "和原图" : "") + "。",
    `目标平台：${spec[0]}，比例 ${spec[1]}，${spec[2]}，${isImg ? "图上文字" : "口播、字幕和画面文案"}用${input.language}。`,
    `确认方案并报价后再生成，交付 ${isImg ? "图片和可编辑工程" : "MP4 和可编辑工程"}。`,
  ];
  return lines.join("\n");
}

export function remakePlanPrompt(input: {
  post: { url: string; platform: string; kind: string; title?: string; text?: string; author?: { name?: string; handle?: string }; stats?: Record<string, number | undefined> };
  brief: string;
  targetPlatform: string;
  language: string;
  sound: string;
  continuity?: string;
  template?: TemplateEntry;
}): string {
  const p = input.post;
  const stats = Object.entries(p.stats ?? {})
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${k}:${v}`)
    .join(" ");
  return `你是短视频/图文复刻导演。按给到的原帖信息和用户目标，输出一份可执行的复刻方案；只能依据给出的信息，不要编造未提供的原片细节，推测要标明“推测”。

原帖：${p.url}
平台：${p.platform}；类型：${p.kind}
标题：${p.title ?? "（无）"}
作者：${p.author?.name ?? ""} ${p.author?.handle ?? ""}
正文/文案：${String(p.text ?? "").slice(0, 1200)}
数据：${stats || "（无）"}

我的内容：${input.brief || "（用户未填写；请在 briefSuggestion 给出一句可直接使用的改写建议，按原帖改写一个相近主题版本）"}
目标平台：${input.targetPlatform}
语言：${input.language}
原片声音处理：${input.sound}
全片连贯性设定（人物 / 服装 / 场景 / 道具）：${input.continuity?.trim() ? `${input.continuity.trim()}（用户已填写，请沿用并在需要时细化）` : "（用户未填写，请结合原帖与我的内容给出一套可直接使用的推荐）"}
${input.template ? `参考模板：${input.template.name}（${input.template.summary}）；使用条件：${input.template.useWhen}；说明：${input.template.instructions}；产出：${input.template.output}${input.template.guide ? `
模板完整规范：
${input.template.guide.slice(0, 1400)}` : ""}` : ""}

请只输出 JSON（不要 Markdown 代码块），字段：
{
  "analysis": { "firstImpression": "", "hook": "", "structure": [""], "unique": [""], "reusable": [""] },
  "keep": [""],
  "swap": [""],
  "shots": [{ "no": 1, "seconds": 3, "visualPrompt": "画面提示词，用于生成图片/视频", "camera": "", "dialogue": "", "subtitle": "", "sound": "" }],
  "title": "改编后的标题",
  "caption": "发布文案",
  "hashtags": ["#话题"],
  "instruction": "给制作人员的完整中文复刻指令，包含拆解、保留/换掉、逐镜头方案、目标平台规格、声音与语言要求",
  "mediaPrompt": "用于文生视频/图生视频的一段整合画面提示词",
  "continuity": "全片连贯性推荐设定：固定的人物形象、服装、场景、关键道具与色调等跨镜头一致要素（1-2 句中文，可直接粘贴使用）",
  "briefSuggestion": "「我的内容」一句话改写建议：把原帖主题替换成用户可拍/可写的版本（中文，不照抄原帖；用户未填写时可直接采用）"
}`;
}

function toTextList(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map((item) => String(item ?? "").trim()).filter(Boolean);
  if (typeof value === "string") return value.split(/\r?\n|[；;]/).map((item) => item.trim()).filter(Boolean);
  if (typeof value === "object") {
    try {
      const text = JSON.stringify(value);
      return text && text !== "{}" ? [text] : [];
    } catch {
      return [];
    }
  }
  return [String(value)];
}

function normalizeAnalysis(value: unknown): import("./types").RemakePlan["analysis"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const text = (input: unknown) => (input == null ? "" : Array.isArray(input) ? input.map(String).join("；") : typeof input === "string" ? input : String(input));
  return {
    firstImpression: text(raw.firstImpression),
    hook: text(raw.hook),
    structure: toTextList(raw.structure),
    unique: toTextList(raw.unique),
    reusable: toTextList(raw.reusable),
  };
}

export function parseRemakePlan(raw: string): { plan?: Omit<import("./types").RemakePlan, "instruction"> & { instruction: string }; fallback: string } {
  const text = String(raw ?? "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(text.slice(start, end + 1)) as Record<string, any>;
      return {
        plan: {
          analysis: normalizeAnalysis(obj.analysis),
          keep: toTextList(obj.keep),
          swap: toTextList(obj.swap),
          shots: Array.isArray(obj.shots)
            ? obj.shots.map((s: any, i: number) => ({
                no: Number(s?.no ?? i + 1),
                seconds: s?.seconds != null ? Number(s.seconds) : undefined,
                visualPrompt: String(s?.visualPrompt ?? s?.visual ?? ""),
                camera: s?.camera ? String(s.camera) : undefined,
                dialogue: s?.dialogue ? String(s.dialogue) : undefined,
                subtitle: s?.subtitle ? String(s.subtitle) : undefined,
                sound: s?.sound ? String(s.sound) : undefined,
              }))
            : [],
          title: obj.title ? String(obj.title) : undefined,
          caption: obj.caption ? String(obj.caption) : undefined,
          hashtags: Array.isArray(obj.hashtags) ? obj.hashtags.map(String) : [],
          // 指令缺失时不要回退成整段原始 JSON；由调用方按表单字段生成干净指令。
          instruction: obj.instruction ? String(obj.instruction).trim() : "",
          mediaPrompt: obj.mediaPrompt ? String(obj.mediaPrompt) : undefined,
          continuity: obj.continuity ? String(obj.continuity).trim() : obj.continuitySetting ? String(obj.continuitySetting).trim() : undefined,
          briefSuggestion: obj.briefSuggestion ? String(obj.briefSuggestion).trim() : obj.brief ? String(obj.brief).trim() : undefined,
        },
        fallback: text,
      };
    } catch {
      /* fall through */
    }
  }
  return { fallback: text };
}

const SOURCE_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/对标频道|频道/, "ch"],
  [/热评|评论/, "cm"],
  [/TikTok/i, "tt"],
  [/YouTube/i, "yt"],
  [/Reddit|r\//i, "rd"],
  [/小红书/, "xhs"],
  [/抖音/, "dy"],
  [/B\s*站|Bilibili/i, "bili"],
  [/视频号|微信视频/, "wx"],
  [/(^|[^a-z])X( |上|推)|推文/i, "x"],
];

/** 从选题依据文字里找出对应的数据来源。 */
export function sourceOf(why: string, data: RunData): string {
  let best = "";
  let at = 1e9;
  for (const [re, key] of SOURCE_RULES) {
    const m = re.exec(why ?? "");
    const hasData = (data as unknown as Record<string, unknown>)[key];
    if (m && Array.isArray(hasData) && hasData.length && m.index < at) {
      at = m.index;
      best = key;
    }
  }
  return best;
}

export function findTemplate(templates: readonly TemplateEntry[], query: string, platform?: string): TemplateEntry[] {
  const q = query.trim().toLowerCase();
  return templates.filter((t) => {
    if (platform && platform !== "all" && t.platform !== platform) return false;
    if (!q) return true;
    const hay = [t.id, t.name, t.nameEn, t.summary, t.summaryEn, t.useWhen, ...t.goals].join(" ").toLowerCase();
    return q.split(/\s+/).every((word) => hay.includes(word));
  });
}
