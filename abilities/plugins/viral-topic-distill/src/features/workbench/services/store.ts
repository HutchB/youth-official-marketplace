import type { PluginAiModelListResult } from "@vetta-org/plugin-sdk";
import type {
  CollectInput,
  MediaOption,
  RemakePlan,
  RemakePost,
  RemakeRemakeRecord,
  RemakeShot,
  RunData,
  RunsLog,
  StoredRun,
  TemplateEntry,
  Topic,
} from "../../../domain/types";
import type { CarouselDoc } from "../../../domain/carousel";
import {
  carouselFromPages,
  carouselPlanFromRemake,
  carouselPlanFromTopic,
  carouselPrompt,
  parseCarouselPlan,
  ratioFromPlatform,
} from "../../../domain/carousel";
import { EMPTY_RUN } from "../../../domain/types";
import { parseSettings, type WorkbenchSettings } from "../../../domain/settings";
import { coverDef, coverPrompt, digest, parseRemakePlan, parseTopics, remakeInstruction, sourceOf } from "../../../domain/remake-text";
import { urlIn } from "../../../domain/format";
import { collectRun } from "./collectors";
import { insightsPrompt, parseInsights } from "../../../domain/insights";
import { parsePost } from "./post-parser";
import { generateTopics, planRemake, resolveTextModel } from "./ai";
import { generateImage, generateVideo, mediaOptions } from "./media";
import { exportWithFfmpeg } from "./ffmpeg-export";
import { applySrtToShots } from "./exporter";
import type { AppDeps } from "./deps";
import { SAMPLE_DATA } from "../../../reference/sample.generated";
import { COVER_RATIOS } from "../../../domain/remake-text";

export type ActiveTab = "T" | "M" | "R" | "L";

export interface RemakeState {
  /** 当前复刻对应的历史记录 id（用于同步生成的素材与方案改动）。 */
  recordId: string;
  url: string;
  brief: string;
  targetPlatform: string;
  language: string;
  sound: string;
  templateId: string;
  post: RemakePost | null;
  plan: RemakePlan | null;
  assets: Array<{ kind: "image" | "video"; url: string; blobId?: string; prompt: string; shot?: number }>;
  busy: null | "parse" | "plan" | "image" | "video" | "shots" | "ai" | "local";
  error: string | null;
  message: string | null;
  aiResult: string | null;
  voiceover: { name: string; dataUrl: string } | null;
  music: { name: string; dataUrl: string } | null;
  musicVolume: number;
  continuity: string;
  subtitleStyle: { position: "bottom" | "top"; size: "small" | "medium" | "large"; bgOpacity: number };
}

export interface CoverJob {
  status: "queued" | "running" | "saving" | "done" | "error" | "cancelled";
  progress: number;
  phase: string;
  startedAt: number;
  error?: string;
}

export interface CoverTask {
  id: string;
  kind: "cover";
  label: string;
  topicIndex: number;
  ratio: string;
  prompt?: string;
  status: "queued" | "running" | "done" | "error" | "cancelled";
  error?: string;
  progress?: number;
  createdAt: number;
  updatedAt: number;
}

export interface FavoriteTopic {
  id: string;
  t: string;
  why: string;
  fmt?: string;
  title?: string;
  ts: number;
}

export type HostTaskKind = "topics" | "materials" | "remake" | "template";

export interface HostTaskState {
  id: string;
  kind: HostTaskKind;
  label: string;
  status: "queued" | "running" | "done" | "error";
  text: string;
  error?: string;
  startedAt: number;
  awaitingStart?: boolean;
  meta?: { templateId?: string; templateName?: string };
}

export interface HostResultState {
  kind: HostTaskKind;
  label: string;
  text: string;
  items?: Array<{ title: string; body?: string }>;
  at: number;
}

export interface WorkbenchState {
  loaded: boolean;
  settings: WorkbenchSettings;
  models: PluginAiModelListResult | null;
  imageOptions: MediaOption[];
  videoOptions: MediaOption[];
  data: RunData;
  topics: Topic[];
  logs: RunsLog[];
  busy: null | "collect" | "topics" | "cover";
  progress: { done: number; total: number } | null;
  error: string | null;
  demo: boolean;
  activeTab: ActiveTab;
  runId: string | null;
  history: StoredRun[];
  favorites: FavoriteTopic[];
  favoritesOpen: boolean;
  /** 用户从收藏/工具进入工作台后，收起收藏时仍停留在工作台而不是跳回首页。 */
  pinned: boolean;
  customTemplates: TemplateEntry[];
  remakeHistory: RemakeRemakeRecord[];
  remake: RemakeState;
  covers: Record<number, Array<{ url: string; ratio: string; blobId?: string }>>;
  coverBusy: Record<number, boolean>;
  coverJobs: Record<number, CoverJob>;
  coverCancel: Record<number, boolean>;
  taskQueue: CoverTask[];
  queueRunning: boolean;
  carouselPageJobs: Record<string, { progress: number; phase: string; startedAt: number }>;
  mediaJob: { label: string; progress: number; phase: string; startedAt: number } | null;
  carousel: CarouselDoc | null;
  carouselPlanStartedAt: number | null;
  lastCarousel: CarouselDoc | null;
  carouselLibrary: CarouselDoc[];
  cancelRequested: boolean;
  runToken: number;
  carouselBusy: null | "plan" | "image";
  carouselPageBusy: Record<string, boolean>;
  shotBusy: Record<number, "image" | "video" | "rewrite">;
  insights: Array<{ h: string; p: string }>;
  insightsBusy: boolean;
  insightsError: string | null;
  modelErrors: { ai: string | null; media: string | null };
  modelBusy: boolean;
  mediaProviderCount: number;
  hostTask: HostTaskState | null;
  hostResult: HostResultState | null;
  /** 最近一次交付落盘记录（由流水线/交付工具写入）。 */
  lastDelivery: { dir: string; files: string[]; at: number } | null;
  toast: { id: number; message: string; tone: "info" | "success" | "error" } | null;
}

const SETTINGS_FILE = "settings.json";
const HISTORY_FILE = "history.json";
const FAVORITES_FILE = "favorites.json";
const REMAKES_FILE = "remakes.json";

function emptyRemake(): RemakeState {
  return {
    recordId: "",
    url: "",
    brief: "",
    targetPlatform: "同原平台",
    language: "中文",
    sound: "先问我",
    templateId: "",
    post: null,
    plan: null,
    assets: [],
    busy: null,
    error: null,
    message: null,
    aiResult: null,
    voiceover: null,
    music: null,
    musicVolume: 0.25,
    continuity: "",
    subtitleStyle: { position: "bottom", size: "medium", bgOpacity: 0.62 },
  };
}

function initialState(settings: WorkbenchSettings): WorkbenchState {
  return {
    loaded: false,
    settings,
    models: null,
    imageOptions: [],
    videoOptions: [],
    data: { ...EMPTY_RUN },
    topics: [],
    logs: [],
    busy: null,
    progress: null,
    error: null,
    demo: false,
    activeTab: "T",
    runId: null,
    history: [],
    favorites: [],
    favoritesOpen: false,
    pinned: false,
    customTemplates: [],
    remakeHistory: [],
    remake: emptyRemake(),
    covers: {},
    coverBusy: {},
    coverJobs: {},
    coverCancel: {},
    taskQueue: [],
    queueRunning: false,
    carouselPageJobs: {},
    mediaJob: null,
    carousel: null,
    carouselPlanStartedAt: null,
    lastCarousel: null,
    carouselLibrary: [],
    cancelRequested: false,
    runToken: 0,
    carouselBusy: null,
    carouselPageBusy: {},
    shotBusy: {},
    insights: [],
    insightsBusy: false,
    insightsError: null,
    modelErrors: { ai: null, media: null },
    modelBusy: false,
    mediaProviderCount: 0,
    hostTask: null,
    hostResult: null,
    lastDelivery: null,
    toast: null,
  };
}

function nowId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function looksLikeRawJson(value: unknown): boolean {
  const text = String(value ?? "").trim();
  return /^[\[{]/.test(text) && /"[A-Za-z_][A-Za-z0-9_]*"\s*:/.test(text);
}

function cleanVisualPrompt(...candidates: Array<string | undefined | null>): string {
  for (const raw of candidates) {
    const text = String(raw ?? "").trim();
    if (!text) continue;
    if (looksLikeRawJson(text)) continue;
    if (text.length > 1200) continue;
    return text;
  }
  return "";
}

/** 为外部浏览器预览注入响应式缩放与文字换行修复，避免固定画布在窄窗口被裁切或文字溢出。 */
export function decorateExternalHtml(html: string): string {
  const css = `<style data-vt-preview="true">
html,body{margin:0;padding:0;background:#e7e2d8;overflow-x:hidden}
body{padding:16px;display:flex;flex-direction:column;align-items:center;gap:16px;min-height:100vh;box-sizing:border-box}
.post{flex:0 0 auto;overflow:visible!important;height:auto!important;min-height:var(--canvas-h);box-sizing:border-box;overflow-wrap:anywhere!important;word-break:break-word!important}
.post *{max-width:100%!important;box-sizing:border-box;overflow-wrap:anywhere!important;word-break:break-word!important;white-space:normal}
.post img,.post svg{height:auto}
</style>`;
  const js = `<script data-vt-preview="true">
(function(){
  function fit(){
    var avail=Math.max(280,document.documentElement.clientWidth-32);
    var scale=Math.min(1,avail/1080);
    document.querySelectorAll('.post').forEach(function(el){el.style.zoom=String(scale);});
  }
  fit();
  window.addEventListener('resize',fit);
})();
</script>`;
  let out = String(html ?? "");
  out = out.includes("</head>") ? out.replace("</head>", css + "</head>") : css + out;
  out = out.includes("</body>") ? out.replace("</body>", js + "</body>") : out + js;
  return out;
}

function extractHostJson(text: string): unknown | null {
  const raw = String(text ?? "");
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const candidate = fenced?.[1]?.trim() ?? raw.slice(Math.max(0, raw.search(/[\[{]/)), Math.max(raw.lastIndexOf("}"), raw.lastIndexOf("]")) + 1);
  if (!candidate) return null;
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

function parseHostTopicsText(text: string): Topic[] {
  const direct = parseTopics(text);
  if (direct.length) return direct;
  const parsed = extractHostJson(text);
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { topics?: unknown }).topics)
      ? (parsed as { topics: unknown[] }).topics
      : [];
  const out: Topic[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const t = String(o.t ?? o.title ?? o.topic ?? "").trim();
    if (!t) continue;
    out.push({ t: t.slice(0, 120), why: String(o.why ?? o.reason ?? o.evidence ?? o.desc ?? "").trim().slice(0, 240), fmt: o.fmt != null ? String(o.fmt) : o.format != null ? String(o.format) : undefined });
  }
  if (out.length) return out;
  // 兜底：解析 Markdown 编号/项目符号列表
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*(?:\d+[.、)]|[-*•])\s*\*{0,2}([^*｜|:：]{2,80})\*{0,2}\s*[｜|:：—-]?\s*(.*)$/.exec(line);
    if (!m?.[1]) continue;
    const t = m[1].trim();
    if (/^(适合|不适合|边界|注意|说明|总计|CTA)/i.test(t)) continue;
    out.push({ t, why: (m[2] ?? "").replace(/^\*+|\*+$/g, "").trim().slice(0, 240) });
    if (out.length >= 12) break;
  }
  return out;
}

function parseHostItemsText(text: string): Array<{ title: string; body?: string }> {
  const parsed = extractHostJson(text);
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object"
      ? ((parsed as Record<string, unknown>).insights ?? (parsed as Record<string, unknown>).items ?? (parsed as Record<string, unknown>).materials ?? [])
      : [];
  const out: Array<{ title: string; body?: string }> = [];
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (typeof item === "string") {
        out.push({ title: item.slice(0, 100) });
      } else if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        const title = String(o.title ?? o.h ?? o.name ?? o.topic ?? o.label ?? "").trim();
        if (!title) continue;
        out.push({ title: title.slice(0, 120), body: String(o.body ?? o.p ?? o.summary ?? o.desc ?? o.note ?? o.reason ?? "").trim().slice(0, 400) });
      }
    }
  }
  if (out.length) return out;
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*(?:#{1,4}\s+|\d+[.、)]\s*|[-*•]\s+)(.+)$/.exec(line);
    if (!m?.[1]) continue;
    const body = m[1].replace(/^\*\*([^*]+)\*\*[：:]?\s*/, "$1：").trim();
    if (body.length < 4) continue;
    const split = body.split(/[：:｜|]/);
    out.push({ title: (split[0] || body).slice(0, 80), body: split.length > 1 ? split.slice(1).join("：").trim().slice(0, 400) : undefined });
    if (out.length >= 14) break;
  }
  return out;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : typeof error === "string" ? error : String(error);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseArray<T>(text: string | null): T[] {
  if (!text) return [];
  const parsed = safeJson(text);
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}

function sampleRunData(): RunData {
  const s = SAMPLE_DATA as unknown as Partial<RunData>;
  return {
    yt: [...(s.yt ?? [])],
    tt: [...(s.tt ?? [])],
    ch: [...(s.ch ?? [])],
    cm: [...(s.cm ?? [])],
    rd: [...(s.rd ?? [])],
    x: [...(s.x ?? [])],
    xhs: [...(s.xhs ?? [])],
    dy: [...(s.dy ?? [])],
    bili: [...((s as RunData).bili ?? [])],
    wx: [...((s as RunData).wx ?? [])],
    runs: [],
  };
}

function sampleSettingsForm(): CollectInput {
  const f = (SAMPLE_DATA as { form?: Record<string, string> }).form ?? {};
  return {
    keywords: f.kw ?? "",
    channel: f.ch ?? "",
    reddit: f.rd ?? "",
    tiktokRange: "this-month",
    deep: true,
    xAccounts: f.xu ?? "",
    xhsKeywords: f.xhs ?? "",
    douyinKeywords: f.dy ?? "",
    wechatKeywords: f.wx ?? "",
  };
}

export class WorkbenchStore {
  private state: WorkbenchState;
  private listeners = new Set<() => void>();
  private loadOnce: Promise<void> | null = null;

  constructor(private readonly deps: AppDeps) {
    this.state = initialState(parseSettings(null));
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): WorkbenchState => this.state;

