export type SourceKey = "yt" | "tt" | "ch" | "cm" | "rd" | "x" | "xhs" | "dy" | "bili" | "wx";

export interface VideoItem {
  title: string;
  ch?: string;
  views?: number;
  likes?: number;
  dur?: number | null;
  url: string;
  thumb?: string;
  date?: string;
  q?: string;
  open?: string;
  collects?: number;
  comments?: number;
  shares?: number;
  /** 公开索引兜底结果的爆款热度分（由摘要里的点赞/播放/收藏等信号估算）。 */
  heat?: number;
  id?: string;
}

export interface RedditItem {
  title: string;
  sub: string;
  likes: number;
  comments?: number;
  url: string;
}

export interface CommentItem {
  title: string;
  likes: number;
  from: string;
}

export interface RunsLog {
  label: string;
  source: string;
  ok: boolean;
  count?: number;
  cost?: number;
  err?: string;
  ms?: number;
}

export interface RunData {
  yt: VideoItem[];
  tt: VideoItem[];
  ch: VideoItem[];
  cm: CommentItem[];
  rd: RedditItem[];
  x: VideoItem[];
  xhs: VideoItem[];
  dy: VideoItem[];
  bili: VideoItem[];
  wx: VideoItem[];
  runs: RunsLog[];
}

export const EMPTY_RUN: RunData = {
  yt: [],
  tt: [],
  ch: [],
  cm: [],
  rd: [],
  x: [],
  xhs: [],
  dy: [],
  bili: [],
  wx: [],
  runs: [],
};

export interface Topic {
  t: string;
  why: string;
  fmt?: string;
  cover?: Array<{ url: string; ratio: string; blobId?: string }>;
}

export interface CollectInput {
  keywords: string;
  channel: string;
  reddit: string;
  tiktokRange: string;
  deep: boolean;
  xAccounts: string;
  xhsKeywords: string;
  douyinKeywords: string;
  wechatKeywords: string;
}

export interface StoredRun {
  id: string;
  ts: number;
  title: string;
  form: CollectInput;
  data: RunData;
  topics: Topic[];
}

export interface RemakePost {
  url: string;
  platform: string;
  kind: "video" | "images";
  title?: string;
  text?: string;
  author?: { name?: string; handle?: string; profileUrl?: string };
  images: Array<{ url: string; width?: number; height?: number }>;
  videoUrl?: string;
  stats?: Partial<Record<"views" | "likes" | "saves" | "comments" | "shares", number>>;
  tags?: string[];
  id?: string;
  createdAt?: number;
}

export interface RemakeShot {
  no: number;
  seconds?: number;
  visualPrompt: string;
  camera?: string;
  dialogue?: string;
  subtitle?: string;
  sound?: string;
  /** 镜头运动预设：static / push-in / pull-out / pan-left / pan-right */
  motion?: string;
}

export interface RemakePlan {
  analysis: {
    firstImpression?: string;
    hook?: string;
    structure?: string[];
    unique?: string[];
    reusable?: string[];
  };
  keep: string[];
  swap: string[];
  shots: RemakeShot[];
  title?: string;
  caption?: string;
  hashtags?: string[];
  instruction: string;
  mediaPrompt?: string;
  /** AI 推荐的全片连贯性设定（人物 / 服装 / 场景 / 道具），生成方案时自动带出，用户可再改。 */
  continuity?: string;
  /** AI 推荐的「我的内容」改写建议，用户未填写时自动带出，用户可再改。 */
  briefSuggestion?: string;
}

export interface RemakeRemakeRecord {
  id: string;
  ts: number;
  url: string;
  platform: string;
  brief: string;
  targetPlatform: string;
  language: string;
  sound: string;
  templateId?: string;
  post?: RemakePost;
  plan?: RemakePlan;
  assets?: Array<{ kind: "image" | "video"; url: string; blobId?: string; prompt: string; shot?: number }>;
  continuity?: string;
  subtitleStyle?: { position: "bottom" | "top"; size: "small" | "medium" | "large"; bgOpacity: number };
  voiceover?: { name: string; dataUrl: string } | null;
  music?: { name: string; dataUrl: string } | null;
  musicVolume?: number;
}

export interface TemplateEntry {
  id: string;
  platform: string;
  name: string;
  nameEn?: string;
  summary: string;
  summaryEn?: string;
  useWhen: string;
  instructions: string;
  output: string;
  previews: string[];
  goals: string[];
  categories?: string[];
  /** 由模板名/分类映射出的版式与配色预设。 */
  layout?: string;
  palette?: number;
  /** 社区模板的完整 TEMPLATE.md 规范（通用模板放 scenario）。 */
  guide?: string;
}

export interface GenericTemplate {
  id: string;
  title: string;
  tags: string[];
  scenario: string;
}

export interface MediaOption {
  providerId: string;
  providerName: string;
  modelId?: string;
  modelName?: string;
  aspectRatios: string[];
  resolutions: string[];
  durations: number[];
  modes: string[];
}
