import { useEffect, useState, type ReactElement } from "react";
import type { WorkbenchState, WorkbenchStore } from "../services/store";
import type { RemakePost, TemplateEntry } from "../../../domain/types";
import { REMAKE_LANGS, REMAKE_PLATFORMS, REMAKE_SOUNDS } from "../../../domain/remake-text";
import { Button } from "../../../shared/components/button";
import { MetricChip } from "../../../shared/components/metric-chip";
import { Field, SelectInput, TextArea, TextInput } from "../../../shared/components/field";
import { Icon } from "../../../shared/components/icons";
import { SmartImage } from "../../../shared/components/smart-image";
import { captureVideoFrame } from "../services/video-frame";
import { FlowProgress } from "./flow-progress";
import placeholderCover from "../../../assets/placeholder-cover.svg";

function textOf(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join("；");
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function asStringList(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean);
  if (typeof value === "string") return value.split(/\r?\n|[；;]/).map((item) => item.trim()).filter(Boolean);
  if (typeof value === "object") {
    const text = textOf(value);
    return text && text !== "{}" ? [text] : [];
  }
  return [String(value)];
}

function deliveryFileKind(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "json") return "JSON";
  if (ext === "md") return "Markdown";
  if (ext === "html") return "HTML";
  if (ext === "srt") return "字幕";
  if (ext === "mp4" || ext === "webm") return "视频";
  if (ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp") return "图片";
  return ext ? ext.toUpperCase() : "文件";
}
import { coverFor } from "../../../assets/covers/index";
import { buildCapCutDraft, buildCapCutMeta, buildDeliveryChecklist, buildSrt, buildStoryboardMarkdown, buildVoiceScript, buildZip, downloadBlob, timelineJson } from "../services/exporter";
import { renderStoryboardVideo } from "../services/video-render";
import { useActivityTab } from "@vetta-org/plugin-sdk";

/** 有官方嵌入播放器的平台（YouTube / B 站）：无直链时用 iframe 预览原帖视频。 */
function previewEmbedUrl(post: RemakePost): string | undefined {
  if (post.platform === "YouTube") {
    const id = post.id || /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/.exec(post.url)?.[1];
    if (id) return `https://www.youtube.com/embed/${id}?rel=0&playsinline=1`;
  }
  if (post.platform === "B 站" || /bilibili\.com|b23\.tv/i.test(post.url)) {
    const bv = /(BV[0-9A-Za-z]{10})/.exec(post.url)?.[1];
    if (bv) return `https://player.bilibili.com/player.html?bvid=${bv}&page=1&high_quality=1&danmaku=0&autoplay=0`;
  }
  return undefined;
}

const STAT_TONE: Record<string, string> = {
  views: "text-sky-600 dark:text-sky-400",
  likes: "text-primary dark:text-primary",
  saves: "text-emerald-600 dark:text-emerald-400",
  comments: "text-violet-600 dark:text-violet-400",
  shares: "text-amber-700 dark:text-amber-400",
};