  private set(patch: Partial<WorkbenchState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  private setRemake(patch: Partial<RemakeState>): void {
    this.set({ remake: { ...this.state.remake, ...patch } });
  }

  load(): Promise<void> {
    if (!this.loadOnce) this.loadOnce = this.loadInternal();
    return this.loadOnce;
  }

  private async loadInternal(): Promise<void> {
    const [settingsRaw, historyRaw, favoritesRaw, remakesRaw, carouselRaw, carouselLibraryRaw, tasksRaw, customTemplatesRaw] = await Promise.all([
      this.deps.storage.read(SETTINGS_FILE).catch(() => null),
      this.deps.storage.read(HISTORY_FILE).catch(() => null),
      this.deps.storage.read(FAVORITES_FILE).catch(() => null),
      this.deps.storage.read(REMAKES_FILE).catch(() => null),
      this.deps.storage.read("last-carousel.json").catch(() => null),
      this.deps.storage.read("carousels.json").catch(() => null),
      this.deps.storage.read("tasks.json").catch(() => null),
      this.deps.storage.read("custom-templates.json").catch(() => null),
    ]);
    let settings = parseSettings(settingsRaw ? safeJson(settingsRaw) : null);
    const history = parseArray<StoredRun>(historyRaw).slice(0, 20);
    const favorites = parseArray<FavoriteTopic>(favoritesRaw).slice(0, 100);
    const remakeHistory = parseArray<RemakeRemakeRecord>(remakesRaw).slice(0, 20);
    this.state = {
      ...initialState(settings),
      loaded: true,
      history,
      favorites,
      remakeHistory,
      lastCarousel: carouselRaw ? (safeJson(carouselRaw) as CarouselDoc | null) : null,
      carouselLibrary: parseArray<CarouselDoc>(carouselLibraryRaw).slice(0, 30),
      taskQueue: parseArray<CoverTask>(tasksRaw)
        .slice(0, 60)
        .map((task) => (task.status === "running" ? { ...task, status: "error" as const, error: "上次运行中断，可点击重试" } : task)),
      customTemplates: parseArray<TemplateEntry>(customTemplatesRaw).filter((template) => template && typeof template.id === "string" && typeof template.name === "string").slice(0, 100),
    };
    this.templates = [...this.state.customTemplates, ...this.baseTemplates];
    this.emit();
    await this.refreshModels();
    if (!settings.textModel && this.state.models?.defaultModel) {
      settings = { ...settings, textModel: this.state.models.defaultModel };
      this.set({ settings });
      await this.persistSettings();
    }
  }

  private emit(): void {
    const state = this.state;
    for (const listener of this.listeners) listener();
    void state;
  }

  async refreshModels(): Promise<void> {
    this.set({ modelBusy: true });
    const [aiResult, mediaResult] = await Promise.allSettled([this.deps.ai.listModels(), this.deps.media.listProviders()]);
    const models = aiResult.status === "fulfilled" ? aiResult.value : null;
    const providers = mediaResult.status === "fulfilled"
      ? (Array.isArray(mediaResult.value) ? mediaResult.value : ((mediaResult.value as unknown as { providers?: unknown[] })?.providers ?? []))
      : [];
    const aiError = aiResult.status === "rejected" ? errorText(aiResult.reason) : null;
    const mediaError = mediaResult.status === "rejected" ? errorText(mediaResult.reason) : null;
    const imageOptions = mediaOptions(providers, "image");
    const videoOptions = mediaOptions(providers, "video");
    const settings = this.state.settings;
    const patch: Partial<WorkbenchSettings> = {};
    const resolved = resolveTextModel(models, settings.textModel);
    if (resolved.modelKey && resolved.modelKey !== settings.textModel) patch.textModel = resolved.modelKey;
    const hasImage = (providerId: string, modelId: string) => imageOptions.some((o) => o.providerId === providerId && (!o.modelId || !modelId || o.modelId === modelId));
    if (imageOptions[0] && (!settings.imageProvider || !hasImage(settings.imageProvider, settings.imageModel))) {
      patch.imageProvider = imageOptions[0].providerId;
      patch.imageModel = imageOptions[0].modelId ?? "";
    }
    const hasVideo = (providerId: string, modelId: string) => videoOptions.some((o) => o.providerId === providerId && (!o.modelId || !modelId || o.modelId === modelId));
    if (videoOptions[0] && (!settings.videoProvider || !hasVideo(settings.videoProvider, settings.videoModel))) {
      patch.videoProvider = videoOptions[0].providerId;
      patch.videoModel = videoOptions[0].modelId ?? "";
    }
    const next = { ...settings, ...patch };
    this.set({
      settings: next,
      models,
      imageOptions,
      videoOptions,
      modelErrors: { ai: aiError, media: mediaError },
      modelBusy: false,
      mediaProviderCount: Array.isArray(providers) ? providers.length : 0,
    });
    if (Object.keys(patch).length) await this.persistSettings();
    const missing = !models?.models?.length || !imageOptions.length || !videoOptions.length;
    if (missing && (aiError || mediaError || !this.retryStarted)) {
      this.scheduleModelRetries();
    }
  }

  private retryStarted = false;

  private scheduleModelRetries(): void {
    if (this.retryStarted) return;
    this.retryStarted = true;
    for (const delay of [500, 1500, 3500, 7000, 12000]) {
      setTimeout(() => {
        const s = this.state;
        const complete = Boolean(s.models?.models?.length && s.imageOptions.length && s.videoOptions.length);
        if (complete) return;
        void this.refreshModels();
      }, delay);
    }
  }

  /** 打开国内平台的宿主浏览器登录窗口（持久登录态），供后续自动搜集复用；不保存任何账号密码/Cookie。 */
  async openDomesticLogin(platform: "xhs" | "dy" | "bili" | "wx"): Promise<void> {
    await this.load();
    if (!this.deps.browserDomestic?.openLogin) {
      this.showToast("当前宿主环境不支持浏览器持久登录态，请检查插件权限后重试", "error");
      return;
    }
    const result = await this.deps.browserDomestic.openLogin(platform);
    if (!result.ok) {
      this.showToast(result.error ?? "打开登录窗口失败", "error");
      return;
    }
    this.showToast(result.note ?? "已打开登录窗口，请登录后关闭窗口", "success");
  }

  async updateSettings(patch: Partial<WorkbenchSettings>): Promise<void> {
    const settings = { ...this.state.settings, ...patch };
    this.set({ settings });
    await this.persistSettings();
  }

  async updateForm(patch: Partial<CollectInput>): Promise<void> {
    const form = { ...this.state.settings.form, ...patch };
    this.set({ settings: { ...this.state.settings, form } });
    await this.persistSettings();
  }

  private async persistSettings(): Promise<void> {
    await this.deps.storage.write(SETTINGS_FILE, JSON.stringify(this.state.settings)).catch(() => {});
  }

  private async persistHistory(): Promise<void> {
    await this.deps.storage.write(HISTORY_FILE, JSON.stringify(this.state.history.slice(0, 20))).catch(() => {});
  }

  private async persistTasks(): Promise<void> {
    await this.deps.storage.write("tasks.json", JSON.stringify(this.state.taskQueue.slice(0, 60))).catch(() => {});
  }

  private async persistFavorites(): Promise<void> {
    await this.deps.storage.write(FAVORITES_FILE, JSON.stringify(this.state.favorites)).catch(() => {});
  }

  private async persistRemakes(): Promise<void> {
    await this.deps.storage.write(REMAKES_FILE, JSON.stringify(this.state.remakeHistory.slice(0, 20))).catch(() => {});
  }

  private imageCache = new Map<string, Promise<string | null>>();

  /** 远程图片加载失败时的兜底：经宿主主进程代理读取并转成 data URL。 */
  resolveImage(src: string): Promise<string | null> {
    const url = String(src ?? "").trim();
    if (!url) return Promise.resolve(null);
    if (/^data:|^blob:|^file:|^vetta-plugin:|^youth-media:/i.test(url)) return Promise.resolve(url);
    if (!/^https?:\/\//i.test(url)) return Promise.resolve(url);
    const existing = this.imageCache.get(url);
    if (existing) return existing;
    const promise = (this.deps.imageDataUrl ? this.deps.imageDataUrl(url) : Promise.resolve(null)).catch(() => null);
    this.imageCache.set(url, promise);
    if (this.imageCache.size > 200) {
      const first = this.imageCache.keys().next().value;
      if (first) this.imageCache.delete(first);
    }
    return promise;
  }

  setActiveTab(tab: ActiveTab): void {
    this.set({ activeTab: tab });
  }

  setFavoritesOpen(open: boolean): void {
    this.set({ favoritesOpen: open, ...(open ? { pinned: true } : {}) });
  }

  async collect(): Promise<void> {
    if (this.state.busy === "collect") return;
    const form = this.state.settings.form;
    if (!form.keywords.trim() && !form.channel.trim() && !form.reddit.trim() && !form.xAccounts.trim() && !form.xhsKeywords.trim() && !form.douyinKeywords.trim() && !form.wechatKeywords.trim()) {
      this.set({ error: "至少填一个赛道关键词、对标频道或社区。" });
      return;
    }
    this.set({
      busy: "collect",
      error: null,
      demo: false,
      data: { ...EMPTY_RUN },
      topics: [],
      covers: {},
      coverBusy: {},
      coverJobs: {},
      logs: [],
      runId: null,
      activeTab: "T",
      progress: { done: 0, total: 0 },
      insights: [],
      insightsError: null,
    });
    try {
      const data = await collectRun(this.deps, form, {
        onLog: (entry) => this.set({ logs: [...this.state.logs, entry], progress: { done: this.state.logs.length, total: Math.max(1, this.state.progress?.total ?? 0) } }),
        onData: (next) => this.set({ data: { ...next } }),
      });
      const id = nowId("run");
      const stored: StoredRun = {
        id,
        ts: Date.now(),
        title: `赛道：${form.keywords || form.channel || form.reddit || "爆款搜集"}`,
        form,
        data,
        topics: [],
      };
      const history = [stored, ...this.state.history].slice(0, 20);
      this.set({ busy: null, data, logs: data.runs, runId: id, history, progress: null });
      await this.persistHistory();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.set({ busy: null, error: message, progress: null });
      this.showToast(`搜集失败：${message}`, "error");
    }
  }

  async importRunData(raw: string, title = "导入的素材"): Promise<boolean> {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const source = (parsed.data && typeof parsed.data === "object" ? parsed.data : parsed) as Record<string, unknown>;
      const normalize = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
      const data: RunData = {
        yt: normalize(source.yt) as RunData["yt"],
        tt: normalize(source.tt) as RunData["tt"],
        ch: normalize(source.ch) as RunData["ch"],
        cm: normalize(source.cm) as RunData["cm"],
        rd: normalize(source.rd) as RunData["rd"],
        x: normalize(source.x) as RunData["x"],
        xhs: normalize(source.xhs) as RunData["xhs"],
        dy: normalize(source.dy) as RunData["dy"],
        bili: normalize(source.bili) as RunData["bili"],
        wx: normalize(source.wx) as RunData["wx"],
        runs: Array.isArray(source.runs) ? (source.runs as RunsLog[]) : [],
      };
      const total = Object.values(data).reduce((sum, value) => sum + (Array.isArray(value) ? value.length : 0), 0);
      if (!total) {
        const message = "导入的 JSON 里没有可识别的素材数组（yt / tt / ch / rd / x / xhs / bili）。";
        this.set({ error: message });
        this.showToast(message, "error");
        return false;
      }
      const id = nowId("run");
      const form = this.state.settings.form;
      const stored: StoredRun = { id, ts: Date.now(), title, form, data, topics: [] };
      this.set({
        busy: null,
        error: null,
        demo: false,
        data,
        logs: data.runs,
        topics: [],
        covers: {},
        coverJobs: {},
        coverBusy: {},
        coverCancel: {},
        runId: id,
        activeTab: "T",
        history: [stored, ...this.state.history].slice(0, 20),
      });
      await this.persistHistory();
      this.notify(`已导入 ${total} 条素材`);
      return true;
    } catch (error) {
      const message = `导入失败：${error instanceof Error ? error.message : String(error)}`;
      this.set({ error: message });
      this.showToast(message, "error");
      return false;
    }
  }

  loadDemo(): void {
    const form = sampleSettingsForm();
    const sample = SAMPLE_DATA as unknown as { topics?: Topic[] };
    const data = sampleRunData();
    this.set({
      demo: true,
      data,
      topics: (sample.topics ?? []).map((t) => ({ ...t })),
      settings: { ...this.state.settings, me: (SAMPLE_DATA as { form?: Record<string, string> }).form?.me ?? this.state.settings.me, form },
      activeTab: "T",
      error: null,
      logs: [],
      runId: null,
      covers: {},
      coverJobs: {},
      coverBusy: {},
    });
    this.showToast("已加载示例数据：AI 视频赛道（可体验出选题、封面、图文与复刻）", "success");
  }

  reset(): void {
    this.set({
      data: { ...EMPTY_RUN },
      topics: [],
      covers: {},
      coverJobs: {},
      coverCancel: {},
      logs: [],
      activeTab: "T",
      runId: null,
      error: null,
      demo: false,
      progress: null,
      hostTask: null,
      hostResult: null,
      favoritesOpen: false,
      pinned: false,
      carousel: null,
      carouselBusy: null,
      carouselPageBusy: {},
    });
  }

  async generateTopics(): Promise<void> {
    if (this.state.busy) return;
    const { data, settings } = this.state;
    const total = Object.values(data).reduce((sum, value) => sum + (Array.isArray(value) ? value.length : 0), 0);
    if (!total) {
      this.set({ error: "还没有数据。先点「开始搜集」或「看示例」。", activeTab: "T" });
      return;
    }
    this.set({ busy: "topics", error: null, activeTab: "T" });
    try {
      const result = await generateTopics(this.deps, this.state.models, settings.textModel, data, settings.form, settings.me);
      if (!result.topics.length) throw new Error("模型没有返回可解析的选题，请再试一次或换一个文本模型。");
      const history = this.state.history.map((run) => (run.id === this.state.runId ? { ...run, topics: result.topics } : run));
      this.set({ busy: null, topics: result.topics, history });
      await this.persistHistory();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.set({ busy: null, error: message });
      this.showToast(`出选题失败：${message}`, "error");
    }
  }

  private setCoverJob(topicIndex: number, job: CoverJob): void {
    this.set({ coverJobs: { ...this.state.coverJobs, [topicIndex]: job } });
  }

  async generateCover(topicIndex: number, ratio: string, prompt?: string): Promise<boolean> {
    const topic = this.state.topics[topicIndex];
    if (!topic) return false;
    if (this.state.coverBusy[topicIndex]) return false;
    const startedAt = Date.now();
    this.set({ coverBusy: { ...this.state.coverBusy, [topicIndex]: true }, coverCancel: { ...this.state.coverCancel, [topicIndex]: false }, error: null });
    this.setCoverJob(topicIndex, { status: "running", progress: 0.05, phase: "提交封面任务", startedAt });
    try {
      const option = this.state.imageOptions.find(
        (o) => o.providerId === this.state.settings.imageProvider && (!this.state.settings.imageModel || o.modelId === this.state.settings.imageModel),
      ) ?? this.state.imageOptions.find((o) => o.providerId === this.state.settings.imageProvider) ?? this.state.imageOptions[0];
      const image = await generateImage(this.deps, {
        prompt: prompt?.trim() || coverPrompt(topic.t),
        options: this.state.imageOptions,
        providerId: option?.providerId,
        modelId: option?.modelId,
        aspectRatio: ratio,
        dimensions: COVER_RATIOS[ratio]?.dims,
        shouldCancel: () => Boolean(this.state.coverCancel[topicIndex]),
        onProgress: (p) => {
          this.setCoverJob(topicIndex, {
            status: p.value >= 0.95 ? "saving" : "running",
            progress: p.value,
            phase: p.value >= 0.95 ? "保存封面结果" : (p.phase ?? "模型生成中"),
            startedAt,
          });
        },
      });
      const covers = { ...this.state.covers, [topicIndex]: [{ url: image.url, ratio, blobId: image.blobId }, ...(this.state.covers[topicIndex] ?? [])] };
      this.set({ covers, coverBusy: { ...this.state.coverBusy, [topicIndex]: false }, coverCancel: { ...this.state.coverCancel, [topicIndex]: false } });
      this.setCoverJob(topicIndex, { status: "done", progress: 1, phase: "生成完成", startedAt });
      this.showToast(`选题 ${topicIndex + 1} 封面生成完成`, "success");
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const cancelled = Boolean((error as { code?: string } | null)?.code === "cancelled" || this.state.coverCancel[topicIndex]);
      this.set({ ...(cancelled ? {} : { error: message }), coverBusy: { ...this.state.coverBusy, [topicIndex]: false }, coverCancel: { ...this.state.coverCancel, [topicIndex]: false } });
      if (cancelled) {
        this.setCoverJob(topicIndex, { status: "cancelled", progress: 0, phase: "已取消生成", startedAt });
        this.showToast(`已取消选题 ${topicIndex + 1} 的封面生成`, "info");
      } else {
        this.setCoverJob(topicIndex, { status: "error", progress: 0, phase: "生成失败", startedAt, error: message });
        this.showToast(`封面生成失败：${message}`, "error");
      }
      return false;
    }
  }

  cancelCover(topicIndex: number): void {
    if (!this.state.coverBusy[topicIndex]) return;
    this.set({ coverCancel: { ...this.state.coverCancel, [topicIndex]: true } });
    this.setCoverJob(topicIndex, { ...(this.state.coverJobs[topicIndex] ?? { progress: 0, phase: "", startedAt: Date.now() }), status: "running", phase: "正在取消…" });
  }

  async enqueueAllCovers(): Promise<void> {
    const topics = this.state.topics;
    if (!topics.length) {
      this.showToast("还没有选题，先生成选题或看示例", "info");
      return;
    }
    const existingKeys = new Set(this.state.taskQueue.filter((t) => t.status === "queued" || t.status === "running").map((t) => `${t.topicIndex}:${t.ratio}`));
    const next: CoverTask[] = [];
    topics.forEach((topic, index) => {
      const ratio = coverDef(topic.fmt);
      const key = `${index}:${ratio}`;
      if (existingKeys.has(key)) return;
      next.push({
        id: nowId("task"),
        kind: "cover",
        label: `封面 #${String(index + 1).padStart(2, "0")} · ${topic.t.slice(0, 18)}`,
        topicIndex: index,
        ratio,
        prompt: coverPrompt(topic.t),
        status: "queued",
        progress: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });
    if (!next.length) {
      this.showToast("已有排队中或正在生成的封面任务", "info");
      return;
    }
    const taskQueue = [...this.state.taskQueue, ...next].slice(-60);
    this.set({ taskQueue, cancelRequested: false });
    await this.persistTasks();
    void this.processTaskQueue();
  }

  async processTaskQueue(): Promise<void> {
    if (this.state.queueRunning) return;
    this.set({ queueRunning: true });
    try {
      for (;;) {
        if (this.state.cancelRequested) break;
        const task = this.state.taskQueue.find((item) => item.status === "queued");
        if (!task) break;
        this.patchTask(task.id, { status: "running", progress: 0.02, updatedAt: Date.now() });
        const ok = await this.generateCover(task.topicIndex, task.ratio, task.prompt);
        const latestJob = this.state.coverJobs[task.topicIndex];
        this.patchTask(task.id, {
          status: ok ? "done" : "error",
          progress: ok ? 1 : 0,
          error: ok ? undefined : (latestJob?.error ?? "生成失败"),
          updatedAt: Date.now(),
        });
        await this.persistTasks();
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    } finally {
      this.set({ queueRunning: false, cancelRequested: false });
      await this.persistTasks();
    }
  }

  private patchTask(id: string, patch: Partial<CoverTask>): void {
    const taskQueue = this.state.taskQueue.map((task) => (task.id === id ? { ...task, ...patch } : task));
    this.set({ taskQueue });
  }

  async cancelTaskQueue(): Promise<void> {
    this.set({ cancelRequested: true });
    const taskQueue = this.state.taskQueue.map((task) => (task.status === "queued" ? { ...task, status: "cancelled" as const, updatedAt: Date.now() } : task));
    this.set({ taskQueue });
    await this.persistTasks();
    this.showToast("已取消排队中的封面任务", "info");
  }

  async retryFailedTasks(): Promise<void> {
    const taskQueue = this.state.taskQueue.map((task) =>
      task.status === "error" || task.status === "cancelled" ? { ...task, status: "queued" as const, error: undefined, progress: 0, updatedAt: Date.now() } : task,
    );
    this.set({ taskQueue, cancelRequested: false });
    await this.persistTasks();
    void this.processTaskQueue();
  }

  async clearFinishedTasks(): Promise<void> {
    this.set({ taskQueue: this.state.taskQueue.filter((task) => task.status === "queued" || task.status === "running") });
    await this.persistTasks();
  }

  toggleFavorite(topic: Topic, index: number): void {
    const id = `${this.state.runId ?? (this.state.demo ? "demo" : "tmp")}-${index}`;
    const exists = this.state.favorites.some((f) => f.id === id);
    const favorites = exists
      ? this.state.favorites.filter((f) => f.id !== id)
      : [{ id, t: topic.t, why: topic.why, fmt: topic.fmt, title: this.state.settings.form.keywords, ts: Date.now() }, ...this.state.favorites];
    this.set({ favorites });
    void this.persistFavorites();
    this.showToast(exists ? "已取消收藏" : "已收藏，可在「★ 收藏」面板查看", exists ? "info" : "success");
  }

  isFavorite(index: number): boolean {
    const id = `${this.state.runId ?? (this.state.demo ? "demo" : "tmp")}-${index}`;
    return this.state.favorites.some((f) => f.id === id);
  }

  async removeFavorite(id: string): Promise<void> {
    this.set({ favorites: this.state.favorites.filter((f) => f.id !== id) });
    await this.persistFavorites();
  }

  openRun(id: string): void {
    const run = this.state.history.find((r) => r.id === id);
    if (!run) return;
    this.set({
      runId: run.id,
      data: run.data,
      topics: run.topics,
      logs: Array.isArray(run.data.runs) ? run.data.runs : [],
      covers: {},
      coverBusy: {},
      coverJobs: {},
      coverCancel: {},
      insights: [],
      insightsError: null,
      hostResult: null,
      settings: { ...this.state.settings, form: run.form },
      activeTab: "T",
      demo: false,
      error: null,
    });
  }

  async deleteRun(id: string): Promise<void> {
    this.set({ history: this.state.history.filter((r) => r.id !== id) });
    await this.persistHistory();
  }


  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private toastSeq = 0;

  showToast(message: string, tone: "info" | "success" | "error" = "info"): void {
    const id = ++this.toastSeq;
    this.set({ toast: { id, message, tone } });
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.state.toast?.id === id) this.set({ toast: null });
    }, tone === "error" ? 4500 : 2800);
  }

  dismissToast(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.set({ toast: null });
  }

  notify(message: string, error?: unknown): void {
    this.deps.notify(message, error);
    this.showToast(error ? `${message}：${error instanceof Error ? error.message : String(error)}` : message, error ? "error" : "success");
  }

  async copyText(text: string): Promise<boolean> {
    const ok = await this.deps.copyText(text);
    if (ok) this.notify("已复制到剪贴板");
    else this.showToast("复制失败：当前环境不允许访问剪贴板", "error");
    return ok;
  }

  openExternal(url: string): void {
    this.deps.openExternal(url);
  }

  insertPrompt(text: string): void {
    this.deps.insertPrompt(text);
    this.notify("已把提示词放进当前会话输入框，确认后发送。");
  }

  async exportBackup(): Promise<string> {
    return JSON.stringify(
      {
        date: new Date().toISOString(),
        settings: this.state.settings,
        history: this.state.history,
        favorites: this.state.favorites,
        remakeHistory: this.state.remakeHistory,
      },
      null,
      2,
    );
  }

  async importBackup(raw: string): Promise<boolean> {
    const parsed = safeJson(raw) as Partial<{
      settings: WorkbenchSettings;
      history: StoredRun[];
      favorites: FavoriteTopic[];
      remakeHistory: RemakeRemakeRecord[];
    }> | null;
    if (!parsed) {
      this.notify("导入失败：不是有效的备份 JSON");
      return false;
    }
    const settings = parseSettings(parsed.settings ?? null);
    const history = Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : this.state.history;
    const favorites = Array.isArray(parsed.favorites) ? parsed.favorites.slice(0, 100) : this.state.favorites;
    const remakeHistory = Array.isArray(parsed.remakeHistory) ? parsed.remakeHistory.slice(0, 20) : this.state.remakeHistory;
    this.set({ settings, history, favorites, remakeHistory });
    await Promise.all([this.persistSettings(), this.persistHistory(), this.persistFavorites(), this.persistRemakes()]);
    this.notify("备份已导入");
    return true;
  }

  async generateInsights(): Promise<void> {
    if (this.state.insightsBusy) return;
    const data = this.state.data;
    const total = Object.values(data).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0);
    if (!total) {
      this.set({ insightsError: "还没有数据，先搜集素材或看示例。" });
      return;
    }
    this.set({ insightsBusy: true, insightsError: null });
    try {
      const resolved = resolveTextModel(this.state.models, this.state.settings.textModel);
      const result = await this.deps.ai.complete({
        ...(resolved.modelKey ? { modelKey: resolved.modelKey } : {}),
        prompt: insightsPrompt(data, this.state.settings.me),
        temperature: 0.5,
        maxTokens: 1800,
      });
      const insights = parseInsights(result.text);
      this.set({ insightsBusy: false, insights: insights.length ? insights : [{ h: "模型返回为空", p: result.text.slice(0, 200) }] });
    } catch (error) {
      this.set({ insightsBusy: false, insightsError: error instanceof Error ? error.message : String(error) });
    }
  }

