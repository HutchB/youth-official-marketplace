import { useEffect, useState, type ReactElement } from "react";
import type { SourceKey, VideoItem, RedditItem } from "../../../domain/types";
import type { WorkbenchState, WorkbenchStore } from "../services/store";
import { PLATFORM_META, metricOf } from "../../../domain/remake-text";
import { fmt, mmss } from "../../../domain/format";
import { channelInsights, groupComments } from "../../../domain/insights";
import { Button } from "../../../shared/components/button";
import { MetricChip } from "../../../shared/components/metric-chip";
import { PluginPortal } from "../../../shared/components/plugin-portal";
import { ChannelScatter } from "./channel-scatter";
import { PlatformIcon } from "../../../shared/components/platform-icon";
import { Icon } from "../../../shared/components/icons";
import { SmartImage } from "../../../shared/components/smart-image";
import placeholderCover from "../../../assets/placeholder-cover.svg";
import { coverFor } from "../../../assets/covers/index";
import { HostResultCard } from "./host-ai-view";
import { TextInput } from "../../../shared/components/field";
import { useActivityTab } from "@vetta-org/plugin-sdk";

interface CardItem {
  title: string;
  sub?: string;
  metric: number;
  metricLabel: string;
  url?: string;
  thumb?: string;
  dur?: number | null;
  open?: string;
  chips?: string[];
}

