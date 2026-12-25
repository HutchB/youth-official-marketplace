import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactElement } from "react";
import type { SourceKey } from "../../../domain/types";
import { PLATFORM_META } from "../../../domain/remake-text";
import type { WorkbenchState, WorkbenchStore } from "../services/store";
import { ALL_TEMPLATES } from "../../../reference/template-index";
import { channelInsights, groupComments } from "../../../domain/insights";
import { fmt } from "../../../domain/format";
import { Button } from "../../../shared/components/button";
import { MetricChip } from "../../../shared/components/metric-chip";
import { WorkbenchTopbar } from "./workbench-topbar";
import { SidebarForm } from "./sidebar-form";
import { IntroHero } from "./intro-hero";
import { TopicPane } from "./topic-pane";
import { MaterialPane } from "./material-pane";
import { RemakePane } from "./remake-pane";
import { TemplatesPane } from "./templates-pane";
import { CarouselEditor } from "./carousel-editor";
import { HostTaskBanner } from "./host-ai-view";
import { countWorkbenchItems, useWorkbenchState } from "../hooks/use-workbench-state";
import { useContainerWidth } from "../hooks/use-container-width";
import { useSidebarResize } from "../hooks/use-sidebar-resize";

export function ViralWorkbench({
  store,
  compact = false,
}: {
  store: WorkbenchStore;
  /** 活动栏 tab 嵌入时用紧凑顶部，不隐藏任何功能。 */
  compact?: boolean;
}): ReactElement {
  const state = useWorkbenchState(store);
  const [source, setSource] = useState<SourceKey>("yt");
  const [evidence, setEvidence] = useState<{ i: number; k: SourceKey; why: string } | null>(null);
  const initialized = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const containerWidth = useContainerWidth(rootRef);
  const [configOpen, setConfigOpen] = useState(!compact);
  const wide = containerWidth >= 860;
  const { sidebarWidth, startSidebarResize } = useSidebarResize(wide, containerWidth);

  useEffect(() => {
    store.setTemplateCatalog(ALL_TEMPLATES);
    if (initialized.current) return;
    initialized.current = true;
    void store.load();
  }, [store]);

  useEffect(() => {
    const timer = setInterval(() => {
      const current = store.getState();
      if (!current.imageOptions.length || !current.videoOptions.length) void store.refreshModels();
    }, 6000);
    return () => clearInterval(timer);
  }, [store]);

  const total = countWorkbenchItems(state);
  const busy = state.busy !== null;
  const hasWork = busy || state.demo || total > 0 || state.topics.length > 0 || Boolean(state.runId);
  const showIntro = !hasWork && state.activeTab === "T" && !state.favoritesOpen && !state.pinned;
  const failed = state.logs.filter((l) => !l.ok).length;

  const templates = useMemo(() => [...state.customTemplates, ...ALL_TEMPLATES], [state.customTemplates]);
  const tabCounts = useMemo(
    () => ({
      T: state.topics.length,
      M: total,
      R: state.remakeHistory.length,
      L: templates.length,
    }),
    [state.topics.length, total, state.remakeHistory.length, templates.length],
  );

  const showEvidence = (topicIndex: number, sourceKey: string, why: string) => {
    const k = (Object.keys(PLATFORM_META).includes(sourceKey) ? sourceKey : "yt") as SourceKey;
    setSource(k);
    setEvidence({ i: topicIndex, k, why });
    store.setActiveTab("M");
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const remakeFromUrl = (url: string) => {
    store.updateRemake({ url, post: null, plan: null, assets: [], error: null, message: null });
    store.setActiveTab("R");
    void store.parseRemake(url);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const sidebar = (
    <aside
      className="flex min-w-0 flex-col"
      style={{ width: "100%", minHeight: 0 }}
    >
      {!wide ? (
        <button
          type="button"
          onClick={() => setConfigOpen((v) => !v)}
          aria-expanded={configOpen}
          className="flex w-full items-center gap-2 rounded-xl bg-card px-4 py-2.5 text-left text-[12px] hover:bg-[var(--vt-wash)]"
        >
          <span className="shrink-0 font-bold text-foreground">搜集配置</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{state.settings.form.keywords || state.settings.form.channel || state.settings.form.reddit || "关键词 / 对标频道 / 平台"}</span>
          <span className="shrink-0 text-[11px] font-bold text-primary">{configOpen ? "收起 ▲" : "展开 ▼"}</span>
        </button>
      ) : null}
      {wide || configOpen ? <SidebarForm store={store} state={state} /> : null}
    </aside>
  );

  return (
    <div
      ref={rootRef}
      className={`vt-root vt-workbench relative flex min-w-0 flex-col${compact ? " vt-compact" : ""}`}
      style={{ width: "100%", height: "100%", minHeight: 0, overflow: "hidden", flex: "1 1 auto" }}
    >
      <WorkbenchTopbar store={store} state={state} compact={compact} containerWidth={containerWidth || (compact ? 360 : 640)} />

      <div
        className={`vt-workbench-body min-w-0${wide ? " vt-body-wide" : " vt-workbench-stack"}`}
        style={wide ? ({ "--vt-sidebar-w": `${sidebarWidth}px` } as CSSProperties) : undefined}
      >
        {wide ? sidebar : null}
        {wide ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="拖动调整侧栏宽度"
            title="拖动调整侧栏宽度"
            onPointerDown={startSidebarResize}
            className="group relative flex cursor-col-resize touch-none items-stretch justify-center self-stretch select-none"
          >
            <span className="my-2 block w-[3px] rounded-full bg-transparent transition-colors group-hover:bg-[var(--vt-line-strong)] group-active:bg-[var(--vt-accent)]" />
          </div>
        ) : null}
        <div
          ref={scrollRef}
          className="vt-sheet min-w-0"
          style={{ width: "100%", minHeight: 0, overflowY: "auto", overflowX: "hidden", ...(wide ? {} : { flex: "1 1 auto" }) }}
        >
          {!wide ? sidebar : null}
          {state.hostTask ? (
            <div className="px-5 pt-4">
              <HostTaskBanner store={store} task={state.hostTask} />
            </div>
          ) : null}
          {showIntro ? (
            <div className="flex min-h-full w-full min-w-0 flex-col">
              <IntroHero store={store} state={state} />
            </div>
          ) : (
            <div className="w-full min-w-0 max-w-none px-5 pt-4 pb-8">
              <div className="flex min-w-0 flex-col gap-4">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <h1 className="m-0 min-w-0 truncate text-[20px] leading-tight font-extrabold tracking-tight whitespace-nowrap">
                    {state.demo ? "示例：AI 视频赛道" : state.busy === "collect" ? `正在搜集…（已返回 ${state.logs.length} 项）` : state.busy === "topics" ? "正在生成选题…" : state.activeTab === "R" ? "复刻同款" : state.activeTab === "L" ? "社区模板库" : "搜集结果"}
                  </h1>
                  {state.demo ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">示例数据</span> : null}
                  <div className="ml-auto flex shrink-0 flex-nowrap items-center gap-2 text-[12px] whitespace-nowrap text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><MetricChip tone="accent">{total}</MetricChip> 条内容</span>
                    {containerWidth >= 640 ? <span className="inline-flex items-center gap-1">· 调用记录 <MetricChip tone={failed ? "amber" : "neutral"}>{state.logs.length || "—"}</MetricChip>{failed ? <span className="text-amber-600 dark:text-amber-400">（{failed} 次未取到数据）</span> : null}</span> : null}
                    {state.lastCarousel && !state.carousel ? <Button size="sm" variant="soft" icon="spark" onClick={() => state.lastCarousel && store.openCarousel(state.lastCarousel)}>继续上次图文</Button> : null}
                    {state.runId ? <Button size="sm" variant="ghost" onClick={() => store.reset()}>回首页</Button> : null}
                  </div>
                </div>

                {total > 0 || state.topics.length > 0 ? (
                  <div className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]">
                    {(() => {
                      const platformKeys = (["yt", "tt", "ch", "rd", "x", "xhs", "dy", "bili", "wx"] as SourceKey[]).filter((k) => (state.data[k] as unknown[]).length > 0);
                      const topKey = platformKeys.sort((a, b) => (state.data[b] as unknown[]).length - (state.data[a] as unknown[]).length)[0];
                      const ch = state.data.ch.length ? channelInsights(state.data.ch, state.settings.form.channel) : null;
                      const groups = state.data.cm.length ? groupComments(state.data.cm) : [];
                      const topGroup = groups[0];
                      const topicCount = state.topics.length;
                      const imageTopics = state.topics.filter((topic) => /图文/.test(topic.fmt ?? "")).length;
                      const videoTopics = topicCount - imageTopics;
                      return [
                        { label: "内容总数", value: String(total), hint: `${platformKeys.length} 个平台有数据` },
                        { label: "最高平台", value: topKey ? topKey.toUpperCase() : "—", hint: topKey ? `${(state.data[topKey] as unknown[]).length} 条` : "暂无" },
                        { label: "对标频道短视频中位数", value: ch ? fmt(ch.shortMedian) : "—", hint: ch ? `长视频 ${fmt(ch.longMedian)}` : "未填频道" },
                        { label: "评论区首要需求", value: topGroup ? topGroup.label : "—", hint: topGroup ? `${topGroup.count} 条 · ${fmt(topGroup.likes)} 赞` : "未抓取热评" },
                        { label: "搜集到的选题", value: String(topicCount), hint: topicCount ? `${imageTopics} 个图文 · ${videoTopics} 个视频方向` : "可去选题页生成" },
                      ];
                    })().map((kpi) => (
                      <div key={kpi.label} className="vt-kpi min-w-0 rounded-xl bg-[var(--vt-accent-soft)] px-3.5 py-3">
                        <div className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-foreground/75">
                          <span className="size-1.5 shrink-0 rounded-full bg-[var(--vt-accent-ink)]" aria-hidden="true" />
                          <span className="truncate">{kpi.label}</span>
                        </div>
                        <div className="mt-1 truncate font-mono text-[20px] leading-none font-extrabold text-[var(--vt-accent-ink)]" title={kpi.value}>{kpi.value}</div>
                        <div className="mt-1.5 truncate text-[11px] text-foreground/65">{kpi.hint}</div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {state.busy === "collect" ? (
                  <div className="h-1 overflow-hidden rounded-full bg-[var(--vt-well)]">
                    <i className="block h-full w-1/3 animate-pulse rounded-full bg-primary" />
                  </div>
                ) : null}

                {state.error ? <div className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-red-600 dark:text-red-400">{state.error}</div> : null}

                {!busy && state.logs.length && total === 0 && state.activeTab === "T" ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-[12px] text-amber-700 dark:text-amber-400">
                    <span className="min-w-0 flex-1">本次没有取到任何内容：请展开下面的调用记录查看每个平台的具体失败原因（常见为网络无法直连、页面被风控或需要登录）。</span>
                    <Button size="sm" variant="secondary" onClick={() => void store.collect()}>重新搜集</Button>
                  </div>
                ) : null}

                {state.logs.length ? (
                  <details className="rounded-xl bg-card" open={state.busy === "collect" ? true : undefined}>
                    <summary className="cursor-pointer list-none px-3.5 py-2.5 text-[12px] font-semibold text-muted-foreground">调用记录 · {state.logs.length} 次{failed ? `，${failed} 次失败` : ""}</summary>
                    <div className="max-h-44 overflow-y-auto rounded-b-[var(--vt-radius-control)] bg-[var(--vt-inset)] px-3.5 py-2.5 font-mono text-[12px] leading-relaxed">
                      {state.logs.map((log, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className={log.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>{log.ok ? "✓" : "✗"}</span>
                          <span className="min-w-0 flex-1 truncate">{log.label}</span>
                          <span className="text-muted-foreground">{log.ok ? `${log.count ?? 0} 条` : (log.err ?? "失败").slice(0, 48)}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                ) : null}

                <div role="tablist" aria-label="工作台分区" className="vt-tabs flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto p-1 whitespace-nowrap rounded-lg [scrollbar-width:none]">
                  {([
                    ["T", "选题", tabCounts.T, "accent"],
                    ["M", "爆款素材", tabCounts.M, "emerald"],
                    ["R", "复刻", tabCounts.R, "amber"],
                    ["L", "模板库", tabCounts.L, "violet"],
                  ] as const).map(([key, label, count, tone]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={state.activeTab === key}
                      onClick={() => store.setActiveTab(key)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors ${state.activeTab === key ? "font-bold text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      <span>{label}</span>
                      {count ? <MetricChip tone={tone}>{count}</MetricChip> : null}
                    </button>
                  ))}
                </div>

                {state.activeTab === "T" ? (
                  <TopicPane store={store} state={state} onShowEvidence={showEvidence} />
                ) : state.activeTab === "M" ? (
                  <MaterialPane
                    store={store}
                    state={state}
                    source={source}
                    setSource={(next) => { setSource(next); setEvidence(null); }}
                    evidence={evidence}
                    onBackToTopics={() => { setEvidence(null); store.setActiveTab("T"); }}
                    onRemake={remakeFromUrl}
                  />
                ) : state.activeTab === "R" ? (
                  <RemakePane store={store} state={state} templates={templates} />
                ) : (
                  <TemplatesPane store={store} state={state} templates={templates} />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {state.carousel ? <CarouselEditor store={store} doc={state.carousel} /> : null}
      {state.toast ? (
        <div
          role="status"
          className={`vt-toast pointer-events-auto absolute right-4 bottom-4 left-auto z-[200] flex max-w-[min(calc(100%-2rem),24rem)] translate-x-0 items-center gap-2 rounded-xl px-4 py-2.5 text-[12.5px] font-semibold ${
            state.toast.tone === "error"
              ? "bg-red-500/10 text-red-600 dark:text-red-400"
              : state.toast.tone === "success"
                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                : "bg-card text-foreground"
          }`}
        >
          <span className="min-w-0 break-words">{state.toast.message}</span>
          <button type="button" aria-label="关闭提示" className="shrink-0 rounded-[var(--vt-radius-tile)] px-1 text-muted-foreground hover:bg-[var(--vt-wash)] hover:text-foreground" onClick={() => store.dismissToast()}>×</button>
        </div>
      ) : null}
    </div>
  );
}