  addShot(): void {
    const plan = this.state.remake.plan;
    if (!plan) return;
    const shots = plan.shots ?? [];
    const next = { no: (shots.at(-1)?.no ?? shots.length) + 1, seconds: 3, visualPrompt: "新的镜头画面", subtitle: "", dialogue: "", camera: "", sound: "" };
    this.setRemake({ plan: { ...plan, shots: [...shots, next] } });
    this.persistRemakePlan({ ...plan, shots: [...shots, next] });
  }

  removeShot(index: number): void {
    const plan = this.state.remake.plan;
    if (!plan) return;
    const shots = (plan.shots ?? []).filter((_, i) => i !== index).map((s, i) => ({ ...s, no: i + 1 }));
    this.setRemake({ plan: { ...plan, shots } });
    this.persistRemakePlan({ ...plan, shots });
  }

  moveShot(index: number, delta: number): void {
    const plan = this.state.remake.plan;
    if (!plan) return;
    const shots = [...(plan.shots ?? [])];
    const to = index + delta;
    if (to < 0 || to >= shots.length) return;
    const [item] = shots.splice(index, 1);
    shots.splice(to, 0, item!);
    const renumbered = shots.map((s, i) => ({ ...s, no: i + 1 }));
    this.setRemake({ plan: { ...plan, shots: renumbered } });
    this.persistRemakePlan({ ...plan, shots: renumbered });
  }

  private persistRemakePlan(plan: RemakePlan): void {
    void plan;
    this.syncCurrentRemakeRecord();
  }

  async rewriteShotPrompt(index: number): Promise<void> {
    const r = this.state.remake;
    const plan = r.plan;
    const shot = plan?.shots?.[index];
    if (!plan || !shot || r.busy) return;
    const resolved = resolveTextModel(this.state.models, this.state.settings.textModel);
    this.set({ shotBusy: { ...this.state.shotBusy, [index]: "rewrite" } });
    this.setRemake({ busy: "plan", error: null, message: `正在重写第 ${shot.no} 镜提示词…` });
    try {
      const result = await this.deps.ai.complete({
        ...(resolved.modelKey ? { modelKey: resolved.modelKey } : {}),
        prompt: `你是短视频分镜师。请把下面这个镜头改写成更具体、可生成、可拍到的画面提示词，并给一句更自然的台词/字幕；中文，不要解释，只输出 JSON：{"visualPrompt":"","camera":"","dialogue":"","subtitle":"","sound":""}
原镜头：${JSON.stringify(shot)}
用户主题：${r.brief}
原帖/平台：${r.post?.platform ?? ""} ${r.post?.title ?? ""}`,
        temperature: 0.7,
        maxTokens: 800,
      });
      const start = result.text.indexOf("{");
      const end = result.text.lastIndexOf("}");
      const patch = start >= 0 && end > start ? (JSON.parse(result.text.slice(start, end + 1)) as Partial<RemakeShot>) : {};
      const shots = (plan.shots ?? []).map((s, i) => (i === index ? { ...s, ...patch } : s));
      this.setRemake({ busy: null, message: `第 ${shot.no} 镜已重写`, plan: { ...plan, shots } });
    } catch (error) {
      this.setRemake({ busy: null, error: error instanceof Error ? error.message : String(error) });
    } finally {
      const next = { ...this.state.shotBusy };
      delete next[index];
      this.set({ shotBusy: next });
    }
  }

  // ---------- 复刻 ----------
  getTemplate(id: string, templates: readonly TemplateEntry[]): TemplateEntry | undefined {
    return templates.find((t) => t.id === id);
  }