export function MaterialPane({
  store,
  state,
  source,
  setSource,
  evidence,
  onBackToTopics,
  onRemake,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  source: SourceKey;
  setSource: (source: SourceKey) => void;
  evidence: { i: number; k: SourceKey; why: string } | null;
  onBackToTopics: () => void;
  onRemake: (url: string) => void;
}): ReactElement {
  const tab = useActivityTab();
  const [view, setView] = useState<"card" | "list">("card");
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [previewItem, setPreviewItem] = useState<CardItem | null>(null);
  useEffect(() => {
    if (!previewItem) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewItem(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewItem]);
  const chInsights = state.data.ch.length ? channelInsights(state.data.ch, state.settings.form.channel) : null;
  const commentGroups = state.data.cm.length ? groupComments(state.data.cm) : [];
  const keys = (Object.keys(PLATFORM_META) as SourceKey[]).filter((k) => (state.data[k] as unknown[]).length > 0);
  const active = keys.includes(source) ? source : keys[0] ?? "yt";
  const meta = PLATFORM_META[active];
  const raw = (state.data[active] ?? []) as Array<VideoItem | RedditItem>;
  const items: CardItem[] = raw.map((item) => {
    if (active === "rd") {
      const r = item as RedditItem;
      return { title: r.title, sub: `r/${r.sub} · ${fmt(r.comments ?? 0)} 评论`, metric: r.likes, metricLabel: "赞", url: r.url };
    }
    if (active === "cm") {
      const c = item as unknown as { title: string; likes: number; from: string };
      return { title: c.title, sub: `来自：${c.from}`, metric: c.likes, metricLabel: "赞" };
    }
    const v = item as VideoItem;
    const chips: string[] = [];
    if (active === "xhs" || active === "dy") {
      chips.push(`赞 ${fmt(v.likes ?? 0)}`);
      chips.push(`藏 ${fmt(v.collects ?? 0)}`);
      chips.push(`评 ${fmt(v.comments ?? 0)}`);
    }
    if (active === "wx") {
      chips.push("视频号 / 微信公开索引");
      if (v.open) chips.push(v.open.slice(0, 42));
    }
    return {
      title: v.title,
      sub: [v.ch ? `@${String(v.ch).replace(/^@/, "")}` : "", v.date ?? ""].filter(Boolean).join(" · "),
      metric: metricOf(active, v as unknown as Record<string, unknown>),
      metricLabel: meta?.metric ?? "播放",
      url: v.url,
      thumb: v.thumb,
      dur: v.dur,
      open: v.open,
      chips,
    };
  });
  const sorted = items;
  const q = query.trim().toLowerCase();
  const filtered = q ? sorted.filter((x) => `${x.title} ${x.sub ?? ""} ${x.open ?? ""}`.toLowerCase().includes(q)) : sorted;
  const shown = expanded ? filtered : filtered.slice(0, 12);
  const max = Math.max(...shown.map((x) => x.metric), 1);
  const isListOnly = ["rd", "x", "cm"].includes(active);

  return (
    <div className="flex flex-col gap-4">
      <HostResultCard store={store} result={state.hostResult?.kind === "materials" ? state.hostResult : null} />
      {evidence ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-primary/10 px-3.5 py-2.5 text-[12.5px] text-foreground/85 dark:bg-primary/15">
          <span className="rounded bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">选题 {String(evidence.i + 1).padStart(2, "0")} 的依据</span>
          <span className="min-w-0 flex-1">{evidence.why}</span>
          <Button variant="secondary" onClick={onBackToTopics}>← 回到选题</Button>
        </div>
      ) : null}

      {keys.length || state.insights.length || state.insightsError ? (
        <section className="rounded-xl bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[15px] font-bold">赛道洞察</h2>
            <span className="text-[12px] text-muted-foreground">首选交给宿主 AI 在对话中分析，结果自动渲染回这里；也可直接在插件面板内生成</span>
            <span className="ml-auto" />
            <Button variant="primary" icon="spark" onClick={() => void store.sendMaterialsToAi(tab.cwd ?? "")}>交给 AI 深挖素材</Button>
            <Button variant="secondary" icon="spark" busy={state.insightsBusy} onClick={() => void store.generateInsights()}>
              {state.insights.length ? "插件内重新生成" : "插件内生成洞察"}
            </Button>
          </div>
          {state.insightsError ? <div className="mb-2 rounded-xl bg-red-500/10 px-3 py-2 text-[12px] text-red-600 dark:text-red-400">{state.insightsError}</div> : null}
          {state.insights.length ? (
            <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))]">
              {state.insights.map((item, i) => (
                <div key={i} className="rounded-xl bg-primary/10 p-3 dark:bg-primary/15">
                  <div className="flex items-start gap-1.5 text-[12.5px] font-bold leading-snug"><MetricChip tone="accent" className="mt-0.5">{String(i + 1).padStart(2, "0")}</MetricChip><span className="min-w-0 break-words">{item.h}</span></div>
                  <p className="m-0 mt-1 text-[12px] leading-relaxed text-muted-foreground">{item.p}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="m-0 text-[12px] leading-relaxed text-muted-foreground">
              {state.data.ch.length ? (
                <span className="inline-flex flex-wrap items-center gap-1">
                  已识别对标频道 {chInsights?.name}：短视频 <MetricChip tone="emerald">{chInsights?.shortCount ?? 0}</MetricChip> 条、长视频 <MetricChip tone="sky">{chInsights?.longCount ?? 0}</MetricChip> 条，可生成频道蒸馏与评论区需求洞察。
                </span>
              ) : "搜集素材后点「生成 AI 洞察」，会结合频道、热评和 Reddit 给出带数据的结论。"}
            </p>
          )}
        </section>
      ) : null}

      {active === "ch" && chInsights ? (
        <section className="rounded-xl bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[15px] font-bold">频道蒸馏 · {chInsights.name}</h2>
            <span className="inline-flex flex-wrap items-center gap-1 text-[12px] text-muted-foreground"><MetricChip tone="emerald">{chInsights.count}</MetricChip> 条视频 · 按 7 分钟分界看长短视频播放中位数</span>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[var(--vt-inset)] p-3">
              <b className="block font-mono text-[22px] leading-none text-[var(--vt-accent-ink)]">{fmt(chInsights.shortMedian)}</b>
              <span className="mt-1 inline-flex items-center gap-1 text-[12px] text-muted-foreground">7 分钟以内 <MetricChip tone="sky">{chInsights.shortCount}</MetricChip> 条 · 播放中位数</span>
            </div>
            <div className="rounded-xl bg-[var(--vt-inset)] p-3">
              <b className="block font-mono text-[22px] leading-none text-[var(--vt-accent-ink)]">{fmt(chInsights.longMedian)}</b>
              <span className="mt-1 inline-flex items-center gap-1 text-[12px] text-muted-foreground">更长的 <MetricChip tone="violet">{chInsights.longCount}</MetricChip> 条 · 播放中位数</span>
            </div>
          </div>
          {chInsights.topKeywords.length ? (
            <div className="mb-3">
              <div className="mb-1.5 text-[12px] font-bold text-muted-foreground">标题高频词</div>
              <div className="flex flex-wrap gap-1.5">
                {chInsights.topKeywords.map((k) => (
                  <span key={k.word} className="inline-flex items-center gap-1 rounded-full bg-[var(--vt-well)] px-2 py-0.5 text-[12px]">{k.word} <MetricChip tone="accent">{k.count}</MetricChip></span>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mb-3">
            <div className="mb-1.5 text-[12px] font-bold text-muted-foreground">时长 × 播放量散点</div>
            <ChannelScatter items={state.data.ch} />
          </div>
          {chInsights.openingSamples.length ? (
            <div>
              <div className="mb-1.5 text-[12px] font-bold text-muted-foreground">开头字幕 / 文案样本</div>
              <div className="flex flex-col gap-1.5">
                {chInsights.openingSamples.slice(0, 3).map((sample, i) => (
                  <p key={i} className="m-0 border-l border-primary/50 pl-2 text-[12px] leading-relaxed text-foreground/80">{sample}</p>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {active === "cm" && commentGroups.length ? (
        <section className="rounded-xl bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[15px] font-bold">评论区需求归类</h2>
            <span className="text-[12px] text-muted-foreground">按提问 / 抱怨 / 求推荐 / 想要更多归类，带点赞与原话</span>
          </div>
          <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))]">
            {commentGroups.map((g) => (
              <div key={g.key} className="rounded-xl bg-[var(--vt-inset)] p-3">
                <div className="mb-1.5 flex items-center gap-2 text-[12.5px] font-bold">
                  <span>{g.label}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-[11px] text-muted-foreground"><MetricChip tone="emerald">{g.count}</MetricChip> 条 · <MetricChip tone="amber">{fmt(g.likes)}</MetricChip> 赞</span>
                </div>
                {g.quotes.map((q, i) => (
                  <p key={i} className="m-0 mt-1 border-l border-border pl-2 text-[12px] leading-relaxed text-muted-foreground">“{q.text}” · {q.likes} 赞</p>
                ))}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {keys.length ? (
        <div className="flex min-w-0 flex-wrap gap-2">
          {keys.map((k) => {
            const m = PLATFORM_META[k];
            const list = state.data[k] as unknown as Array<Record<string, unknown>>;
            const top = Math.max(...list.map((x) => metricOf(k, x)), 1);
            const on = k === active;
            return (
              <button
                key={k}
                type="button"
                data-active={on ? "true" : "false"}
                onClick={() => { setSource(k); setExpanded(false); setPreviewItem(null); }}
                className="vt-platform-stat min-w-[132px] flex-1 basis-[132px] px-3 py-2.5 text-left"
              >
                <span className="flex items-center gap-1.5 text-[12px] font-bold">
                  <PlatformIcon source={k} size={16} />
                  <span className="min-w-0 flex-1 truncate">{m?.label ?? k}</span>
                  <MetricChip tone="sky">{list.length}</MetricChip>
                </span>
                <span className="vt-platform-stat-value mt-1 block font-mono text-[17px] leading-none font-extrabold">{fmt(top)}</span>
                <span className="mt-1 block text-[11px] text-muted-foreground">最高{m?.metric}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--vt-inset)] px-4 py-8 text-center text-[12.5px] text-muted-foreground">还没有素材数据</div>
      )}

      {keys.length ? (
        <div className="rounded-xl bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[15px] font-bold">{meta?.label ?? active} 爆款</h2>
            <span className="text-[12px] text-muted-foreground">
              {active === "tt" ? "按播放量排序，带开头字幕的会显示前几句" : active === "dy" ? "按点赞排序（抖音不返回播放量）· 绿色：收藏比点赞多 · 橙色：评论比点赞多" : active === "rd" ? "按点赞排序" : active === "x" ? "按浏览量排序" : active === "wx" ? "来自 Bing 公开索引，点击卡片可打开原链接；也可在复刻页粘贴视频号链接解析" : active === "cm" ? "热门视频下点赞最高的评论" : "按" + (meta?.metric ?? "数据") + "排序"}
            </span>
            <span className="ml-auto flex items-center gap-2">
              <TextInput
                value={query}
                onChange={(e) => { setQuery(e.target.value); setExpanded(false); }}
                placeholder="筛选当前平台标题…"
                aria-label="筛选当前平台素材"
                className="h-7 w-40 px-2 text-[12px]"
              />
              <span className="text-[11px] text-muted-foreground">{filtered.length} / {sorted.length}</span>
            </span>
            {!isListOnly ? (
              <span className="vt-tabs inline-flex items-center gap-0.5 rounded-lg p-0.5">
                {(["card", "list"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={`h-6 rounded-md px-2.5 text-[12px] font-semibold transition-colors ${view === v ? "font-bold text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {v === "card" ? "卡片" : "列表"}
                  </button>
                ))}
              </span>
            ) : null}
          </div>

          {shown.length === 0 ? (
            <p className="m-0 rounded-xl bg-[var(--vt-inset)] px-3 py-8 text-center text-[12px] text-muted-foreground">没有匹配「{query}」的素材，换个关键词或清空筛选。</p>
          ) : isListOnly || view === "list" ? (
            <div className="flex flex-col">
              {shown.map((item, i) => (
                <button
                  key={`${item.title}-${i}`}
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  className="grid w-full cursor-pointer grid-cols-[28px_minmax(0,1fr)_74px] items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-[var(--vt-inset)]"
                >
                  <span className="text-center font-mono text-[12px] text-muted-foreground">{i + 1}</span>
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-[12.5px] leading-snug hover:underline">{item.title}</div>
                    {item.sub ? <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{item.sub}</div> : null}
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--vt-well)]">
                      <i className="block h-full rounded-full" style={{ width: `${Math.max(2, (item.metric / max) * 100)}%`, background: meta?.color }} />
                    </div>
                  </div>
                  <div className="text-right">
                    <b className="block font-mono text-[13.5px]">{fmt(item.metric)}</b>
                    <span className="text-[11px] text-muted-foreground">{item.metricLabel}</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className={`grid gap-3 ${shown.length === 1 ? "grid-cols-1" : "grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))]"}`}>
              {shown.map((item, i) => {
                const single = shown.length === 1;
                return (
                <div key={`${item.title}-${i}`} className={`flex overflow-hidden rounded-xl bg-card ${single ? "flex-col sm:flex-row" : "flex-col"}`}>
                  <button type="button" onClick={() => setPreviewItem(item)} aria-label={`预览：${item.title}`} className={`relative block cursor-zoom-in overflow-hidden bg-gradient-to-br from-[var(--vt-inset)] to-[var(--vt-well)] text-left ${single ? "aspect-video w-full sm:aspect-auto sm:min-h-[240px] sm:w-[42%] sm:shrink-0" : "aspect-video w-full"}`}>
                    <span className="absolute inset-0 flex flex-col justify-end gap-1 bg-gradient-to-t from-black/70 via-black/10 to-transparent p-3 text-[12px] font-bold text-white">
                      <small className="text-[11px] font-semibold opacity-70">{meta?.label}</small>
                      <span className="line-clamp-3">{item.title.slice(0, 70)}</span>
                    </span>
                    <SmartImage
                      store={store}
                      src={item.thumb || coverFor(item.title, active)}
                      fallbackSrc={coverFor(item.title, active)}
                      alt={item.title}
                      loading="lazy"
                      className="absolute inset-0 size-full object-cover transition-transform duration-200 hover:scale-[1.03]"
                    />
                    <span className="absolute top-2 left-2 z-[1] rounded bg-black/70 px-1.5 font-mono text-[11px] font-bold text-white">{i + 1}</span>
                    {item.dur ? <span className="absolute right-2 bottom-2 z-[1] rounded bg-black/70 px-1.5 font-mono text-[11px] text-white">{mmss(item.dur)}</span> : null}
                  </button>
                  <div className={`flex min-w-0 flex-1 flex-col gap-1.5 p-2.5 ${single ? "sm:p-4" : ""}`}>
                    <button type="button" onClick={() => setPreviewItem(item)} className="line-clamp-2 cursor-pointer text-left text-[12.5px] leading-snug font-semibold hover:underline">{item.title}</button>
                    {item.open ? <div className="line-clamp-3 border-l border-border pl-2 text-[12px] text-muted-foreground">{item.open}</div> : null}
                    {item.chips?.length ? (
                      <div className="flex flex-wrap gap-1">
                        {item.chips.map((chip) => <span key={chip} className="rounded bg-[var(--vt-well)] px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{chip}</span>)}
                      </div>
                    ) : null}
                    <div className="mt-auto flex items-baseline gap-1 text-[12px] text-muted-foreground">
                      <b className="font-mono text-[14px] font-extrabold text-foreground">{fmt(item.metric)}</b>
                      {item.metricLabel}
                      <span className="ml-auto truncate">{item.sub}</span>
                    </div>
                    {item.url && /^https?:\/\//i.test(item.url) ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        <Button variant="soft" icon="copy" onClick={() => onRemake(item.url!)}>复刻同款</Button>
                        <Button variant="secondary" onClick={() => store.openExternal(item.url!)}>打开原帖</Button>
                      </div>
                    ) : null}
                    <Button size="sm" variant="ghost" icon="copy" onClick={() => void store.copyText(`${item.title}\n${item.url ?? ""}`)}>复制标题与链接</Button>
                  </div>
                </div>
                );
              })}
            </div>
          )}

          {sorted.length > 12 ? (
            <div className="mt-4 flex justify-center">
              <Button onClick={() => setExpanded((v) => !v)}>{expanded ? "收起" : `展开全部 ${sorted.length} 条`}</Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {previewItem ? (
        <PluginPortal>
        <div role="dialog" aria-modal="true" aria-label="素材预览" className="fixed inset-0 z-[2147000000] flex items-center justify-center bg-black/80 p-4" onClick={() => setPreviewItem(null)}>
          <div className="vt-pop flex max-h-[90vh] w-full max-w-[760px] flex-col overflow-hidden rounded-xl bg-card" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start gap-3 px-4 pt-3.5 pb-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-muted-foreground">
                  <PlatformIcon source={active} size={16} />
                  <span>{meta?.label ?? active}</span>
                  {previewItem.dur ? <span>· {mmss(previewItem.dur)}</span> : null}
                </div>
                <h3 className="m-0 mt-1 text-[14px] leading-snug font-bold break-words">{previewItem.title}</h3>
                {previewItem.sub ? <div className="mt-0.5 text-[12px] text-muted-foreground">{previewItem.sub}</div> : null}
              </div>
              <Button size="icon" variant="ghost" icon="close" title="关闭素材预览" aria-label="关闭素材预览" onClick={() => setPreviewItem(null)} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
              <div className="overflow-hidden rounded-xl bg-black/60">
                <SmartImage store={store} src={previewItem.thumb || coverFor(previewItem.title, active)} fallbackSrc={coverFor(previewItem.title, active)} alt={previewItem.title} className="max-h-[42vh] w-full object-contain" />
              </div>
              {previewItem.open ? <p className="m-0 mt-3 rounded-xl bg-[var(--vt-inset)] p-3 text-[12.5px] leading-relaxed whitespace-pre-wrap text-foreground/85">{previewItem.open}</p> : null}
              {previewItem.chips?.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {previewItem.chips.map((chip) => <span key={chip} className="rounded-md bg-[var(--vt-well)] px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{chip}</span>)}
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-muted-foreground"><b className="font-mono text-[15px] text-foreground">{fmt(previewItem.metric)}</b> {previewItem.metricLabel}</span>
                <span className="flex-1" />
                {previewItem.url && /^https?:\/\//i.test(previewItem.url) ? (
                  <>
                    <Button variant="secondary" icon="external" onClick={() => store.openExternal(previewItem.url!)}>在原平台打开</Button>
                    <Button variant="primary" icon="copy" onClick={() => { onRemake(previewItem.url!); setPreviewItem(null); }}>复刻同款</Button>
                  </>
                ) : null}
                <Button variant="ghost" icon="copy" onClick={() => void store.copyText(`${previewItem.title}\n${previewItem.url ?? ""}`)}>复制标题与链接</Button>
              </div>
            </div>
          </div>
        </div>
        </PluginPortal>
      ) : null}
    </div>
  );
}