function PostPreview({ store, state }: { store: WorkbenchStore; state: WorkbenchState }): ReactElement | null {
  const post = state.remake.post;
  const [frameCover, setFrameCover] = useState<string | null>(null);
  const [blobVideo, setBlobVideo] = useState<string | null>(null);
  const [videoStatus, setVideoStatus] = useState<"idle" | "loading" | "error">("idle");
  const videoUrl = post?.videoUrl ?? "";
  const imageCount = post?.images.length ?? 0;
  useEffect(() => {
    let cancelled = false;
    setFrameCover(null);
    setBlobVideo(null);
    setVideoStatus("idle");
    // 没有原站封面图时，优先从可解析的视频里截一帧作为封面；失败再回退默认封面。
    if (videoUrl && !imageCount) {
      void captureVideoFrame(videoUrl).then((url) => {
        if (!cancelled && url) setFrameCover(url);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [videoUrl, imageCount]);
  if (!post) return null;
  const stats = Object.entries(post.stats ?? {}).filter(([, v]) => v != null);
  const label: Record<string, string> = { views: "播放", likes: "赞", saves: "收藏", comments: "评论", shares: "转发" };
  const fallbackCover = coverFor(post.title || post.text || "原帖", post.platform === "视频号" ? "wx" : undefined);
  const cover = post.images[0]?.url || frameCover || fallbackCover;
  const coverIsFallback = !post.images.length && !frameCover;
  const embedUrl = previewEmbedUrl(post);
  const handleVideoError = () => {
    if (!videoUrl) return;
    if (blobVideo) {
      setVideoStatus("error");
      return;
    }
    if (videoStatus === "loading") return;
    setVideoStatus("loading");
    void store.loadVideoPreview(videoUrl).then((result) => {
      if (result.ok) {
        setBlobVideo(result.url);
        setVideoStatus("idle");
      } else {
        setVideoStatus("error");
      }
    });
  };
  return (
    <div className="grid gap-4 rounded-xl bg-[var(--vt-inset)] p-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))]">
      <div className="flex flex-col gap-2">
        <div className="relative flex max-h-[26rem] min-h-[10rem] items-center justify-center overflow-hidden rounded-lg bg-black/90">
          {post.videoUrl ? (
            <video
              key={blobVideo ?? post.videoUrl}
              src={blobVideo ?? post.videoUrl}
              poster={cover}
              controls
              playsInline
              preload="metadata"
              onError={handleVideoError}
              className="max-h-[26rem] w-full object-contain"
            />
          ) : embedUrl ? (
            <iframe
              src={embedUrl}
              title={`${post.platform} 原帖视频预览`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="aspect-video max-h-[26rem] w-full border-0 bg-black"
            />
          ) : (
            <SmartImage store={store} src={cover} fallbackSrc={fallbackCover} alt="原帖封面" className="max-h-[26rem] w-full object-contain" />
          )}
          {videoStatus === "loading" ? (
            <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">正在通过宿主网络加载视频…</span>
          ) : null}
          {videoStatus === "error" ? (
            <span className="pointer-events-none absolute bottom-2 right-2 max-w-[85%] truncate rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">视频直链无法播放 · 请用下方「在原平台打开」</span>
          ) : null}
          {coverIsFallback ? (
            <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white">
              {post.videoUrl ? "未能截取视频帧 · 已使用默认封面" : "原站未提供封面 · 已使用默认封面"}
            </span>
          ) : null}
        </div>
        {post.kind === "video" && !post.videoUrl && !embedUrl ? (
          <span className="text-[11px] leading-snug text-muted-foreground">当前平台解析结果未提供视频直链，可点击下方「在原平台打开」观看完整视频。</span>
        ) : null}
        {post.images.length > 1 ? (
          <div className="grid grid-cols-6 gap-1">
            {post.images.slice(0, 12).map((img, i) => <SmartImage key={i} store={store} src={img.url} fallbackSrc={fallbackCover} alt={`第 ${i + 1} 张`} className="aspect-square w-full rounded object-cover" />)}
          </div>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary dark:bg-primary/15 dark:text-primary">{post.platform}</span>
          <span className="rounded-full bg-[var(--vt-well)] px-2 py-0.5 text-[11px] font-bold">{post.kind === "video" ? "视频" : "图文"}</span>
          {post.tags?.slice(0, 6).map((t) => <span key={t} className="max-w-full break-all text-[11px] text-primary">#{String(t).replace(/^#/, "")}</span>)}
        </div>
        {post.author?.name || post.author?.handle ? (
          <div className="text-[12px] text-muted-foreground">
            <b className="text-foreground">{post.author?.name}</b> {post.author?.handle ? `@${String(post.author.handle).replace(/^@/, "")}` : ""}
          </div>
        ) : null}
        {post.title ? <h3 className="m-0 text-[15px] leading-snug font-bold break-words">{post.title}</h3> : null}
        {post.createdAt && Number.isFinite(post.createdAt) && post.createdAt > 0 ? <div className="text-[11px] text-muted-foreground">发布于 {new Date(post.createdAt).toLocaleDateString("zh-CN")}</div> : null}
        {post.text ? <p className="m-0 max-h-52 overflow-y-auto text-[12.5px] leading-relaxed whitespace-pre-wrap break-words text-foreground/85">{post.text}</p> : null}
        {stats.length ? (
          <div className="mt-auto flex flex-wrap gap-2">
            {stats.map(([k, v]) => (
              <div key={k} className="rounded-lg bg-card px-2.5 py-1.5">
                <b className={`block font-mono text-[15px] leading-none font-extrabold tabular-nums ${STAT_TONE[k] ?? ""}`}>{Number(v).toLocaleString()}</b>
                <span className="mt-1 block text-[11px] text-muted-foreground">{label[k] ?? k}</span>
              </div>
            ))}
          </div>
        ) : null}
        <a href={post.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline">
          <Icon name="external" className="size-3.5" /> 在原平台打开
        </a>
      </div>
    </div>
  );
}

export function RemakePane({
  store,
  state,
  templates,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  templates: readonly TemplateEntry[];
}): ReactElement {
  const r = state.remake;
  const tab = useActivityTab();
  const [rendering, setRendering] = useState<string>("");
  const [speaking, setSpeaking] = useState(false);
  const busy = r.busy !== null;
  const plan = r.plan;
  const shots = plan && Array.isArray(plan.shots) ? plan.shots : [];
  useEffect(() => {
    return () => {
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, []);
  const renderWebm = async () => {
    if (!plan || rendering) return;
    setRendering("正在浏览器内合成 WebM…");
    try {
      const result = await renderStoryboardVideo(plan, r.assets, {
        width: 1080,
        height: /9:16|TikTok|抖音|Shorts/.test(`${r.targetPlatform} ${r.post?.platform ?? ""}`) ? 1920 : 1440,
        audio: { voiceover: r.voiceover, music: r.music, musicVolume: r.musicVolume, subtitleStyle: r.subtitleStyle },
        onProgress: (done, total) => setRendering(`合成中 ${Math.round(done)}/${total}s`),
      });
      const title = (plan.title || r.post?.title || "复刻预览").replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
      downloadBlob(`${title}-preview.${result.extension}`, result.blob);
      setRendering(`成片合成完成（${result.extension.toUpperCase()}）`);
    } catch (error) {
      setRendering(error instanceof Error ? error.message : String(error));
    }
  };
  const speakScript = () => {
    if (!plan || typeof speechSynthesis === "undefined") return;
    if (speaking) {
      speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    speechSynthesis.cancel();
    const text = (shots).map((s) => s.dialogue || s.subtitle || "").filter(Boolean).join("。");
    if (!text) {
      setRendering("当前方案没有可试听的台词，请先在镜头里填写台词 / 字幕");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = r.language === "英文" ? "en-US" : "zh-CN";
    utterance.rate = 1.05;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    speechSynthesis.speak(utterance);
  };
  const exportFfmpeg = async () => {
    if (!plan || rendering) return;
    setRendering("正在调用本机 FFmpeg 导出 MP4…");
    try {
      const width = 1080;
      const height = /9:16|TikTok|抖音|Shorts/.test(`${r.targetPlatform} ${r.post?.platform ?? ""}`) ? 1920 : 1440;
      const result = await store.ffmpegExport(
        tab.cwd ?? "",
        plan,
        r.assets,
        { voiceover: r.voiceover, music: r.music, musicVolume: r.musicVolume },
        width,
        height,
      );
      downloadBlob(result.filename, result.blob);
      setRendering("FFmpeg MP4 导出完成");
    } catch (error) {
      setRendering(`${error instanceof Error ? error.message : String(error)}（可改用浏览器合成）`);
    }
  };
  const exportFiles = async (kind: "srt" | "md" | "json" | "zip" | "capcut" | "voice") => {
    if (!plan) return;
    const title = (plan.title || r.post?.title || "复刻项目").replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
    if (kind === "srt") {
      downloadBlob(`${title}.srt`, new Blob([buildSrt(shots)], { type: "text/plain;charset=utf-8" }));
      return;
    }
    if (kind === "md") {
      downloadBlob(`${title}-分镜脚本.md`, new Blob([buildStoryboardMarkdown(plan, title)], { type: "text/markdown;charset=utf-8" }));
      return;
    }
    if (kind === "voice") {
      downloadBlob(`${title}-配音稿.md`, new Blob([buildVoiceScript(plan, title)], { type: "text/markdown;charset=utf-8" }));
      return;
    }
    const assets = r.assets.map((a) => ({ kind: a.kind, url: a.url, prompt: a.prompt, shot: a.shot }));
    const tl = timelineJson(plan, title, assets);
    const capcut = buildCapCutDraft(plan, title, assets, { voiceover: r.voiceover, music: r.music, musicVolume: r.musicVolume });
    const durationUs = (shots).reduce((sum, shot) => sum + Math.max(1, shot.seconds ?? 3) * 1_000_000, 0);
    if (kind === "json") {
      downloadBlob(`${title}-timeline.json`, new Blob([tl], { type: "application/json" }));
      return;
    }
    if (kind === "capcut") {
      downloadBlob(`${title}-capcut-draft.json`, new Blob([capcut], { type: "application/json" }));
      return;
    }
    const files: Array<{ name: string; data: Uint8Array | string }> = [
      { name: "storyboard.md", data: buildStoryboardMarkdown(plan, title) },
      { name: "subtitles.srt", data: buildSrt(shots) },
      { name: "timeline.json", data: tl },
      { name: "capcut-draft.json", data: capcut },
      { name: "capcut/draft_content.json", data: capcut },
      { name: "capcut/draft_meta_info.json", data: buildCapCutMeta(title, durationUs) },
      { name: "capcut/README.md", data: `# 剪映草稿导入说明\n\n1. 解压素材包，把 assets/ 中的素材放到 draft 工具可访问的位置。\n2. 把 capcut/ 目录改名为剪映草稿目录名，导入 draft_content.json 与 draft_meta_info.json。\n3. 若剪映版本不接受 draft_content.json，可直接用 timeline.json + subtitles.srt 在剪映中重新拖入素材。` },
      { name: "voiceover-script.md", data: buildVoiceScript(plan, title) },
      { name: "delivery-checklist.md", data: buildDeliveryChecklist(plan, assets, { continuity: r.continuity, hasVoiceover: Boolean(r.voiceover), hasMusic: Boolean(r.music), targetPlatform: r.targetPlatform }) },
      { name: "project.json", data: JSON.stringify({ title, post: r.post, plan, assets: r.assets, audio: { voiceover: r.voiceover?.name, music: r.music?.name, musicVolume: r.musicVolume } }, null, 2) },
    ];
    for (let i = 0; i < r.assets.length; i += 1) {
      const asset = r.assets[i]!;
      try {
        const res = await fetch(asset.url);
        if (!res.ok) continue;
        const buf = new Uint8Array(await res.arrayBuffer());
        files.push({ name: `assets/${String(i + 1).padStart(2, "0")}-${asset.shot ? `shot-${asset.shot}` : "asset"}.${asset.kind === "video" ? "mp4" : "png"}`, data: buf });
      } catch {
        /* 跨域素材跳过，清单里仍有 URL */
      }
    }
    downloadBlob(`${title}-素材包.zip`, new Blob([buildZip(files) as BlobPart], { type: "application/zip" }));
  };
  const emptyCatalog = templates.length === 0;
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-xl bg-card p-4">
        <div className="mb-3 flex items-start gap-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[var(--vt-accent-soft)] text-[var(--vt-accent-ink)]"><Icon name="copy" className="size-3.5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-[15px] font-bold">粘贴任意链接复刻</h2>
            <p className="m-0 text-[12px] text-muted-foreground">抖音、小红书、X、TikTok、YouTube、B 站等链接都行；没有链接也可以直接在第 1 步填写你的内容描述，再点「生成复刻方案」由宿主模型直接出方案。</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <TextInput
            value={r.url}
            onChange={(e) => store.updateRemake({ url: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && void store.parseRemake()}
            placeholder="粘贴链接或分享文案，例如 https://v.douyin.com/…"
            aria-label="原帖链接"
            className="h-10 flex-1 text-[13.5px]"
          />
          <Button variant="primary" size="md" busy={r.busy === "parse"} onClick={() => void store.parseRemake()}>
            {r.busy === "parse" ? "解析中…" : "解析原帖"}
          </Button>
          <Button variant="secondary" size="md" busy={r.busy === "plan"} onClick={() => void store.planRemake()}>
            {r.busy === "plan" ? "生成中…" : "生成复刻方案"}
          </Button>
        </div>
        {r.error ? <div className="mt-3 rounded-xl bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-600 dark:text-red-400">{r.error}</div> : null}
        {r.message ? <p className="mt-2 mb-0 text-[12px] text-emerald-600 dark:text-emerald-400">{r.message}</p> : null}
      </section>

      <section className="rounded-xl bg-card p-4">
        <div className="mb-3 flex items-start gap-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[var(--vt-accent-soft)] font-mono text-[12px] font-bold text-[var(--vt-accent-ink)]">1</span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
            <h3 className="m-0 shrink-0 text-[14px] font-bold">我的内容与目标</h3>
            <span className="min-w-0 text-[12px] text-muted-foreground">写清楚主题、人物或产品；比例、时长和交付物会跟着目标平台走</span>
          </div>
        </div>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))]">
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="text-[12px] font-semibold text-muted-foreground">我的内容是（可选，不填会由 AI 推荐一种）</span>
              {plan?.briefSuggestion ? (
                <span className="ml-auto flex shrink-0 items-center gap-1.5">
                  {r.brief.trim() === plan.briefSuggestion.trim() ? (
                    <span className="rounded-full bg-[var(--vt-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--vt-accent-ink)]">已采用 AI 推荐</span>
                  ) : (
                    <Button size="sm" variant="secondary" icon="spark" title="把 AI 推荐的我的内容填回输入框" onClick={() => store.updateRemake({ brief: plan.briefSuggestion ?? "" })}>
                      恢复 AI 推荐
                    </Button>
                  )}
                </span>
              ) : null}
            </div>
            <TextArea
              value={r.brief}
              onChange={(e) => store.updateRemake({ brief: e.target.value })}
              rows={3}
              aria-label="我的内容是"
              placeholder="生成复刻方案后会自动带出 AI 推荐，可直接修改；例如 我们的角色小雨穿旗袍，在老街茶庄门口跳这段舞"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="flex min-w-0 items-center gap-2 text-[12px]">
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">目标平台</span>
              <SelectInput value={r.targetPlatform} onChange={(e) => store.updateRemake({ targetPlatform: e.target.value })} aria-label="目标平台" className="min-w-0 flex-1">
                {REMAKE_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
              </SelectInput>
            </label>
            <label className="flex min-w-0 items-center gap-2 text-[12px]">
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">语言</span>
              <SelectInput value={r.language} onChange={(e) => store.updateRemake({ language: e.target.value })} aria-label="语言" className="min-w-0 flex-1">
                {REMAKE_LANGS.map(([name, value]) => <option key={name} value={value}>{name}</option>)}
              </SelectInput>
            </label>
            <label className="flex min-w-0 items-center gap-2 text-[12px]">
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">原片声音</span>
              <SelectInput value={r.sound} onChange={(e) => store.updateRemake({ sound: e.target.value })} aria-label="原片声音怎么处理" className="min-w-0 flex-1">
                {REMAKE_SOUNDS.map(([name, value]) => <option key={name} value={value}>{name}</option>)}
              </SelectInput>
            </label>
            <label className="flex min-w-0 items-center gap-2 text-[12px]">
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">参考模板</span>
              <SelectInput
                value={r.templateId}
                onChange={(e) => store.updateRemake({ templateId: e.target.value })}
                aria-label="参考模板"
                className="min-w-0 flex-1"
              >
                <option value="">不套模板</option>
                {emptyCatalog ? null : templates.slice(0, 220).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </SelectInput>
            </label>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-0 text-[12px] font-semibold break-words text-muted-foreground">全片连贯性设定（人物 / 服装 / 场景 / 道具，生成每个镜头时会自动带上）</span>
            {plan?.continuity ? (
              <span className="ml-auto flex shrink-0 items-center gap-1.5">
                {r.continuity.trim() === plan.continuity.trim() ? (
                  <span className="rounded-full bg-[var(--vt-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--vt-accent-ink)]">已采用 AI 推荐</span>
                ) : (
                  <Button size="sm" variant="secondary" icon="spark" title="把 AI 推荐的连贯性设定填回输入框" onClick={() => store.updateRemake({ continuity: plan.continuity ?? "" })}>
                    恢复 AI 推荐
                  </Button>
                )}
              </span>
            ) : null}
          </div>
          <TextArea
            value={r.continuity}
            onChange={(e) => store.updateRemake({ continuity: e.target.value })}
            rows={2}
            aria-label="全片连贯性设定"
            placeholder="生成复刻方案后会自动带出 AI 推荐，可直接修改；例：女主小雨，米色针织衫；老街茶庄，木质门头；所有镜头同一只青瓷茶杯"
          />
        </div>
      </section>

      {r.post ? (
        <section className="rounded-xl bg-card p-4">
          <div className="mb-3 flex items-start gap-2">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[var(--vt-accent-soft)] font-mono text-[12px] font-bold text-[var(--vt-accent-ink)]">2</span>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <h3 className="m-0 min-w-0 shrink-0 text-[14px] font-bold">原帖解析预览</h3>
              <span className="min-w-0 flex-1" />
              <Button size="sm" icon="star" className="shrink-0" onClick={() => void store.saveRemakeInspiration()}>保存到我的灵感</Button>
            </div>
          </div>
          <PostPreview store={store} state={state} />
        </section>
      ) : null}

      <section className="rounded-xl bg-card p-4">
        <div className="mb-3 flex min-w-0 flex-col gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[var(--vt-accent-soft)] font-mono text-[12px] font-bold text-[var(--vt-accent-ink)]">3</span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="m-0 shrink-0 text-[14px] font-bold">复刻方案与生成</h3>
              <span className="min-w-0 text-[12px] text-muted-foreground">交给 AI（首选）会在宿主对话中完成并把结果自动渲染回本面板；也可选「插件内生成」直接在本面板完成</span>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Button icon="copy" onClick={() => void store.copyRemakeInstruction()}>复制指令</Button>
            <Button variant="secondary" icon="spark" busy={r.busy === "local"} onClick={() => void store.generateRemakeLocally()}>
              {r.busy === "local" ? "插件内生成中…" : "插件内生成"}
            </Button>
            <Button variant="primary" icon="spark" busy={r.busy === "ai"} onClick={() => void store.sendRemakeToAi(tab.cwd ?? "")}>
              {r.busy === "ai" ? "发送中…" : "交给 AI"}
            </Button>
          </div>
        </div>

        {r.busy === "ai" ? (
          <FlowProgress label="正在把复刻指令发送给宿主 AI" phase="发送到宿主对话后，结果会自动渲染回本面板" progress={0.4} compact />
        ) : null}
        {r.busy === "local" ? (
          <FlowProgress label="正在插件面板内生成复刻结果" phase="直接调用右上角配置的宿主文本模型，不经过对话" progress={0.5} compact />
        ) : null}

        {r.aiResult ? (
          <div className="mb-4 flex flex-col gap-2 rounded-xl bg-primary/10 p-3 dark:bg-primary/15">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-[12.5px]">复刻生成结果</b>
              <span className="text-[11px] text-muted-foreground">来自宿主 AI 对话或插件内直接生成，已渲染到本面板</span>
              <span className="flex-1" />
              <Button size="sm" icon="copy" onClick={() => void store.copyText(r.aiResult ?? "")}>复制结果</Button>
              <Button size="sm" variant="ghost" icon="close" aria-label="关闭 AI 结果" onClick={() => store.updateRemake({ aiResult: null })} />
            </div>
            <pre className="m-0 max-h-80 overflow-auto rounded-lg bg-[var(--vt-inset)] p-3 font-sans text-[12px] leading-relaxed whitespace-pre-wrap break-words">{r.aiResult}</pre>
          </div>
        ) : null}

        {plan ? (
          <div className="flex flex-col gap-4">
            {plan.analysis && Object.values(plan.analysis).some((v) => (Array.isArray(v) ? v.length : Boolean(v))) ? (
              <div
                className="vt-resize-box flex flex-col gap-2 rounded-xl"
                style={{ height: 340, minHeight: 140, maxHeight: "72vh", resize: "vertical", overflow: "auto" }}
              >
                <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                  <span>拆解 / 保留 / 换掉</span>
                  <span className="ml-auto">拖动右下角可调整高度</span>
                </div>
                <div className="grid min-h-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))]">
                <div className="rounded-xl bg-[var(--vt-inset)] p-3">
                  <h4 className="m-0 mb-1.5 text-[12px] font-bold tracking-wide text-muted-foreground">拆解 · 第一印象与钩子</h4>
                  {textOf(plan.analysis.firstImpression) ? <p className="m-0 text-[12.5px] leading-relaxed">{textOf(plan.analysis.firstImpression)}</p> : null}
                  {textOf(plan.analysis.hook) ? <p className="m-0 mt-1 text-[12.5px] leading-relaxed"><b>钩子：</b>{textOf(plan.analysis.hook)}</p> : null}
                  <p className="m-0 mt-1 text-[12.5px] leading-relaxed"><b>这条独有的：</b>{asStringList(plan.analysis.unique).join("；") || "—"}</p>
                  <p className="m-0 mt-1 text-[12.5px] leading-relaxed"><b>可以照着用的：</b>{asStringList(plan.analysis.reusable).join("；") || "—"}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-emerald-500/12 p-3">
                    <h4 className="m-0 mb-1.5 text-[12px] font-bold text-emerald-600 dark:text-emerald-400">保留</h4>
                    <ul className="m-0 flex list-disc flex-col gap-1 pl-4 text-[12px]">
                      {asStringList(plan.keep).map((x, i) => <li key={i}>{x}</li>)}
                      {!asStringList(plan.keep).length ? <li className="list-none text-muted-foreground">—</li> : null}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-amber-500/15 p-3">
                    <h4 className="m-0 mb-1.5 text-[12px] font-bold text-amber-700 dark:text-amber-400">换掉</h4>
                    <ul className="m-0 flex list-disc flex-col gap-1 pl-4 text-[12px]">
                      {asStringList(plan.swap).map((x, i) => <li key={i}>{x}</li>)}
                      {!asStringList(plan.swap).length ? <li className="list-none text-muted-foreground">—</li> : null}
                    </ul>
                  </div>
                </div>
                </div>
              </div>
            ) : null}

            {shots.length ? (
              <div className="flex min-w-0 flex-col gap-3 rounded-xl bg-[var(--vt-surface)] p-3">
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold text-muted-foreground">
                  <span className="inline-flex flex-wrap items-center gap-1.5">逐镜头方案 <MetricChip tone="accent">{shots.length} 镜</MetricChip> <MetricChip tone="sky">共 {shots.reduce((sum, s) => sum + (s.seconds ?? 3), 0)} 秒</MetricChip></span>
                  <span className="flex-1" />
                  <Button size="sm" variant="secondary" icon="plus" onClick={() => store.addShot()}>添加镜头</Button>
                  <Button size="sm" variant="secondary" onClick={() => store.autoTimeShots()}>按台词自动配时</Button>
                  <Button size="sm" variant="soft" icon="image" busy={(r.busy === "shots" || r.busy === "image") && Boolean(r.message?.includes("镜"))} onClick={() => void store.generateAllShots("image")}>全部生成图片</Button>
                  <Button size="sm" variant="soft" icon="video" busy={r.busy === "video" && Boolean(r.message?.includes("镜"))} onClick={() => void store.generateAllShots("video")}>全部生成视频</Button>
                  {busy && r.message?.includes("镜") ? <Button size="sm" variant="ghost" onClick={() => store.cancelBatch()}>取消批量</Button> : null}
                </div>
                <div className="flex flex-col gap-2">
                  {shots.map((shot, i) => {
                    const shotAssets = r.assets.filter((a) => a.shot === shot.no || (a.shot == null && a.prompt === shot.visualPrompt));
                    return (
                      <div key={i} className="flex min-w-0 flex-col gap-3 rounded-xl bg-card p-3.5 text-[12px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-7 shrink-0 items-center rounded-[var(--vt-radius-tile)] bg-[var(--vt-accent-soft)] px-2 font-mono text-[12px] font-bold tabular-nums text-[var(--vt-accent-ink)]">第 {String(shot.no).padStart(2, "0")} 镜</span>
                          <label className="flex shrink-0 items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
                            <span className="whitespace-nowrap">时长</span>
                            <TextInput
                              type="number"
                              aria-label={`第 ${shot.no} 镜秒数（秒）`}
                              value={shot.seconds ?? 3}
                              min={1}
                              max={60}
                              onChange={(e) => store.updateShot(i, { seconds: Math.max(1, Number(e.target.value) || 3) })}
                              className="h-7 w-14 px-1.5 text-center text-[12px]"
                            />
                            <span className="whitespace-nowrap">秒</span>
                          </label>
                          <span className="flex-1" />
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button size="icon" variant="ghost" icon="arrowUp" title="上移此镜" aria-label="上移此镜" disabled={i === 0} onClick={() => store.moveShot(i, -1)} />
                            <Button size="icon" variant="ghost" icon="arrowDown" title="下移此镜" aria-label="下移此镜" disabled={i === (shots.length || 1) - 1} onClick={() => store.moveShot(i, 1)} />
                            <Button size="icon" variant="ghost" icon="trash" title="删除此镜" aria-label="删除此镜" className="text-red-600 dark:text-red-400" onClick={() => store.removeShot(i)} />
                          </div>
                        </div>
                        <div className="min-w-0 space-y-2.5">
                          <Field label="画面提示词">
                            <TextArea value={shot.visualPrompt} onChange={(e) => store.updateShot(i, { visualPrompt: e.target.value })} rows={2} placeholder="描述这一镜的画面、主体、场景与光线" className="min-h-14 py-1.5 leading-relaxed" />
                          </Field>
                          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))]">
                            <Field label="运镜">
                              <TextArea value={shot.camera ?? ""} onChange={(e) => store.updateShot(i, { camera: e.target.value })} rows={2} placeholder="如：中景平推，跟随手部动作" className="min-h-14 py-1.5 leading-relaxed" />
                            </Field>
                            <Field label="镜头运动">
                              <SelectInput value={shot.motion ?? "push-in"} onChange={(e) => store.updateShot(i, { motion: e.target.value })}>
                                <option value="push-in">推近</option>
                                <option value="pull-out">拉远</option>
                                <option value="static">静止</option>
                              </SelectInput>
                            </Field>
                            <Field label="声音">
                              <TextArea value={shot.sound ?? ""} onChange={(e) => store.updateShot(i, { sound: e.target.value })} rows={2} placeholder="如：静音 / 纯配乐 / 旁白" className="min-h-14 py-1.5 leading-relaxed" />
                            </Field>
                          </div>
                          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))]">
                            <Field label="台词">
                              <TextArea value={shot.dialogue ?? ""} onChange={(e) => store.updateShot(i, { dialogue: e.target.value })} rows={2} placeholder="这一镜要说的台词，无对白可留空" className="min-h-14 py-1.5 leading-relaxed" />
                            </Field>
                            <Field label="字幕">
                              <TextArea value={shot.subtitle ?? ""} onChange={(e) => store.updateShot(i, { subtitle: e.target.value })} rows={2} placeholder="画面字幕文字，可与台词一致" className="min-h-14 py-1.5 leading-relaxed" />
                            </Field>
                          </div>
                          {shotAssets.length ? (
                            <div className="flex flex-wrap gap-2">
                              {shotAssets.map((asset, idx) => (
                                <div key={idx} className="w-28 overflow-hidden rounded-lg bg-[var(--vt-inset)]">
                                  {asset.kind === "video" ? <video src={asset.url} controls playsInline className="aspect-video w-full bg-black object-contain" /> : <SmartImage store={store} src={asset.url} fallbackSrc={placeholderCover} alt="" className="aspect-video w-full object-cover" />}
                                  <a href={asset.url} target="_blank" rel="noopener noreferrer" download className="block truncate px-1.5 py-0.5 text-[11px] text-primary hover:underline">打开 / 下载</a>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="soft"
                            icon="image"
                            busy={state.shotBusy[i] === "image"}
                            disabled={Boolean(r.busy) && state.shotBusy[i] !== "image"}
                            onClick={() => void store.generateShotImage(i)}
                          >
                            生成此镜图
                          </Button>
                          <Button
                            size="sm"
                            icon="video"
                            busy={state.shotBusy[i] === "video"}
                            disabled={Boolean(r.busy) && state.shotBusy[i] !== "video"}
                            onClick={() => void store.generateShotVideo(i)}
                          >
                            生成此镜视频
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon="spark"
                            busy={state.shotBusy[i] === "rewrite"}
                            disabled={Boolean(r.busy) && state.shotBusy[i] !== "rewrite"}
                            onClick={() => void store.rewriteShotPrompt(i)}
                          >
                            AI 重写本镜
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-bold text-muted-foreground">生成成片素材</span>
              <Button icon="image" busy={r.busy === "image"} disabled={busy} onClick={() => void store.generateRemakeMedia("image")}>生成封面图</Button>
              <Button icon="video" busy={r.busy === "video"} disabled={busy} onClick={() => void store.generateRemakeMedia("video")}>生成视频</Button>
              <Button variant="primary" icon="spark" busy={state.carouselBusy === "plan"} onClick={() => void store.createCarouselFromRemake(true)}>生成可编辑轮播图文</Button>
              <Button icon="spark" variant="secondary" onClick={() => void store.createCarouselFromRemake(false)}>快速图文草稿</Button>
              <span className="text-[11px] text-muted-foreground">使用宿主已配置的图片 / 视频模型；没有对应模型时会被禁用</span>
            </div>
            {state.mediaJob ? (
              <FlowProgress
                label={state.mediaJob.label}
                phase={state.mediaJob.phase}
                progress={state.mediaJob.progress}
                startedAt={state.mediaJob.startedAt}
                onCancel={() => store.cancelBatch()}
              />
            ) : null}

            <Field label="复刻指令（可直接改，再复制或交给 AI 继续制作）">
              <TextArea value={plan.instruction} onChange={(e) => store.editInstruction(e.target.value)} rows={9} aria-label="复刻指令" className="font-mono text-[12px] leading-relaxed" />
            </Field>

            <div className="flex flex-col gap-2 rounded-xl bg-[var(--vt-surface)] px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-bold text-muted-foreground">配音与配乐（可选）</span>
                <label className="inline-flex cursor-pointer items-center rounded-md bg-[var(--vt-inset)] px-2.5 py-1 text-[12px] font-semibold hover:bg-[var(--vt-wash)]">
                  {r.voiceover ? `配音：${r.voiceover.name}` : "上传配音 / 口播音频"}
                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => store.setRemakeAudio({ voiceover: { name: file.name, dataUrl: String(reader.result ?? "") } });
                    reader.readAsDataURL(file);
                  }} />
                </label>
                {r.voiceover ? <Button size="sm" variant="ghost" onClick={() => store.setRemakeAudio({ voiceover: null })}>移除配音</Button> : null}
                <label className="inline-flex cursor-pointer items-center rounded-md bg-[var(--vt-inset)] px-2.5 py-1 text-[12px] font-semibold hover:bg-[var(--vt-wash)]">
                  {r.music ? `配乐：${r.music.name}` : "上传背景音乐"}
                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => store.setRemakeAudio({ music: { name: file.name, dataUrl: String(reader.result ?? "") } });
                    reader.readAsDataURL(file);
                  }} />
                </label>
                {r.music ? (
                  <>
                    <label className="flex items-center gap-1 text-[12px] text-muted-foreground">配乐音量
                      <input type="range" min={0} max={1} step={0.05} value={r.musicVolume} onChange={(e) => store.setRemakeAudio({ musicVolume: Number(e.target.value) })} className="w-20 accent-[var(--primary)]" />
                    </label>
                    <Button size="sm" variant="ghost" onClick={() => store.setRemakeAudio({ music: null })}>移除配乐</Button>
                  </>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-bold text-muted-foreground">字幕样式</span>
                <SelectInput value={r.subtitleStyle.position} onChange={(e) => store.setSubtitleStyle({ position: e.target.value as "bottom" | "top" })} aria-label="字幕位置" className="w-24">
                  <option value="bottom">底部</option>
                  <option value="top">顶部</option>
                </SelectInput>
                <SelectInput value={r.subtitleStyle.size} onChange={(e) => store.setSubtitleStyle({ size: e.target.value as "small" | "medium" | "large" })} aria-label="字幕大小" className="w-24">
                  <option value="small">小</option>
                  <option value="medium">中</option>
                  <option value="large">大</option>
                </SelectInput>
                <label className="flex items-center gap-1 text-[12px] text-muted-foreground">背景不透明度
                  <input type="range" min={0} max={1} step={0.05} value={r.subtitleStyle.bgOpacity} onChange={(e) => store.setSubtitleStyle({ bgOpacity: Number(e.target.value) })} className="w-20 accent-[var(--primary)]" />
                </label>
              </div>
            </div>
            <div className="flex flex-col gap-2 rounded-xl bg-[var(--vt-surface)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-bold text-muted-foreground">交付导出</span>
                <span className="min-w-0 flex-1 text-[11px] text-muted-foreground">{rendering || "按类型分组：先导出文档与字幕，再合成成片或打包素材"}</span>
              </div>
              <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))]">
                <div className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-[var(--vt-inset)] p-2.5">
                  <span className="text-[11px] font-bold text-muted-foreground">字幕与配音</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button size="sm" icon="download" onClick={() => void exportFiles("srt")}>导出字幕 SRT</Button>
                    <label className="inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--vt-wash)] px-2 text-[12px] font-semibold whitespace-nowrap hover:bg-[var(--vt-well)]">
                      导入字幕 SRT
                      <input
                        type="file"
                        accept=".srt,text/plain"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          void file.text().then((text) => store.applySrt(text));
                        }}
                      />
                    </label>
                    <Button size="sm" icon={speaking ? "close" : "play"} title={speaking ? "再次点击停止试听" : "使用系统语音试听台词"} onClick={() => speakScript()}>
                      {speaking ? "停止试听" : "本地试听台词"}
                    </Button>
                    <Button size="sm" icon="copy" onClick={() => void store.copyText(buildSrt(shots))}>复制字幕</Button>
                  </div>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-[var(--vt-inset)] p-2.5">
                  <span className="text-[11px] font-bold text-muted-foreground">文档与时间线</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button size="sm" icon="download" onClick={() => void exportFiles("voice")}>配音稿 MD</Button>
                    <Button size="sm" icon="download" onClick={() => void exportFiles("md")}>分镜脚本 MD</Button>
                    <Button size="sm" icon="download" onClick={() => void exportFiles("json")}>时间线 JSON</Button>
                    <Button size="sm" icon="download" onClick={() => void exportFiles("capcut")}>剪映草稿 JSON</Button>
                  </div>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-[var(--vt-inset)] p-2.5 [grid-column:1/-1]">
                  <span className="text-[11px] font-bold text-muted-foreground">成片与素材包</span>
                  <div className="grid gap-1.5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr))]">
                    <Button size="sm" variant="primary" icon="download" onClick={() => void exportFiles("zip")}>素材包 ZIP</Button>
                    <Button size="sm" icon="play" busy={Boolean(rendering) && !/完成|失败|不支持|无法|可用|权限|导出|ffmpeg/.test(rendering)} onClick={() => void renderWebm()}>浏览器合成（MP4/WebM）</Button>
                    <Button size="sm" icon="video" busy={rendering.startsWith("正在调用")} onClick={() => void exportFfmpeg()}>FFmpeg 导出 MP4</Button>
                  </div>
                  <span className="text-[11px] text-muted-foreground">ZIP 含分镜脚本、字幕、时间线、工程与可读取的生成素材</span>
                </div>
              </div>
            </div>

            {r.assets.length ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-bold text-muted-foreground">生成结果</span>
                  <span className="text-[11px] text-muted-foreground">单条满铺显示，多条按宽度自动矩阵布局；提示词仅作说明展示</span>
                </div>
                <div data-remake-assets className={`grid gap-3 ${r.assets.length === 1 ? "grid-cols-1" : "grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))]"}`}>
                  {r.assets.map((asset, i) => {
                    const promptText = /^\s*[{[]/.test(asset.prompt || "") ? "由宿主模型生成的画面" : (asset.prompt || "").replace(/\s+/g, " ").trim();
                    const single = r.assets.length === 1;
                    return (
                      <div key={i} className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-card">
                        <div className={`relative w-full overflow-hidden bg-black/50 ${single ? "" : "aspect-[4/5]"}`}>
                          {asset.kind === "video" ? (
                            <video src={asset.url} controls playsInline preload="metadata" className={single ? "block max-h-[min(70vh,560px)] w-full object-contain" : "absolute inset-0 size-full object-cover"} />
                          ) : (
                            <a href={asset.url} download aria-label="下载生成图片" className="block size-full transition-opacity hover:opacity-90">
                              <SmartImage store={store} src={asset.url} fallbackSrc={placeholderCover} alt="生成结果" className={single ? "block max-h-[min(70vh,560px)] w-full object-contain" : "block size-full object-cover"} />
                            </a>
                          )}
                        </div>
                        <div className={`flex min-w-0 flex-1 flex-col gap-1 p-2.5 text-[11px] leading-snug text-muted-foreground ${single ? "p-3 text-[12px]" : ""}`}>
                          <span className={`break-words ${single ? "line-clamp-4" : "line-clamp-2 min-h-[2.6em]"}`} title={promptText}>{promptText || (asset.kind === "video" ? "生成视频" : "生成图片")}</span>
                          <a href={asset.url} download className="mt-auto font-semibold text-primary hover:underline">下载</a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="m-0 rounded-xl bg-[var(--vt-inset)] px-3 py-8 text-center text-[12.5px] text-muted-foreground">
            粘贴链接并点「解析原帖」，再点「生成复刻方案」；也可以直接点「生成复刻方案」由 AI 按模板先出方案。
          </p>
        )}
      </section>

      {state.lastDelivery ? (
        <section className="rounded-xl bg-card p-4" aria-label="最近交付文件">
          <div className="mb-2 flex items-start gap-2">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"><Icon name="download" className="size-3.5" /></span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="m-0 shrink-0 text-[14px] font-bold">最近交付文件</h3>
              <span className="text-[12px] text-muted-foreground">{state.lastDelivery.files.length} 个文件</span>
              <Button size="sm" icon="copy" className="ml-auto shrink-0" onClick={() => void store.copyText(state.lastDelivery!.dir)}>复制目录</Button>
            </div>
          </div>
          <p className="m-0 break-all rounded-lg bg-[var(--vt-inset)] px-2.5 py-2 font-mono text-[11px] text-muted-foreground">{state.lastDelivery.dir}</p>
          {state.remake.assets.length ? (
            <div className="mt-3 flex flex-col gap-1.5">
              <span className="text-[11px] font-bold text-muted-foreground">本次生成的媒体</span>
              <div className={`grid gap-2 ${state.remake.assets.length === 1 ? "grid-cols-1" : "grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))]"}`}>
                {state.remake.assets.slice(0, 4).map((asset, i) => (
                  <div key={`${asset.url}-${i}`} className="overflow-hidden rounded-lg bg-[var(--vt-inset)]">
                    {asset.kind === "video" ? (
                      <video src={asset.url} controls playsInline preload="metadata" className="aspect-video w-full bg-black object-contain" />
                    ) : (
                      <SmartImage store={store} src={asset.url} fallbackSrc={placeholderCover} alt="生成图片" className="aspect-video w-full object-cover" />
                    )}
                    <div className="flex items-center justify-between gap-2 px-2 py-1 text-[11px] text-muted-foreground">
                      <span>{asset.kind === "video" ? "生成视频" : "生成图片"}</span>
                      <a href={asset.url} download className="font-semibold text-primary hover:underline">下载</a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-3 mb-0 rounded-lg bg-[var(--vt-inset)] px-2.5 py-2 text-[11px] text-muted-foreground">本次未生成媒体文件（宿主视频/图片模型未配置或生成失败）；配置模型后可在上方逐镜重新生成。</p>
          )}
          <div className="mt-3 flex flex-col gap-1.5">
            <span className="text-[11px] font-bold text-muted-foreground">交付文件清单</span>
            <div className="overflow-hidden rounded-lg bg-[var(--vt-inset)]">
              <div className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground">
                <span className="min-w-0 flex-1">文件名</span>
                <span className="w-16 shrink-0 text-right">类型</span>
              </div>
              {state.lastDelivery.files.map((file) => (
                <div key={file} className="flex items-center gap-2 border-t border-[var(--vt-line-soft)] px-2.5 py-1.5 text-[12px]">
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground" title={file}>{file}</span>
                  <span className="w-16 shrink-0 text-right text-[11px] text-muted-foreground">{deliveryFileKind(file)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