  async parseRemake(urlText?: string): Promise<void> {
    const raw = (urlText ?? this.state.remake.url).trim();
    const url = urlIn(raw) || raw;
    if (!url) {
      this.setRemake({ error: "粘贴一条帖子链接或分享文案。" });
      return;
    }
    this.setRemake({ url, busy: "parse", error: null, message: null });
    try {
      const post = await parsePost(this.deps, url);
      const usable = Boolean(post.title?.trim() || post.text?.trim() || post.images?.length || post.videoUrl || post.author?.name?.trim());
      this.setRemake({
        post,
        busy: null,
        message: usable ? `解析完成：${post.platform}${post.author?.name ? ` · ${post.author.name}` : ""}${post.images.length ? ` · ${post.images.length} 张图` : ""}` : "只拿到链接基础信息，未解析到正文 / 封面，可继续填写内容描述",
        templateId: this.state.remake.templateId,
      });
    } catch (error) {
      this.setRemake({ busy: null, error: error instanceof Error ? error.message : String(error) });
    }
  }

  setRemakeAudio(patch: Partial<Pick<RemakeState, "voiceover" | "music" | "musicVolume">>): void {
    this.setRemake({ ...patch, error: null, message: null });
    this.syncCurrentRemakeRecord();
  }

  setSubtitleStyle(patch: Partial<RemakeState["subtitleStyle"]>): void {
    this.setRemake({ subtitleStyle: { ...this.state.remake.subtitleStyle, ...patch } });
    this.syncCurrentRemakeRecord();
  }

  updateRemake(form: Partial<RemakeState>): void {
    const patch = { ...form };
    if ("templateId" in form) {
      const t = form.templateId ? this.findTemplateEntry(form.templateId) : undefined;
      if (t && !form.brief && !this.state.remake.brief) patch.brief = `${t.useWhen} ${t.instructions}`;
    }
    this.setRemake({ ...patch, error: null, message: null });
    if (this.state.remake.recordId) this.syncCurrentRemakeRecord();
  }

  private baseTemplates: readonly TemplateEntry[] = [];
  private templates: readonly TemplateEntry[] = [];

  setTemplateCatalog(templates: readonly TemplateEntry[]): void {
    this.baseTemplates = templates;
    this.templates = [...this.state.customTemplates, ...templates];
  }

  listTemplates(): readonly TemplateEntry[] {
    return this.templates;
  }

  private async persistCustomTemplates(): Promise<void> {
    await this.deps.storage.write("custom-templates.json", JSON.stringify(this.state.customTemplates.slice(0, 100))).catch(() => {});
  }

  /** 解析并导入用户模板（支持单个模板、模板数组或导出的模板包），校验必填字段并合并到模板库。 */
  async importTemplates(raw: string): Promise<{ ok: boolean; added: number; error?: string }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(raw ?? ""));
    } catch {
      const error = "模板文件不是有效的 JSON";
      this.showToast(error, "error");
      return { ok: false, added: 0, error };
    }
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { templates?: unknown[] }).templates)
        ? (parsed as { templates: unknown[] }).templates
        : [parsed];
    const baseIds = new Set(this.baseTemplates.map((template) => template.id));
    const custom = [...this.state.customTemplates];
    let added = 0;
    for (const rawItem of list) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const name = String(item.name ?? item.nameEn ?? "").trim();
      const summary = String(item.summary ?? item.summaryEn ?? item.useWhen ?? "").trim();
      if (!name || !summary) continue;
      const rawId = String(item.id ?? name).trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || `custom-template-${Date.now()}`;
      let id = rawId;
      if (baseIds.has(id) || custom.some((tpl) => tpl.id === id && !rawId.startsWith("custom"))) {
        // 导入的是与内置模板同 id 的自定义副本时，避免覆盖内置模板
        if (baseIds.has(rawId) && !custom.some((tpl) => tpl.id === rawId)) id = `${rawId}-custom`;
      }
      let suffix = 2;
      while (custom.some((tpl, index) => tpl.id === id && index !== custom.findIndex((x) => x.id === rawId))) {
        id = `${rawId}-${suffix}`;
        suffix += 1;
      }
      const platform = ["xiaohongshu", "tiktok", "instagram", "generic"].includes(String(item.platform)) ? String(item.platform) : "generic";
      const template: TemplateEntry = {
        id,
        platform,
        name,
        ...(typeof item.nameEn === "string" && item.nameEn.trim() ? { nameEn: item.nameEn.trim() } : {}),
        summary,
        ...(typeof item.summaryEn === "string" && item.summaryEn.trim() ? { summaryEn: item.summaryEn.trim() } : {}),
        useWhen: String(item.useWhen ?? summary).trim(),
        instructions: String(item.instructions ?? summary).trim(),
        output: String(item.output ?? "可编辑图文（图文画布）").trim(),
        previews: Array.isArray(item.previews) ? item.previews.map(String).filter(Boolean).slice(0, 12) : [],
        goals: Array.isArray(item.goals) ? item.goals.map(String).filter(Boolean).slice(0, 20) : [],
        ...(Array.isArray(item.categories) ? { categories: item.categories.map(String).filter(Boolean).slice(0, 12) } : {}),
        ...(typeof item.layout === "string" ? { layout: item.layout } : {}),
        ...(typeof item.palette === "number" ? { palette: item.palette } : {}),
        ...(typeof item.guide === "string" ? { guide: item.guide } : {}),
      };
      const existing = custom.findIndex((tpl) => tpl.id === template.id);
      if (existing >= 0) custom[existing] = template;
      else custom.unshift(template);
      added += 1;
    }
    if (!added) {
      const error = "没有可导入的有效模板（至少需要 name 与 summary）";
      this.showToast(error, "error");
      return { ok: false, added: 0, error };
    }
    const next = custom.slice(0, 100);
    this.set({ customTemplates: next });
    this.templates = [...next, ...this.baseTemplates];
    await this.persistCustomTemplates();
    this.showToast(`已导入 ${added} 个模板，可在模板库中筛选使用`, "success");
    return { ok: true, added };
  }

  async removeCustomTemplate(id: string): Promise<void> {
    const next = this.state.customTemplates.filter((template) => template.id !== id);
    this.set({ customTemplates: next });
    this.templates = [...next, ...this.baseTemplates];
    await this.persistCustomTemplates();
    this.showToast("已删除自定义模板", "info");
  }

  exportTemplatePack(templates: readonly TemplateEntry[]): string {
    return JSON.stringify({ schemaVersion: 1, kind: "viral-template-pack", exportedAt: new Date().toISOString(), templates }, null, 2);
  }

  private findTemplateEntry(id: string): TemplateEntry | undefined {
    return this.templates.find((t) => t.id === id);
  }

  async planRemake(): Promise<void> {
    if (this.state.remake.busy) return;
    let post = this.state.remake.post;
    if (!post) {
      if (this.state.remake.url.trim()) {
        await this.parseRemake();
        post = this.state.remake.post;
        if (!post) return;
      } else if (this.state.remake.brief.trim()) {
        // 没有参考链接时，允许直接按文字 brief / 本地创意生成复刻制作方案。
        const isImages = /图文/.test(this.state.remake.targetPlatform);
        post = {
          url: "",
          platform: "原创 · 无链接",
          kind: isImages ? "images" : "video",
          title: this.state.remake.brief.trim().slice(0, 48),
          text: this.state.remake.brief.trim(),
          images: [],
        };
        this.setRemake({ post });
      } else {
        this.setRemake({ error: "请粘贴一条帖子链接，或先在第 1 步填写你的内容描述，再生成复刻方案。" });
        return;
      }
    }
    const usable = Boolean(
      post.title?.trim() ||
      post.text?.trim() ||
      post.images?.length ||
      post.videoUrl ||
      post.author?.name?.trim() ||
      Object.values(post.stats ?? {}).some((v) => v != null) ||
      post.tags?.length,
    );
    if (!usable) {
      this.setRemake({ error: "原帖解析没有拿到有效内容（标题 / 正文 / 封面 / 视频均为空），已停止生成方案。请换用可访问的完整链接，或直接在第 1 步填写内容描述后生成。" });
      return;
    }
    const r = this.state.remake;
    this.setRemake({ busy: "plan", error: null, message: null });
    try {
      const template = r.templateId ? this.findTemplateEntry(r.templateId) : undefined;
      const previousAutoContinuity = r.plan?.continuity?.trim() ?? "";
      const previousAutoBrief = r.plan?.briefSuggestion?.trim() ?? "";
      const result = await planRemake(this.deps, this.state.models, this.state.settings.textModel, {
        post,
        brief: r.brief,
        targetPlatform: r.targetPlatform,
        language: r.language,
        sound: r.sound,
        continuity: r.continuity,
        template,
      });
      const plan = { ...result.plan };
      if (!plan.instruction || looksLikeRawJson(plan.instruction)) {
        plan.instruction = remakeInstruction({
          url: post.url,
          platform: post.platform,
          brief: r.brief,
          targetPlatform: r.targetPlatform,
          language: r.language,
          sound: r.sound,
          isImages: post.kind === "images",
        });
      }
      if (plan.mediaPrompt && looksLikeRawJson(plan.mediaPrompt)) {
        plan.mediaPrompt = plan.shots?.map((s) => s.visualPrompt).filter(Boolean).slice(0, 3).join("；") || undefined;
      }
      const id = nowId("remake");
      const record: RemakeRemakeRecord = {
        id,
        ts: Date.now(),
        url: post.url,
        platform: post.platform,
        brief: r.brief,
        targetPlatform: r.targetPlatform,
        language: r.language,
        sound: r.sound,
        templateId: r.templateId || undefined,
        post,
        plan,
        assets: r.assets,
      };
      const remakeHistory = [record, ...this.state.remakeHistory].slice(0, 20);
      // AI 推荐的全片连贯性：输入框为空或仍是上一次 AI 推荐值时自动填入；用户手改过则保留用户内容。
      const currentContinuity = r.continuity.trim();
      const autoContinuity = plan.continuity?.trim() ?? "";
      const shouldFillContinuity = Boolean(autoContinuity) && (!currentContinuity || currentContinuity === previousAutoContinuity);
      const autoBrief = plan.briefSuggestion?.trim() ?? "";
      const currentBrief = r.brief.trim();
      const shouldFillBrief = Boolean(autoBrief) && (!currentBrief || currentBrief === previousAutoBrief);
      const filled = [shouldFillBrief ? "我的内容" : "", shouldFillContinuity ? "连贯性设定" : ""].filter(Boolean);
      this.setRemake({
        recordId: id,
        plan,
        busy: null,
        ...(shouldFillBrief ? { brief: autoBrief } : {}),
        ...(shouldFillContinuity ? { continuity: autoContinuity } : {}),
        message: `方案已生成（${result.modelKey}）${filled.length ? `，已带出 AI 推荐的${filled.join("与")}` : ""}`,
      });
      this.set({ remakeHistory });
      await this.persistRemakes();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.setRemake({ busy: null, error: message });
      this.showToast(`复刻方案失败：${message}`, "error");
    }
  }

  editInstruction(instruction: string): void {
    const plan = this.state.remake.plan;
    if (!plan) return;
    this.setRemake({ plan: { ...plan, instruction } });
  }

  /** 取得当前复刻指令（优先用户编辑过的内容，缺失时用当前表单重新拼一份）。 */
  remakeInstructionText(): string {
    const r = this.state.remake;
    const existing = r.plan?.instruction?.trim();
    if (existing) return existing;
    return remakeInstruction({
      url: r.post?.url || r.url,
      platform: r.post?.platform || "原平台",
      brief: r.brief,
      targetPlatform: r.targetPlatform,
      language: r.language,
      sound: r.sound,
      isImages: r.post?.kind === "images",
    });
  }

  /** 把复刻指令直接发送给宿主会话；若会话不可用，则立即用宿主已配置的文本模型执行并展示结果。 */
  /** 把当前解析出的原帖保存到「我的灵感 / 收藏」，供后续复刻或做图文。 */
  async saveRemakeInspiration(): Promise<boolean> {
    const r = this.state.remake;
    const post = r.post;
    if (!post) {
      this.showToast("先解析原帖，再保存到我的灵感", "info");
      return false;
    }
    if (post.url && this.state.favorites.some((f) => f.title === post.url)) {
      this.showToast("这条灵感已经收藏过了", "info");
      return true;
    }
    const fav: FavoriteTopic = {
      id: nowId("fav"),
      t: post.title || r.brief.trim().slice(0, 40) || `${post.platform} 灵感`,
      why: [post.platform, post.author?.name, post.url].filter(Boolean).join(" · "),
      fmt: post.kind === "images" ? "图文" : "视频",
      title: post.url || undefined,
      ts: Date.now(),
    };
    const favorites = [fav, ...this.state.favorites].slice(0, 100);
    this.set({ favorites });
    await this.persistFavorites();
    this.showToast("已保存到我的灵感（收藏）", "success");
    return true;
  }

  /** 首选：把复刻指令直接发送给宿主会话，由宿主 AI 在对话中完成；结果会自动回填插件。 */
  async sendRemakeToAi(cwd = ""): Promise<void> {
    const r = this.state.remake;
    if (r.busy) return;
    const text = this.remakeInstructionText().trim();
    if (!text) {
      this.setRemake({ error: "还没有可交给 AI 的复刻指令，请先生成复刻方案或在第 1 步填写内容。" });
      return;
    }
    this.setRemake({ busy: "ai", error: null, message: null });
    const prompt = `${text}\n\n请直接在对话里完成这项复刻任务；最后如能给出结构化方案，请在回复末尾附一个 JSON 代码块（字段：analysis、keep、swap、shots、instruction、title、mediaPrompt）。`;
    const ok = await this.startHostTask("remake", "复刻同款", prompt, cwd);
    this.setRemake({ busy: null, ...(ok ? { message: "已交给宿主 AI，完成后结果会自动渲染到复刻面板" } : { error: "交给宿主 AI 失败，可改用「插件内生成」在本面板直接完成。" }) });
  }

  /** 可选：不经过宿主对话，直接用宿主已配置的文本模型在插件面板内生成复刻结果。 */
  async generateRemakeLocally(): Promise<void> {
    const r = this.state.remake;
    if (r.busy) return;
    const text = this.remakeInstructionText().trim();
    if (!text) {
      this.setRemake({ error: "还没有复刻指令，请先生成复刻方案或在第 1 步填写内容。" });
      return;
    }
    this.setRemake({ busy: "local", error: null, message: null, aiResult: null });
    try {
      const resolved = resolveTextModel(this.state.models, this.state.settings.textModel);
      const result = await this.deps.ai.complete({
        ...(resolved.modelKey ? { modelKey: resolved.modelKey } : {}),
        prompt: `你是短视频/图文复刻制作助手。请直接按照下面的复刻指令开始工作，输出一份可直接执行的制作方案：参考拆解结论、逐镜头/逐页清单、画面提示词、口播/字幕文案和需要用户确认的事项。不要只复述指令，不要输出空话。\n\n复刻指令：\n${text}`,
        temperature: 0.55,
        maxTokens: 3200,
      });
      this.setRemake({
        busy: null,
        aiResult: result.text,
        message: `已由宿主模型 ${resolved.modelKey ?? result.modelKey} 在插件面板内完成处理`,
      });
      this.showToast("插件内已生成复刻结果，见下方", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.setRemake({ busy: null, error: `插件内生成失败：${message}` });
      this.showToast(`插件内生成失败：${message}`, "error");
    }
  }

  private async startHostTask(kind: HostTaskKind, label: string, prompt: string, cwd = "", meta?: HostTaskState["meta"]): Promise<boolean> {
    const id = nowId("host");
    this.set({
      hostTask: { id, kind, label, status: "queued", text: "", startedAt: Date.now(), meta },
      hostResult: this.state.hostResult?.kind === kind ? null : this.state.hostResult,
      error: null,
    });
    if (!this.deps.sendPrompt) {
      this.set({ hostTask: { id, kind, label, status: "error", text: "", error: "宿主当前不支持把任务直接发送到对话，请使用插件内生成。", startedAt: Date.now(), meta } });
      this.showToast("无法直接发送到宿主会话，请改用插件内生成", "error");
      return false;
    }
    const sent: { ok: boolean; queued?: boolean; error?: string } = await this.deps.sendPrompt(prompt, cwd || undefined).catch((error: unknown) => ({ ok: false, error: error instanceof Error ? error.message : String(error) }));
    if (!sent.ok) {
      this.set({ hostTask: { id, kind, label, status: "error", text: "", error: sent.error || "发送到宿主会话失败", startedAt: Date.now(), meta } });
      this.showToast(`交给宿主 AI 失败：${sent.error || "发送失败"}`, "error");
      return false;
    }
    this.set({ hostTask: { id, kind, label, status: sent.queued ? "queued" : "running", text: "", startedAt: Date.now(), awaitingStart: Boolean(sent.queued), meta } });
    this.showToast(sent.queued ? "已加入宿主 AI 队列，完成后自动渲染到面板" : "已交给宿主 AI，完成后自动渲染到面板", "success");
    return true;
  }

  async sendTopicsToAi(cwd = ""): Promise<boolean> {
    const total = Object.values(this.state.data).reduce((sum, value) => sum + (Array.isArray(value) ? value.length : 0), 0);
    if (!total) {
      this.set({ error: "还没有数据。先点「开始搜集」「示例数据」或导入素材 JSON，再交给 AI 出选题。", activeTab: "T" });
      return false;
    }
    const prompt = `你是社媒选题策划。以下是本次搜集的真实素材摘要与我的定位：\n定位：${this.state.settings.me || "未填写"}\n\n${digest(this.state.data, this.state.settings.form)}\n\n请基于真实数据给出 10 个带依据的选题。只引用摘要里的真实数据，不要编造播放量/点赞/评论。最后在回复末尾输出一个 JSON 代码块：\n\`\`\`json\n{"topics":[{"t":"选题标题","why":"依据，引用具体数据","fmt":"短视频|图文|长文"}]}\n\`\`\`\n在 JSON 前后可以用简短中文总结你的思路。`;
    return this.startHostTask("topics", "选题策划", prompt, cwd);
  }

  async sendMaterialsToAi(cwd = ""): Promise<boolean> {
    const total = Object.values(this.state.data).reduce((sum, value) => sum + (Array.isArray(value) ? value.length : 0), 0);
    if (!total) {
      this.showToast("还没有素材，先搜集或加载示例数据", "info");
      return false;
    }
    const prompt = `你是内容策略分析师。请分析下面这批多平台爆款素材，提炼赛道洞察与可执行建议（不要编造数据）：\n\n${digest(this.state.data, this.state.settings.form)}\n\n最后在回复末尾输出 JSON 代码块：\n\`\`\`json\n{"insights":[{"title":"洞察标题","body":"基于数据的说明与行动建议"}]}\n\`\`\`\n（3-6 条；JSON 前可附简短总结。）`;
    return this.startHostTask("materials", "爆款素材分析", prompt, cwd);
  }

  async sendTemplateToAi(template: TemplateEntry, cwd = ""): Promise<boolean> {
    const guide = (template.guide || template.instructions || "").slice(0, 1800);
    const prompt = `你是资深社媒图文编辑。请严格使用下面的模板规范，生成 6-8 页可编辑图文（中文）：\n模板：${template.name}（${template.nameEn ?? template.id}）\n简介：${template.summary}\n适用：${template.useWhen}\n模板规范摘要：${guide}\n\n最后在回复末尾只输出一个 JSON 代码块：\n\`\`\`json\n{"title":"图文标题","pages":[{"heading":"每页标题","body":"正文说明","bullets":["要点1","要点2"],"imagePrompt":"配图画面提示词","layout":"cover|statement|steps|list|comparison|quote|closing"}]}\n\`\`\`\n第 1 页 layout 用 cover，最后一页用 closing；相邻页不要同一版式；不要编造数据。`;
    return this.startHostTask("template", `模板图文 · ${template.name}`, prompt, cwd, { templateId: template.id, templateName: template.name });
  }

  /** 接收宿主会话事件并累积当前交给宿主 AI 的任务文本。 */
  handleConversationEvent(event: { type: string; message?: { role?: string; text?: string }; delta?: string }): void {
    const task = this.state.hostTask;
    if (!task) return;
    if (event.type === "turn-start") {
      if (task.status === "queued" || task.status === "running") {
        this.set({ hostTask: { ...task, status: "running", awaitingStart: false, text: "" } });
      }
      return;
    }
    if (event.type === "message-added" && event.message?.role === "assistant") {
      if (task.awaitingStart) return;
      const next = String(event.message.text ?? "");
      if (!next) return;
      const text = next.length >= task.text.length ? next : task.text;
      this.set({ hostTask: { ...task, status: "running", text } });
      return;
    }
    if (event.type === "message-updated" && event.delta) {
      if (task.awaitingStart) return;
      if (task.text.endsWith(event.delta)) return;
      this.set({ hostTask: { ...task, status: "running", text: task.text + event.delta } });
      return;
    }
    if (event.type === "turn-end") {
      if (task.status === "running" && !task.awaitingStart) void this.finalizeHostTask();
    }
  }

  clearHostResult(): void {
    this.set({ hostResult: null });
  }

  dismissHostTask(): void {
    this.set({ hostTask: null });
  }

  async finalizeHostTask(): Promise<void> {
    const task = this.state.hostTask;
    if (!task) return;
    const text = task.text.trim();
    if (!text) {
      this.set({ hostTask: { ...task, status: "error", error: "宿主 AI 没有返回内容（可能被中断或会话已切换），可重试或改用插件内生成。" } });
      this.showToast("宿主 AI 没有返回内容，可重试或改用插件内生成", "error");
      return;
    }
    const done = async (patch: Partial<WorkbenchState> = {}) => {
      this.set({ ...patch, hostTask: { ...task, status: "done", text } });
    };
    if (task.kind === "topics") {
      const topics = parseHostTopicsText(text);
      if (topics.length) {
        const history = this.state.history.map((run) => (run.id === this.state.runId ? { ...run, topics } : run));
        await done({ topics, history, activeTab: "T", hostResult: null });
        await this.persistHistory();
        this.showToast(`宿主 AI 已生成 ${topics.length} 个选题并渲染到「选题」面板`, "success");
        return;
      }
      await done({ activeTab: "T", hostResult: { kind: "topics", label: task.label, text, items: parseHostItemsText(text), at: Date.now() } });
      this.showToast("宿主 AI 已返回选题结果，已渲染到「选题」面板", "success");
      return;
    }
    if (task.kind === "materials") {
      const items = parseHostItemsText(text);
      await done({ activeTab: "M", hostResult: { kind: "materials", label: task.label, text, items, at: Date.now() } });
      this.showToast(`宿主 AI 已返回 ${items.length || 1} 条素材洞察，已渲染到「爆款素材」面板`, "success");
      return;
    }
    if (task.kind === "template") {
      const plan = parseCarouselPlan(text);
      if (plan) {
        const template = task.meta?.templateId ? this.findTemplateEntry(task.meta.templateId) : undefined;
        const ratio = template?.platform === "tiktok" ? "9:16" : template?.platform === "instagram" ? "4:5" : "3:4";
        const draft = carouselFromPages(plan.pages, { title: plan.title || task.meta?.templateName || "图文", ratio, template });
        this.openCarousel(draft);
        await this.saveCarousel(draft);
        await done({ hostResult: null });
        this.showToast(`宿主 AI 已生成 ${draft.pages.length} 页图文并打开「图文画布」`, "success");
        void this.autoGenerateCarouselImages();
        return;
      }
      await done({ activeTab: "L", hostResult: { kind: "template", label: task.label, text, items: parseHostItemsText(text), at: Date.now() } });
      this.showToast("宿主 AI 已返回模板结果，已渲染到「模板库」面板", "success");
      return;
    }
    // remake
    const parsed = parseRemakePlan(text);
    const plan = parsed.plan && (parsed.plan.shots?.length || Object.keys(parsed.plan.analysis ?? {}).length)
      ? {
          ...parsed.plan,
          instruction: parsed.plan.instruction && !looksLikeRawJson(parsed.plan.instruction)
            ? parsed.plan.instruction
            : this.remakeInstructionText(),
          mediaPrompt: parsed.plan.mediaPrompt && !looksLikeRawJson(parsed.plan.mediaPrompt) ? parsed.plan.mediaPrompt : undefined,
        }
      : null;
    if (plan) {
      const latest = this.state.remakeHistory[0];
      await done({ activeTab: "R", hostResult: null });
      const autoContinuity = plan.continuity?.trim() ?? "";
      const currentContinuity = this.state.remake.continuity.trim();
      const previousAuto = this.state.remake.plan?.continuity?.trim() ?? "";
      const shouldFillContinuity = Boolean(autoContinuity) && (!currentContinuity || currentContinuity === previousAuto);
      const autoBrief = plan.briefSuggestion?.trim() ?? "";
      const currentBrief = this.state.remake.brief.trim();
      const previousAutoBrief = this.state.remake.plan?.briefSuggestion?.trim() ?? "";
      const shouldFillBrief = Boolean(autoBrief) && (!currentBrief || currentBrief === previousAutoBrief);
      this.updateRemake({
        plan,
        aiResult: text,
        message: `宿主 AI 已完成复刻方案，结果已渲染到复刻面板`,
        error: null,
        ...(shouldFillBrief ? { brief: autoBrief } : {}),
        ...(shouldFillContinuity ? { continuity: autoContinuity } : {}),
      });
      if (latest && latest.url === this.state.remake.url) {
        this.set({ remakeHistory: [{ ...latest, plan }, ...this.state.remakeHistory.slice(1)] });
        void this.persistRemakes();
      }
      this.showToast("宿主 AI 已返回复刻方案并渲染到复刻面板", "success");
      return;
    }
    await done({ activeTab: "R", hostResult: null });
    this.updateRemake({ aiResult: text, message: "宿主 AI 已返回复刻结果，见下方", error: null });
    this.showToast("宿主 AI 已返回复刻结果并渲染到复刻面板", "success");
  }

  async copyRemakeInstruction(): Promise<boolean> {
    return this.copyText(this.remakeInstructionText());
  }

  /** 在系统默认浏览器中打开生成的模板/项目 HTML 文件。 */
  async openHtmlInBrowser(options: { name: string; html: string; cwd?: string }): Promise<boolean> {
    const safe = options.name.replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "") || "preview";
    const dir = options.cwd ? `${options.cwd.replace(/[\\/]+$/, "")}/.viral-topic-distill/previews` : "";
    const path = dir ? `${dir}/${safe}.html` : "";
    if (this.deps.fs && this.deps.shell && path) {
      try {
        await this.deps.fs.createDirectory(dir);
        await this.deps.fs.writeFile(path, decorateExternalHtml(options.html), "utf8");
        await this.deps.shell.openPathWithDefaultApplication(path);
        this.notify("已在外部浏览器打开 HTML 预览");
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.showToast(`打开外部浏览器失败：${message}`, "error");
        return false;
      }
    }
    this.showToast("当前环境未授予 fs.write / shell.open-external-app 权限，或没有可用工作目录，无法在外部浏览器打开预览。请在设置 → 能力 → 插件中重新授权。", "error");
    return false;
  }

  async generateRemakeMedia(kind: "image" | "video", prompt?: string): Promise<void> {
    const r = this.state.remake;
    if (r.busy) return;
    if (!r.post) {
      this.setRemake({ error: "先解析原帖或生成复刻方案。" });
      return;
    }
    const rawPrompt = cleanVisualPrompt(prompt, r.plan?.mediaPrompt, r.plan?.shots?.[0]?.visualPrompt, r.plan?.shots?.map((s) => s.visualPrompt).filter(Boolean).slice(0, 3).join("；"), r.plan?.title, r.brief);
    const basePrompt = rawPrompt && r.continuity.trim() ? `${rawPrompt}\n连贯性设定（全片保持一致）：${r.continuity.trim()}` : rawPrompt;
    if (!basePrompt) {
      this.setRemake({ error: "先生成复刻方案，或填写你的内容描述。" });
      return;
    }
    const token = this.state.runToken;
    this.set({ cancelRequested: false });
    this.setRemake({ busy: kind, error: null, message: null });
    const startedAt = Date.now();
    this.set({ mediaJob: { label: kind === "image" ? "生成封面图" : "生成视频", progress: 0.05, phase: "提交生成任务", startedAt } });
    const cancelled = () => this.state.cancelRequested || token !== this.state.runToken;
    const onProgress = (p: { value: number; phase?: string }) => {
      if (cancelled()) return;
      this.set({ mediaJob: { label: kind === "image" ? "生成封面图" : "生成视频", progress: p.value, phase: p.value >= 0.95 ? "保存生成结果" : (p.phase ?? "模型生成中"), startedAt } });
    };
    try {
      const isImage = kind === "image";
      const option = isImage
        ? this.state.imageOptions.find((o) => o.providerId === this.state.settings.imageProvider) ?? this.state.imageOptions[0]
        : this.state.videoOptions.find((o) => o.providerId === this.state.settings.videoProvider) ?? this.state.videoOptions[0];
      if (!option) {
        throw new Error(isImage ? "宿主里没有可用的图片模型，请先在 Youth 设置里配置。" : "宿主里没有可用的视频模型，请先在 Youth 设置里配置。");
      }
      const aspect = r.targetPlatform === "小红书图文" ? "3:4" : r.targetPlatform === "X" ? "16:9" : "9:16";
      if (isImage) {
        const result = await generateImage(this.deps, {
          prompt: basePrompt,
          options: this.state.imageOptions,
          providerId: option.providerId,
          modelId: option.modelId,
          aspectRatio: option.aspectRatios.includes(aspect) ? aspect : option.aspectRatios[0],
          onProgress,
          shouldCancel: cancelled,
        });
        this.set({ mediaJob: null });
        if (cancelled()) {
          this.setRemake({ busy: null, message: "已取消生成" });
          return;
        }
        this.setRemake({
          busy: null,
          message: "图片已生成",
          assets: [{ kind: "image", url: result.url, blobId: result.blobId, prompt: basePrompt }, ...r.assets],
        });
        this.syncCurrentRemakeRecord();
        this.showToast("封面图已生成", "success");
      } else {
        const result = await generateVideo(this.deps, {
          prompt: basePrompt,
          options: this.state.videoOptions,
          providerId: option.providerId,
          modelId: option.modelId,
          aspectRatio: option.aspectRatios.includes(aspect) ? aspect : option.aspectRatios[0],
          durationSeconds: option.durations[0],
          onProgress,
          shouldCancel: cancelled,
        });
        this.set({ mediaJob: null });
        if (cancelled()) {
          this.setRemake({ busy: null, message: "已取消生成" });
          return;
        }
        this.setRemake({
          busy: null,
          message: "视频已生成",
          assets: [{ kind: "video", url: result.url, blobId: result.blobId, prompt: basePrompt }, ...r.assets],
        });
        this.syncCurrentRemakeRecord();
        this.showToast("视频已生成", "success");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.set({ mediaJob: null });
      if (cancelled()) {
        this.setRemake({ busy: null, message: "已取消生成" });
        return;
      }
      this.setRemake({ busy: null, error: message });
      this.showToast(`生成失败：${message}`, "error");
    }
  }

  async generateShotImage(index: number): Promise<void> {
    const r = this.state.remake;
    const shot = r.plan?.shots[index];
    if (!shot || r.busy) return;
    const token = this.state.runToken;
    this.set({ cancelRequested: false, shotBusy: { ...this.state.shotBusy, [index]: "image" } });
    this.setRemake({ busy: "shots", error: null, message: `正在生成第 ${shot.no} 镜图片…` });
    const startedAt = Date.now();
    this.set({ mediaJob: { label: `生成第 ${shot.no} 镜图片`, progress: 0.05, phase: "提交生成任务", startedAt } });
    const cancelled = () => this.state.cancelRequested || token !== this.state.runToken;
    const clearShotBusy = () => {
      const next = { ...this.state.shotBusy };
      delete next[index];
      this.set({ shotBusy: next });
    };
    try {
      const option = this.state.imageOptions.find((o) => o.providerId === this.state.settings.imageProvider) ?? this.state.imageOptions[0];
      if (!option) throw new Error("宿主里没有可用的图片模型，请先在 Youth 设置里配置。");
      const prompt = r.continuity.trim() ? `${shot.visualPrompt}\n连贯性设定（全片保持一致）：${r.continuity.trim()}` : shot.visualPrompt;
      const result = await generateImage(this.deps, {
        prompt,
        options: this.state.imageOptions,
        providerId: option.providerId,
        modelId: option.modelId,
        aspectRatio: option.aspectRatios.includes("9:16") ? "9:16" : option.aspectRatios[0],
        onProgress: (p) => {
          if (cancelled()) return;
          this.set({ mediaJob: { label: `生成第 ${shot.no} 镜图片`, progress: p.value, phase: p.value >= 0.95 ? "保存生成结果" : (p.phase ?? "模型生成中"), startedAt } });
        },
        shouldCancel: cancelled,
      });
      this.set({ mediaJob: null });
      clearShotBusy();
      if (cancelled()) {
        this.setRemake({ busy: null, message: "已取消生成" });
        return;
      }
      this.setRemake({
        busy: null,
        message: `第 ${shot.no} 镜图片已生成`,
        assets: [{ kind: "image", url: result.url, blobId: result.blobId, prompt: prompt }, ...r.assets],
      });
      this.syncCurrentRemakeRecord();
      this.showToast(`第 ${shot.no} 镜图片已生成`, "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.set({ mediaJob: null });
      clearShotBusy();
      if (cancelled()) {
        this.setRemake({ busy: null, message: "已取消生成" });
        return;
      }
      this.setRemake({ busy: null, error: message });
      this.showToast(`图片生成失败：${message}`, "error");
    }
  }

  /** 导入 SRT 字幕并同步到镜头（没有镜头时自动创建）。 */
  applySrt(text: string): { ok: boolean; count: number; error?: string } {
    const plan = this.state.remake.plan;
    if (!plan) {
      this.setRemake({ error: "先生成复刻方案，再导入 SRT 字幕。" });
      return { ok: false, count: 0, error: "请先生成复刻方案" };
    }
    const { shots, count } = applySrtToShots(plan, text);
    if (!count) {
      this.setRemake({ error: "没有在 SRT 中解析到有效字幕条目。" });
      return { ok: false, count: 0, error: "没有解析到有效字幕" };
    }
    const next = { ...plan, shots };
    this.setRemake({ plan: next, error: null, message: `已导入 ${count} 条字幕并同步到镜头` });
    const latest = this.state.remakeHistory[0];
    if (latest && latest.url === this.state.remake.url) {
      this.set({ remakeHistory: [{ ...latest, plan: next }, ...this.state.remakeHistory.slice(1)] });
      void this.persistRemakes();
    }
    this.showToast(`已导入 ${count} 条 SRT 字幕`, "success");
    return { ok: true, count };
  }

  updateShot(index: number, patch: Partial<RemakeShot>): void {
    const plan = this.state.remake.plan;
    if (!plan) return;
    const shots = (plan.shots ?? []).map((shot, i) => (i === index ? { ...shot, ...patch } : shot));
    this.setRemake({ plan: { ...plan, shots } });
    const latest = this.state.remakeHistory[0];
    if (latest && latest.url === this.state.remake.url) {
      this.set({ remakeHistory: [{ ...latest, plan: { ...plan, shots } }, ...this.state.remakeHistory.slice(1)] });
      void this.persistRemakes();
    }
  }

  async generateShotVideo(index: number): Promise<void> {
    const r = this.state.remake;
    const shot = r.plan?.shots?.[index];
    if (!shot || r.busy) return;
    const prompt = [shot.visualPrompt, shot.camera ? `Camera: ${shot.camera}` : "", shot.dialogue ? `Dialogue: ${shot.dialogue}` : "", shot.sound ? `Sound: ${shot.sound}` : ""]
      .filter(Boolean)
      .join("\n");
    this.set({ shotBusy: { ...this.state.shotBusy, [index]: "video" } });
    try {
      await this.generateRemakeMedia("video", prompt);
      // 给刚生成的视频打上镜头标记，供时间线和导出使用。
      if (!this.state.cancelRequested) {
        const assets = this.state.remake.assets;
        if (assets.length) this.setRemake({ assets: assets.map((a, i) => (i === 0 ? { ...a, shot: shot.no } : a)) });
        this.syncCurrentRemakeRecord();
      }
    } finally {
      const next = { ...this.state.shotBusy };
      delete next[index];
      this.set({ shotBusy: next });
    }
  }

  async generateAllShots(kind: "image" | "video"): Promise<void> {
    const r = this.state.remake;
    const shots = r.plan?.shots ?? [];
    if (!shots.length || r.busy) return;
    this.set({ cancelRequested: false });
    for (let i = 0; i < shots.length; i += 1) {
      if (this.state.cancelRequested) break;
      const shot = shots[i]!;
      const existing = this.state.remake.assets.find((a) => a.kind === kind && a.shot === shot.no);
      if (existing) continue;
      this.setRemake({ error: null, message: `生成第 ${shot.no} 镜${kind === "image" ? "图片" : "视频"}（${i + 1}/${shots.length}）…` });
      try {
        if (kind === "image") {
          await this.generateShotImage(i);
          const assets = this.state.remake.assets;
          if (assets.length) this.setRemake({ assets: assets.map((a, idx) => (idx === 0 ? { ...a, shot: shot.no } : a)) });
        } else {
          this.set({ shotBusy: { ...this.state.shotBusy, [i]: "video" } });
          try {
            await this.generateRemakeMedia("video", shot.visualPrompt);
            if (!this.state.cancelRequested) {
              const assets = this.state.remake.assets;
              if (assets.length) this.setRemake({ assets: assets.map((a, idx) => (idx === 0 ? { ...a, shot: shot.no } : a)) });
            }
          } finally {
            const next = { ...this.state.shotBusy };
            delete next[i];
            this.set({ shotBusy: next });
          }
        }
      } catch (error) {
        if (this.state.cancelRequested) break;
        this.setRemake({ busy: null, error: error instanceof Error ? error.message : String(error) });
        return;
      }
      if (this.state.cancelRequested) break;
      if (this.state.remake.error) {
        this.setRemake({ busy: null });
        return;
      }
    }
    this.setRemake({ busy: null, message: this.state.cancelRequested ? "已取消批量生成" : `已生成全部 ${shots.length} 镜头${kind === "image" ? "图片" : "视频"}` });
    this.set({ cancelRequested: false });
    this.syncCurrentRemakeRecord();
  }

  async generateAllCarouselImages(): Promise<void> {
    const doc = this.state.carousel;
    if (!doc || this.state.carouselBusy === "image") return;
    const token = this.state.runToken;
    this.set({ cancelRequested: false, carouselBusy: "image", error: null });
    const missing = doc.pages.map((page, i) => ({ page, i })).filter(({ page }) => page.blocks.some((b) => b.type === "image" && !b.src));
    const targets = missing.length ? missing : doc.pages.map((page, i) => ({ page, i }));
    for (const { i } of targets) {
      if (this.state.cancelRequested || token !== this.state.runToken) break;
      await this.generateCarouselPageImage(i);
      if (this.state.error) break;
    }
    if (token === this.state.runToken) this.set({ carouselBusy: null, cancelRequested: false });
  }

  async ffmpegExport(cwd: string, plan: RemakePlan, assets: RemakeState["assets"], audio: { voiceover: RemakeState["voiceover"]; music: RemakeState["music"]; musicVolume: number }, width: number, height: number): Promise<{ blob: Blob; filename: string }> {
    return exportWithFfmpeg(this.deps, { cwd, title: plan.title || this.state.remake.post?.title || "复刻成片", plan, assets, audio, width, height });
  }

  autoTimeShots(): void {
    const plan = this.state.remake.plan;
    if (!plan) return;
    const shots = (plan.shots ?? []).map((shot) => {
      const text = (shot.dialogue || shot.subtitle || "").trim();
      if (!text) return { ...shot, seconds: shot.seconds ?? 3 };
      const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
      const words = (text.replace(/[\u4e00-\u9fff]/g, " ").match(/[A-Za-z0-9']+/g) ?? []).length;
      const seconds = Math.min(20, Math.max(2, Math.ceil(cjk / 4 + words / 2.6 + 0.6)));
      return { ...shot, seconds };
    });
    this.setRemake({ plan: { ...plan, shots }, message: "已按台词长度自动分配镜头时长" });
    this.persistRemakePlan({ ...plan, shots });
  }

  /** 把工具/流水线生成的媒体直接挂到对应的 UI 区域，保证宿主对话中的结果能在面板内看到。 */
  async attachGeneratedMedia(
    asset: { kind: "image" | "video"; url: string; blobId?: string; prompt: string },
    options: { target?: "remake" | "cover"; topicIndex?: number; shot?: number; ratio?: string } = {},
  ): Promise<void> {
    const target = options.target ?? (asset.kind === "video" ? "remake" : "remake");
    if (target === "cover" && options.topicIndex !== undefined) {
      const list = this.state.covers[options.topicIndex] ?? [];
      this.set({ covers: { ...this.state.covers, [options.topicIndex]: [{ url: asset.url, ratio: options.ratio ?? "3:4", blobId: asset.blobId }, ...list] } });
      this.set({ activeTab: "T" });
      return;
    }
    const existing = this.state.remake.assets;
    const nextAsset = { ...asset, ...(options.shot !== undefined ? { shot: options.shot } : {}) };
    this.setRemake({ assets: [nextAsset, ...existing] });
    this.set({ activeTab: "R" });
    this.syncCurrentRemakeRecord();
  }

  /** 记录最近一次交付目录，供面板显示与用户定位文件。 */
  recordDelivery(delivery: { dir: string; files: string[]; at?: number }): void {
    this.set({ lastDelivery: { dir: delivery.dir, files: delivery.files, at: delivery.at ?? Date.now() } });
  }

  // ---------- 图文画布 / 轮播 ----------
  openCarousel(doc: CarouselDoc): void {
    this.set({ carousel: doc });
  }

  async saveCarousel(doc: CarouselDoc): Promise<void> {
    const next = { ...doc, updatedAt: Date.now() };
    const library = [next, ...this.state.carouselLibrary.filter((item) => item.id !== next.id)].slice(0, 30);
    this.set({ carousel: next, lastCarousel: next, carouselLibrary: library });
    await Promise.all([
      this.deps.storage.write("last-carousel.json", JSON.stringify(next)).catch(() => {}),
      this.deps.storage.write("carousels.json", JSON.stringify(library)).catch(() => {}),
    ]);
  }

  openCarouselById(id: string): void {
    const doc = this.state.carouselLibrary.find((item) => item.id === id) ?? (this.state.lastCarousel?.id === id ? this.state.lastCarousel : null);
    if (doc) this.set({ carousel: doc });
  }

  async duplicateCarousel(id: string): Promise<void> {
    const source = this.state.carouselLibrary.find((item) => item.id === id);
    if (!source) return;
    const copy: CarouselDoc = {
      ...JSON.parse(JSON.stringify(source)) as CarouselDoc,
      id: nowId("doc"),
      title: `${source.title} 副本`,
      updatedAt: Date.now(),
    };
    const library = [copy, ...this.state.carouselLibrary].slice(0, 30);
    this.set({ carouselLibrary: library, carousel: copy, lastCarousel: copy });
    await Promise.all([
      this.deps.storage.write("carousels.json", JSON.stringify(library)).catch(() => {}),
      this.deps.storage.write("last-carousel.json", JSON.stringify(copy)).catch(() => {}),
    ]);
    this.notify(`已复制项目：${copy.title}`);
  }

  async deleteCarouselFromLibrary(id: string): Promise<void> {
    const library = this.state.carouselLibrary.filter((item) => item.id !== id);
    const last = this.state.lastCarousel?.id === id ? null : this.state.lastCarousel;
    this.set({ carouselLibrary: library, lastCarousel: last, ...(this.state.carousel?.id === id ? { carousel: null } : {}) });
    await this.deps.storage.write("carousels.json", JSON.stringify(library)).catch(() => {});
    await this.deps.storage.write("last-carousel.json", JSON.stringify(last)).catch(() => {});
  }

  private videoPreviewCache = new Map<string, string>();

  /**
   * 原帖视频预览兜底：直接 <video src> 因热链/跨域失败时，经宿主主进程把视频字节取回并转成 Blob URL 本地播放。
   * 受宿主网络响应 32MB 上限约束，失败返回错误原因（调用方提示改用原平台打开）。
   */
  async loadVideoPreview(url: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
    if (!url) return { ok: false, error: "没有可预览的视频地址" };
    const cached = this.videoPreviewCache.get(url);
    if (cached) return { ok: true, url: cached };
    try {
      const res = await this.deps.fetchText(url, {
        headers: {
          Accept: "video/mp4,video/*;q=0.9,*/*;q=0.8",
          "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        },
        responseType: "base64",
        timeoutMs: 90_000,
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const clean = res.body.replace(/\s+/g, "");
      if (!clean) return { ok: false, error: "返回内容为空" };
      const binary = atob(clean);
      if (binary.length < 1024) return { ok: false, error: "返回的不是视频文件" };
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
      this.videoPreviewCache.set(url, blobUrl);
      return { ok: true, url: blobUrl };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  private cancelWaiters = new Set<() => void>();

  /** 与 cancelBatch 竞速：取消时立即结束等待，避免模板/画布按钮卡在「生成中」。 */
  private raceCancel<T>(promise: Promise<T>): Promise<T | null> {
    return new Promise<T | null>((resolve, reject) => {
      let settled = false;
      const cancel = () => {
        if (settled) return;
        settled = true;
        this.cancelWaiters.delete(cancel);
        resolve(null);
      };
      this.cancelWaiters.add(cancel);
      promise.then(
        (value) => {
          if (settled) return;
          settled = true;
          this.cancelWaiters.delete(cancel);
          resolve(value);
        },
        (error) => {
          if (settled) return;
          settled = true;
          this.cancelWaiters.delete(cancel);
          reject(error);
        },
      );
    });
  }

  cancelBatch(): void {
    for (const cancel of [...this.cancelWaiters]) cancel();
    this.cancelWaiters.clear();
    const remake = this.state.remake;
    this.set({
      cancelRequested: true,
      runToken: this.state.runToken + 1,
      carouselBusy: null,
      carouselPlanStartedAt: null,
      carouselPageJobs: {},
      carouselPageBusy: {},
      mediaJob: null,
      ...(remake.busy ? { remake: { ...remake, busy: null, message: "已取消生成" } } : {}),
    });
    this.notify("已取消生成任务");
  }

  closeCarousel(): void {
    this.set({ carousel: null, carouselBusy: null, carouselPageBusy: {} });
  }

  private fallbackPlanFromSource(source: { title: string; topic?: Topic; plan?: RemakePlan }): ReturnType<typeof carouselPlanFromTopic> {
    if (source.plan) return carouselPlanFromRemake(source.plan, source.title);
    if (source.topic) return carouselPlanFromTopic(source.topic, this.state.data);
    return [
      { heading: source.title, body: "点击编辑这段引言", layout: "cover" },
      { heading: "核心观点", body: "把最重要的结论放在这里", layout: "statement" },
      { heading: "要点清单", bullets: ["要点一", "要点二", "要点三"], layout: "list" },
      { heading: "下一步", body: "告诉读者接下来做什么", layout: "closing" },
    ];
  }

  async createCarousel(input: {
    title: string;
    topic?: Topic;
    plan?: RemakePlan;
    template?: TemplateEntry;
    ratio?: CarouselDoc["ratio"];
    sourceText?: string;
    useAi?: boolean;
    pageCount?: number;
    style?: string;
    post?: RemakePost;
  }): Promise<void> {
    const ratio = input.ratio ?? ratioFromPlatform(input.template?.platform === "xiaohongshu" ? "小红书" : input.template?.platform === "tiktok" ? "TikTok" : "小红书");
    const dataDigest = input.topic ? digest(this.state.data, this.state.settings.form) : "";
    const baseSource = input.sourceText ?? [
      input.topic ? `${input.topic.t}\n依据：${input.topic.why}` : "",
      input.plan?.instruction ?? "",
      dataDigest ? `本次搜集素材摘要：\n${dataDigest}` : "",
    ].filter(Boolean).join("\n\n");
    const fallbackDoc = carouselFromPages(this.fallbackPlanFromSource({ title: input.title, topic: input.topic, plan: input.plan }), { title: input.title, ratio, template: input.template });
    const referenceImages = Array.from(new Set((input.post?.images ?? []).map((image) => image.url).filter((url): url is string => Boolean(url)))).slice(0, 9);
    if (referenceImages.length) fallbackDoc.referenceImages = referenceImages;
    if (input.useAi === false) {
      this.openCarousel(fallbackDoc);
      await this.saveCarousel(fallbackDoc);
      await this.autoGenerateCarouselImages();
      this.showToast(`已打开图文画布，共 ${fallbackDoc.pages.length} 页草稿；可拖拽改版、AI 修改并导出`, "success");
      return;
    }
    // 先立即打开可编辑草稿，避免点击后等待模型生成造成“没有反应/卡顿”；AI 结果返回且用户未改动时再无缝替换为完整内容。
    const provisionalRaw = JSON.stringify(fallbackDoc.pages);
    const token = this.state.runToken;
    this.set({ cancelRequested: false, carouselBusy: "plan", error: null, carouselPlanStartedAt: Date.now() });
    this.openCarousel(fallbackDoc);
    let doc: CarouselDoc | null = null;
    const resolved = resolveTextModel(this.state.models, this.state.settings.textModel);
    try {
      const result = await this.raceCancel(
        this.deps.ai.complete({
          ...(resolved.modelKey ? { modelKey: resolved.modelKey } : {}),
          prompt: carouselPrompt({ title: input.title, source: baseSource, template: input.template, language: "中文", style: input.style, profile: this.state.settings.me, pageCount: input.pageCount ?? 8 }),
          temperature: 0.65,
          maxTokens: 4200,
        }),
      );
      if (!result || token !== this.state.runToken || this.state.cancelRequested) {
        this.showToast("已取消生成，保留当前草稿", "info");
        return;
      }
      const plan = parseCarouselPlan(result.text);
      if (plan) {
        doc = { ...carouselFromPages(plan.pages, { title: plan.title || input.title, ratio, template: input.template }), id: fallbackDoc.id, ...(referenceImages.length ? { referenceImages } : {}) };
      } else {
        this.showToast("模型返回不是有效图文 JSON，已保留内置高质量模板草稿（可直接编辑）", "info");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.showToast(`AI 生成图文失败，已保留内置草稿：${message}`, "info");
    } finally {
      if (token === this.state.runToken) this.set({ carouselBusy: null, carouselPlanStartedAt: null, cancelRequested: false });
    }
    const current = this.state.carousel;
    if (doc && current?.id === fallbackDoc.id && JSON.stringify(current.pages) === provisionalRaw) {
      await this.saveCarousel(doc);
      await this.autoGenerateCarouselImages();
    } else if (doc) {
      this.showToast("AI 结果已生成，但你已开始编辑当前草稿，已保留你的修改", "info");
    } else if (current?.id === fallbackDoc.id) {
      this.saveCarousel(current).catch(() => {});
    }
  }

  async createCarouselFromTopic(topicIndex: number, useAiOrOptions: boolean | { useAi?: boolean; pageCount?: number; style?: string } = true): Promise<void> {
    const topic = this.state.topics[topicIndex];
    if (!topic) return;
    const options = typeof useAiOrOptions === "boolean" ? { useAi: useAiOrOptions } : useAiOrOptions;
    await this.createCarousel({
      title: topic.t,
      topic,
      ratio: "3:4",
      useAi: options.useAi !== false,
      pageCount: options.pageCount,
      style: options.style,
      sourceText: `${topic.t}\n依据：${topic.why}\n\n本次搜集素材摘要：\n${digest(this.state.data, this.state.settings.form)}`,
    });
  }

  async createCarouselFromFavorite(favoriteId: string, options: { useAi?: boolean; pageCount?: number; style?: string } = {}): Promise<void> {
    const fav = this.state.favorites.find((f) => f.id === favoriteId);
    if (!fav) return;
    await this.createCarousel({
      title: fav.t,
      topic: { t: fav.t, why: fav.why, fmt: fav.fmt },
      ratio: "3:4",
      useAi: options.useAi !== false,
      pageCount: options.pageCount ?? 8,
      style: options.style ?? "xhs",
      sourceText: `${fav.t}\n依据：${fav.why}\n来源：${fav.title ?? ""}`,
    });
  }

  async createCarouselFromRemake(useAi = true): Promise<void> {
    const plan = this.state.remake.plan;
    if (!plan) {
      this.setRemake({ error: "先生成复刻方案，再生成图文。" });
      return;
    }
    const template = this.state.remake.templateId ? this.findTemplateEntry(this.state.remake.templateId) : undefined;
    const title = plan.title || this.state.remake.post?.title || "复刻图文";
    await this.createCarousel({ title, plan, template, ratio: ratioFromPlatform(this.state.remake.targetPlatform), sourceText: plan.instruction ?? "", useAi, post: this.state.remake.post ?? undefined });
  }

  async createCarouselFromTemplate(template: TemplateEntry, useAi = false): Promise<void> {
    await this.createCarousel({ title: template.name, template, ratio: template.platform === "tiktok" ? "9:16" : template.platform === "instagram" ? "4:5" : "3:4", sourceText: `${template.summary}\n${template.useWhen}\n${template.instructions}`, useAi });
  }

  private parseAiJson(raw: string): unknown | null {
    const text = String(raw ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }

  private hasImageModel(): boolean {
    return this.state.imageOptions.length > 0;
  }

  /** 为当前画布中「有提示词但还没有真实图片」的图片块自动调用宿主图片模型生成。 */
  private async autoGenerateCarouselImages(): Promise<void> {
    const doc = this.state.carousel;
    if (!doc || this.state.carouselBusy === "image") return;
    const missing = doc.pages.filter((page) => page.blocks.some((b) => b.type === "image" && !b.src && (b.prompt || "").trim()));
    if (!missing.length) return;
    if (!this.hasImageModel()) {
      this.showToast("宿主里没有可用的图片模型，已保留图片占位与提示词；配置图片模型后可在画布里一键生成。", "info");
      return;
    }
    const token = this.state.runToken;
    this.set({ cancelRequested: false, carouselBusy: "image", error: null });
    let generated = 0;
    try {
      for (let i = 0; i < doc.pages.length; i += 1) {
        if (this.state.cancelRequested || token !== this.state.runToken) break;
        const latest = this.state.carousel;
        const page = latest?.pages[i];
        if (!page) continue;
        const target = page.blocks.find((b) => b.type === "image" && !b.src && (b.prompt || "").trim());
        if (!target) continue;
        await this.generateCarouselPageImage(i, target.type === "image" ? target.prompt : undefined, target.id);
        if (this.state.error) break;
        generated += 1;
      }
    } finally {
      if (token === this.state.runToken) this.set({ carouselBusy: null, cancelRequested: false });
    }
    if (generated && !this.state.cancelRequested) this.showToast(`已自动生成 ${generated} 张真实配图，可在画布中逐页调整`, "success");
  }

  private newImageBlockForPage(doc: CarouselDoc, pageIndex: number, prompt: string): import("../../../domain/carousel").ImageBlock {
    const page = doc.pages[pageIndex]!;
    const pad = Math.round(doc.width * 0.066);
    const existingImages = page.blocks.filter((b) => b.type === "image");
    const top = Math.round(doc.height * 0.58);
    const bottomLimit = doc.height - pad - 56;
    const height = Math.max(140, Math.min(Math.round(doc.height * 0.26), bottomLimit - top));
    return {
      id: `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type: "image",
      x: pad,
      y: existingImages.length ? Math.min(bottomLimit - height, Math.max(top, Math.max(...existingImages.map((b) => b.y + b.height)) + 16)) : top,
      width: doc.width - pad * 2,
      height,
      src: "",
      fit: "cover",
      radius: 20,
      prompt,
    };
  }

  private async completeForCarousel(prompt: string, maxTokens = 1400): Promise<string> {
    const resolved = resolveTextModel(this.state.models, this.state.settings.textModel);
    const result = await this.deps.ai.complete({
      ...(resolved.modelKey ? { modelKey: resolved.modelKey } : {}),
      prompt,
      temperature: 0.45,
      maxTokens,
    });
    return result.text;
  }

  async aiEditCarouselBlock(pageIndex: number, blockId: string, instruction: string): Promise<{ ok: boolean; error?: string }> {
    const doc = this.state.carousel;
    const page = doc?.pages[pageIndex];
    const block = page?.blocks.find((b) => b.id === blockId);
    if (!doc || !page || !block) return { ok: false, error: "找不到要修改的元素，请重新选择。" };
    const need = instruction.trim();
    if (!need) return { ok: false, error: "请先写想怎么改这个元素。" };
    const wantsImage = /(插入|添加|加|放|配|补).{0,4}(图片|配图|图)|插图|来张图|换.{0,3}图|重新生成.{0,3}图/.test(need);
    if (block.type === "text" && wantsImage) {
      const promptText = `${doc.title} · ${block.text.slice(0, 40)} · ${need}`;
      const newBlock = this.newImageBlockForPage(doc, pageIndex, promptText);
      const pages0 = doc.pages.map((p, pi) => (pi === pageIndex ? { ...p, blocks: [...p.blocks, newBlock] } : p));
      await this.saveCarousel({ ...doc, pages: pages0 });
      if (this.hasImageModel()) {
        await this.generateCarouselPageImage(pageIndex, promptText, newBlock.id);
        this.showToast("已插入图片并用宿主图片模型生成真实配图", "success");
      } else {
        this.showToast("已插入图片占位；宿主未配置图片模型，配置后可生成真实图片", "info");
      }
      return { ok: true };
    }
    const allowed = block.type === "text"
      ? ["text", "fontSize", "fontWeight", "fontFamily", "color", "align", "lineHeight", "letterSpacing", "background", "radius", "padding", "opacity", "x", "y", "width", "height"]
      : ["prompt", "alt", "fit", "focalX", "focalY", "zoom", "filter", "radius", "opacity", "x", "y", "width", "height"];
    const prompt = `你是资深社媒视觉设计师与文案编辑，请对图文画布中的一个元素做精确修改。
页面主题：${doc.title}；画幅：${doc.width}×${doc.height}；当前页码：${pageIndex + 1}
页面背景：${page.background}
选中元素 JSON：
${JSON.stringify(block)}
用户修改要求：${need}
设计准则：排版与配色克制、有编辑设计感，避免廉价 AI 模板味；保持与同页其他元素协调；文字精炼，标题有冲击力但不冗长。
只输出 JSON patch（只包含需要修改的字段，不要改 id/type，不要解释）：
可修改字段：${allowed.join("、")}
例如文字：{"text":"...","fontSize":64,"fontWeight":900,"color":"#..."}；图片：{"prompt":"...","filter":"grayscale(1)"}`;
    try {
      const text = await this.completeForCarousel(prompt, 1200);
      const parsed = this.parseAiJson(text) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== "object") return { ok: false, error: "模型没有返回可用的 JSON 修改。" };
      const patch: Record<string, unknown> = {};
      for (const key of allowed) {
        if (!(key in parsed)) continue;
        const value = parsed[key];
        if (value === undefined || value === null) continue;
        if (["x", "y", "width", "height", "fontSize", "fontWeight", "radius", "padding", "opacity", "zoom", "focalX", "focalY", "lineHeight", "letterSpacing"].includes(key)) {
          const num = Number(value);
          if (!Number.isFinite(num)) continue;
          if (key === "opacity") patch[key] = Math.min(1, Math.max(0.05, num));
          else if (key === "zoom") patch[key] = Math.min(3, Math.max(1, num));
          else if (key === "focalX" || key === "focalY") patch[key] = Math.min(1, Math.max(0, num));
          else if (key === "width" || key === "height" || key === "x" || key === "y") patch[key] = Math.round(Math.max(0, num));
          else patch[key] = num;
        } else if (typeof value === "string" || typeof value === "boolean") {
          patch[key] = value;
        }
      }
      if (!Object.keys(patch).length) return { ok: false, error: "模型返回的修改没有命中可修改字段，请换一种说法。" };
      const latest = this.state.carousel;
      if (!latest) return { ok: false, error: "画布已关闭。" };
      const pages = latest.pages.map((p, pi) => (pi === pageIndex ? { ...p, blocks: p.blocks.map((b) => (b.id === blockId ? ({ ...b, ...patch } as typeof b) : b)) } : p));
      await this.saveCarousel({ ...latest, pages });
      const shouldGenerateImage = block.type === "image" && (Boolean(patch.prompt) || wantsImage);
      if (shouldGenerateImage) {
        const promptText = String(patch.prompt ?? block.prompt ?? `${doc.title} ${need}`);
        if (this.hasImageModel()) {
          await this.generateCarouselPageImage(pageIndex, promptText, blockId);
          this.showToast("宿主 AI 已改写图片描述并生成真实配图", "success");
        } else {
          this.showToast("已修改图片提示词；宿主未配置图片模型，暂无法生成真实图片", "info");
        }
      } else {
        this.showToast("宿主 AI 已按你的要求修改该元素", "success");
      }
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.showToast(`AI 修改失败：${message}`, "error");
      return { ok: false, error: message };
    }
  }

  async aiEditCarouselPage(pageIndex: number, instruction: string): Promise<{ ok: boolean; error?: string }> {
    const doc = this.state.carousel;
    const page = doc?.pages[pageIndex];
    if (!doc || !page) return { ok: false, error: "找不到当前页面。" };
    const need = instruction.trim();
    if (!need) return { ok: false, error: "请先写想让 AI 怎么改这一页。" };
    const prompt = `你是资深社媒视觉设计师，请重新设计这一页图文画布的内容与排版。
主题：${doc.title}；画幅：${doc.width}×${doc.height}；页码：${pageIndex + 1}
当前页面 JSON：
${JSON.stringify({ background: page.background, blocks: page.blocks })}
用户修改要求：${need}
要求：排版有编辑设计感、层次清晰、配色克制高级；文字适配手机阅读；文字与图片分别保持可编辑；不要编造数据。
重要：需要配图/插入图片时，必须输出 type="image" 的图片元素并给出具体画面 prompt，不要用文字块描述图片；图片的真实生成由插件调用宿主图片模型完成，所以 image 元素不要编造 src。
只输出完整页面 JSON（不要解释）：{"background":"#hex","blocks":[{"id":"保留或新 id","type":"text","x":0,"y":0,"width":900,"height":120,"text":"...","fontSize":52,"fontWeight":800,"fontFamily":"system","color":"#111","align":"left","lineHeight":1.3},{"id":"img-1","type":"image","x":0,"y":320,"width":900,"height":420,"prompt":"画面提示词"}]}`;
    try {
      const text = await this.completeForCarousel(prompt, 2400);
      const parsed = this.parseAiJson(text) as { background?: unknown; blocks?: unknown } | null;
      if (!parsed || !Array.isArray(parsed.blocks) || !parsed.blocks.length) return { ok: false, error: "模型没有返回有效的页面 JSON。" };
      const blocks: Array<import("../../../domain/carousel").CarouselBlock> = parsed.blocks
        .filter((b): b is Record<string, unknown> => Boolean(b) && typeof b === "object")
        .slice(0, 30)
        .map((b) => {
          const type = b.type === "image" ? "image" : "text";
          const baseBlock = {
            id: typeof b.id === "string" && b.id ? b.id : `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            type,
            x: Math.max(0, Math.round(Number(b.x) || 0)),
            y: Math.max(0, Math.round(Number(b.y) || 0)),
            width: Math.max(40, Math.round(Number(b.width) || 400)),
            height: Math.max(24, Math.round(Number(b.height) || 80)),
            opacity: b.opacity != null ? Math.min(1, Math.max(0.05, Number(b.opacity))) : undefined,
            radius: b.radius != null ? Math.max(0, Number(b.radius)) : undefined,
          };
          if (type === "image") {
            return { ...baseBlock, type: "image" as const, src: "", fit: b.fit === "contain" ? "contain" as const : "cover" as const, prompt: b.prompt != null ? String(b.prompt) : undefined, focalX: b.focalX != null ? Number(b.focalX) : undefined, focalY: b.focalY != null ? Number(b.focalY) : undefined, zoom: b.zoom != null ? Math.min(3, Math.max(1, Number(b.zoom))) : undefined, filter: b.filter != null ? String(b.filter) : undefined };
          }
          return {
            ...baseBlock,
            type: "text" as const,
            text: String(b.text ?? ""),
            fontSize: Math.max(12, Number(b.fontSize) || 32),
            fontWeight: Number(b.fontWeight) || 600,
            fontFamily: String(b.fontFamily ?? "system"),
            color: String(b.color ?? "#11141a"),
            align: b.align === "center" ? "center" as const : b.align === "right" ? "right" as const : "left" as const,
            lineHeight: Math.max(0.9, Number(b.lineHeight) || 1.35),
            background: b.background != null ? String(b.background) : undefined,
            padding: b.padding != null ? Math.max(0, Number(b.padding)) : undefined,
          };
        });
      const latest = this.state.carousel;
      if (!latest) return { ok: false, error: "画布已关闭。" };
      const background = typeof parsed.background === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(parsed.background) ? parsed.background : page.background;
      const wantsImage = /(插入|添加|加|放|配|补).{0,4}(图片|配图|图)|插图|来张图|换.{0,3}图/.test(need);
      if (wantsImage && !blocks.some((b) => b.type === "image")) {
        const headingBlock = blocks.find((b): b is import("../../../domain/carousel").TextBlock => b.type === "text");
        const heading = String(headingBlock?.text ?? doc.title);
        const inserted = this.newImageBlockForPage({ ...latest, pages: latest.pages.map((p, pi) => (pi === pageIndex ? { ...p, blocks } : p)) }, pageIndex, `${doc.title} · ${heading} · ${need}`);
        blocks.push(inserted);
      }
      for (const b of blocks) {
        if (b.type === "image" && !(b.prompt || "").trim()) b.prompt = `${doc.title} · 页面配图`;
      }
      const pages = latest.pages.map((p, pi) => (pi === pageIndex ? { ...p, background, blocks } : p));
      await this.saveCarousel({ ...latest, pages });
      const imageBlocks = blocks.filter((b): b is import("../../../domain/carousel").ImageBlock => b.type === "image");
      if (imageBlocks.length && this.hasImageModel()) {
        let made = 0;
        for (const img of imageBlocks) {
          if (this.state.cancelRequested) break;
          await this.generateCarouselPageImage(pageIndex, img.prompt, img.id);
          if (this.state.error) break;
          made += 1;
        }
        this.showToast(made ? `宿主 AI 已重排当前页，并生成 ${made} 张真实配图` : "宿主 AI 已重排当前页", made ? "success" : "info");
      } else if (imageBlocks.length) {
        this.showToast("页面已重排并插入图片位；宿主未配置图片模型，暂无法生成真实图片", "info");
      } else {
        this.showToast("宿主 AI 已重排当前页", "success");
      }
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.showToast(`AI 修改页面失败：${message}`, "error");
      return { ok: false, error: message };
    }
  }

  updateCarouselBlock(pageIndex: number, blockId: string, patch: Partial<import("../../../domain/carousel").CarouselBlock>): void {
    const doc = this.state.carousel;
    if (!doc) return;
    const pages = doc.pages.map((page, pi) =>
      pi === pageIndex ? { ...page, blocks: page.blocks.map((block) => (block.id === blockId ? ({ ...block, ...patch } as typeof block) : block)) } : page,
    );
    this.set({ carousel: { ...doc, pages, updatedAt: Date.now() } });
  }

  async generateCarouselPageImage(pageIndex: number, prompt?: string, targetBlockId?: string): Promise<void> {
    const doc = this.state.carousel;
    const page = doc?.pages[pageIndex];
    if (!doc || !page) return;
    const imageBlock = (targetBlockId ? page.blocks.find((b) => b.id === targetBlockId) : page.blocks.find((b) => b.type === "image")) as import("../../../domain/carousel").ImageBlock | undefined;
    if (this.state.carouselPageBusy[page.id]) return;
    const headingBlock = page.blocks.find((b) => b.type === "text") as import("../../../domain/carousel").TextBlock | undefined;
    const text = prompt?.trim() || imageBlock?.prompt || `${headingBlock?.text ?? doc.title}，社交媒体配图，清晰主体，文字留白`;
    const token = this.state.runToken;
    const cancelled = () => this.state.cancelRequested || token !== this.state.runToken;
    const clearJob = () => {
      const jobs = { ...this.state.carouselPageJobs };
      delete jobs[page.id];
      this.set({ carouselPageBusy: { ...this.state.carouselPageBusy, [page.id]: false }, carouselPageJobs: jobs });
    };
    this.set({ carouselPageBusy: { ...this.state.carouselPageBusy, [page.id]: true }, error: null });
    try {
      const option = this.state.imageOptions.find((o) => o.providerId === this.state.settings.imageProvider) ?? this.state.imageOptions[0];
      if (!option) throw new Error("宿主里没有可用的图片模型，请先在 Youth 设置里配置。");
      const startedAt = Date.now();
      this.set({ carouselPageJobs: { ...this.state.carouselPageJobs, [page.id]: { progress: 0.05, phase: "提交配图任务", startedAt } } });
      const result = await generateImage(this.deps, {
        prompt: text,
        options: this.state.imageOptions,
        providerId: option.providerId,
        modelId: option.modelId,
        aspectRatio: option.aspectRatios.includes(doc.ratio) ? doc.ratio : option.aspectRatios[0],
        onProgress: (p) => {
          if (cancelled()) return;
          this.set({ carouselPageJobs: { ...this.state.carouselPageJobs, [page.id]: { progress: p.value, phase: p.phase ?? "模型生成中", startedAt } } });
        },
        shouldCancel: cancelled,
      });
      if (cancelled()) {
        clearJob();
        return;
      }
      const latest = this.state.carousel;
      if (!latest) {
        clearJob();
        return;
      }
      const pages = latest.pages.map((p, pi) => {
        if (pi !== pageIndex) return p;
        let patched = false;
        const blocks = p.blocks.map((b) => {
          if (b.type === "image" && b.id === imageBlock?.id) {
            patched = true;
            return { ...b, src: result.url, prompt: text };
          }
          return b;
        });
        if (!patched) {
          blocks.push({ id: `img-${Date.now()}`, type: "image", x: Math.round(doc.width * 0.07), y: Math.round(doc.height * 0.67), width: Math.round(doc.width * 0.86), height: Math.round(doc.height * 0.24), src: result.url, fit: "cover", radius: 24, prompt: text });
        }
        return { ...p, blocks };
      });
      clearJob();
      if (cancelled()) return;
      await this.saveCarousel({ ...latest, pages, updatedAt: Date.now() });
    } catch (error) {
      clearJob();
      if (cancelled()) return;
      this.set({ error: error instanceof Error ? error.message : String(error) });
      this.showToast(`配图生成失败：${error instanceof Error ? error.message : String(error)}`, "error");
    }
  }

  /** 把当前复刻面板的方案、素材、连贯性等同步回对应的历史记录并落盘。 */
  private syncCurrentRemakeRecord(): void {
    const r = this.state.remake;
    let index = r.recordId ? this.state.remakeHistory.findIndex((item) => item.id === r.recordId) : -1;
    if (index < 0 && r.url) index = this.state.remakeHistory.findIndex((item) => item.url === r.url);
    if (index < 0) index = this.state.remakeHistory.findIndex((item) => item.plan === r.plan && item.assets === r.assets);
    if (index < 0) return;
    const record = this.state.remakeHistory[index]!;
    const next: RemakeRemakeRecord = {
      ...record,
      url: r.url || record.url,
      brief: r.brief,
      targetPlatform: r.targetPlatform,
      language: r.language,
      sound: r.sound,
      templateId: r.templateId || undefined,
      post: r.post ?? record.post,
      plan: r.plan ?? record.plan,
      assets: r.assets,
      continuity: r.continuity,
      subtitleStyle: r.subtitleStyle,
      voiceover: r.voiceover,
      music: r.music,
      musicVolume: r.musicVolume,
    };
    const remakeHistory = this.state.remakeHistory.map((item, i) => (i === index ? next : item));
    this.set({ remakeHistory });
    void this.persistRemakes();
  }

  openRemakeRecord(id: string): void {
    const rec = this.state.remakeHistory.find((item) => item.id === id);
    if (!rec) return;
    this.setRemake({
      recordId: rec.id,
      url: rec.url,
      brief: rec.brief,
      targetPlatform: rec.targetPlatform,
      language: rec.language,
      sound: rec.sound,
      templateId: rec.templateId ?? "",
      post: rec.post ?? null,
      plan: rec.plan ?? null,
      assets: rec.assets ?? [],
      continuity: rec.continuity ?? "",
      ...(rec.subtitleStyle ? { subtitleStyle: rec.subtitleStyle } : {}),
      voiceover: rec.voiceover ?? null,
      music: rec.music ?? null,
      musicVolume: rec.musicVolume ?? 0.25,
      aiResult: null,
      error: null,
      message: null,
      busy: null,
    });
    this.set({ activeTab: "R" });
  }

  async deleteRemakeRecord(id: string): Promise<void> {
    this.set({ remakeHistory: this.state.remakeHistory.filter((r) => r.id !== id) });
    await this.persistRemakes();
  }
}

export function topicSource(why: string, data: RunData): string {
  return sourceOf(why, data);
}
