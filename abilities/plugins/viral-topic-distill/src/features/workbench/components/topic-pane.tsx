import { useEffect, useState, type ReactElement } from "react";
import type { Topic } from "../../../domain/types";
import type { WorkbenchState, WorkbenchStore } from "../services/store";
import { COVER_RATIOS, PLATFORM_META, coverDef, coverPrompt, sourceOf } from "../../../domain/remake-text";
import { Button } from "../../../shared/components/button";
import { MetricChip } from "../../../shared/components/metric-chip";
import { PluginPortal } from "../../../shared/components/plugin-portal";
import { SelectInput, TextArea } from "../../../shared/components/field";
import { FlowProgress } from "./flow-progress";
import { SmartImage } from "../../../shared/components/smart-image";
import { HostResultCard } from "./host-ai-view";
import { useActivityTab } from "@vetta-org/plugin-sdk";
import { coverFor } from "../../../assets/covers/index";
import { Icon } from "../../../shared/components/icons";

function TopicRow({
  store,
  state,
  topic,
  index,
  onShowEvidence,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  topic: Topic;
  index: number;
  onShowEvidence: (topicIndex: number, source: string, why: string) => void;
}): ReactElement {
  const [coverOpen, setCoverOpen] = useState(false);
  const [carouselOpen, setCarouselOpen] = useState(false);
  const [carouselStyle, setCarouselStyle] = useState("xhs");
  const [pageCount, setPageCount] = useState(8);
  const [prompt, setPrompt] = useState(coverPrompt(topic.t));
  const [ratio, setRatio] = useState(coverDef(topic.fmt));
  const [previewCover, setPreviewCover] = useState<{ url: string; ratio: string } | null>(null);
  const covers = state.covers[index] ?? [];
  const busy = Boolean(state.coverBusy[index]);
  const favorite = store.isFavorite(index);
  const src = sourceOf(topic.why, state.data);
  const meta = PLATFORM_META[src];

  useEffect(() => {
    if (!previewCover) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewCover(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewCover]);

  return (
    <div className={`vt-topic-row rounded-xl px-4 py-3.5 ${favorite ? "bg-amber-500/15" : "bg-[var(--vt-inset)]"}`}>
      <div className="flex min-w-0 items-start gap-2">
        <span className="mt-0.5 inline-flex w-7 shrink-0 items-center justify-center rounded-full bg-primary/12 py-1 font-mono text-[12px] leading-none font-bold tabular-nums text-primary dark:bg-primary/15 dark:text-primary">{String(index + 1).padStart(2, "0")}</span>
        <div className="min-w-0 flex-1">
          <h3 className="m-0 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[15px] leading-snug font-bold">
            <span className="min-w-0 break-words">{topic.t}</span>
            {topic.fmt ? <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary dark:bg-primary/15 dark:text-primary">{topic.fmt}</span> : null}
            {favorite ? <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">★ 已收藏</span> : null}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button variant="ghost" size="sm" icon={favorite ? "starOn" : "star"} className={favorite ? "text-amber-500" : ""} title={favorite ? "取消收藏" : "收藏"} aria-label={favorite ? "取消收藏" : "收藏"} onClick={() => store.toggleFavorite(topic, index)}>
            <span className="vt-topic-action-label inline">{favorite ? "已收藏" : "收藏"}</span>
          </Button>
          <Button variant="ghost" size="sm" icon="image" title="出封面" aria-label="出封面" aria-expanded={coverOpen} onClick={() => setCoverOpen((v) => !v)}>
            <span className="vt-topic-action-label inline">出封面</span>
          </Button>
          <Button variant="ghost" size="sm" icon="spark" title="做图文" aria-label="做图文" aria-expanded={carouselOpen} busy={state.carouselBusy === "plan" && carouselOpen} onClick={() => setCarouselOpen((v) => !v)}>
            <span className="vt-topic-action-label inline">做图文</span>
          </Button>
        </div>
      </div>
      <p className="m-0 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-9 text-[12px] text-muted-foreground">
        {src && meta ? (
          <span className="inline-flex items-center gap-1 font-semibold text-foreground/80">
            <i className="size-2 rounded-full" style={{ background: meta.color }} />
            {meta.label}
          </span>
        ) : null}
        <span>{topic.why}</span>
        {src ? (
          <button type="button" className="text-[12px] font-semibold text-primary hover:underline" onClick={() => onShowEvidence(index, src, topic.why)}>
            看依据 →
          </button>
        ) : null}
      </p>
      {carouselOpen || coverOpen ? (
        <div className="mt-3 flex min-w-0 flex-col gap-3">
            {carouselOpen ? (
              <div className="mt-3 flex flex-col gap-2 rounded-xl bg-[var(--vt-raised)] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-bold text-muted-foreground">AI 生成可编辑图文</span>
                  <SelectInput value={carouselStyle} onChange={(e) => setCarouselStyle(e.target.value)} aria-label="图文风格" className="w-40">
                    <option value="xhs">小红书高收藏干货</option>
                    <option value="tutorial">手把手教程步骤</option>
                    <option value="compare">清单 / 对比</option>
                    <option value="magazine">观点杂志</option>
                    <option value="story">故事图文</option>
                  </SelectInput>
                  <SelectInput value={String(pageCount)} onChange={(e) => setPageCount(Number(e.target.value))} aria-label="页数" className="w-24">
                    <option value="6">6 页</option>
                    <option value="8">8 页</option>
                    <option value="10">10 页</option>
                  </SelectInput>
                  <Button
                    variant="primary"
                    icon="spark"
                    busy={state.carouselBusy === "plan"}
                    onClick={() => void store.createCarouselFromTopic(index, { useAi: true, style: carouselStyle, pageCount }).then(() => setCarouselOpen(false))}
                  >
                    AI 生成图文
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => void store.createCarouselFromTopic(index, { useAi: false, style: carouselStyle, pageCount }).then(() => setCarouselOpen(false))}
                  >
                    快速草稿
                  </Button>
                </div>
                <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">会把本次搜集到的真实数据与选题依据一起交给宿主文本模型，自动生成封面钩子、数据页、步骤、对比、清单和结尾行动页；生成后进入可编辑画布，可逐页改字和配图。</p>
                {state.carouselBusy === "plan" ? (
                  <FlowProgress label={`AI 正在生成 ${pageCount} 页「${topic.t.slice(0, 16)}」图文`} phase="宿主编排内容、结构与配图提示词…" progress={0.4} startedAt={state.carouselPlanStartedAt ?? undefined} onCancel={() => store.cancelBatch()} />
                ) : null}
              </div>
            ) : null}

            {coverOpen ? (
              <div className="grid min-w-0 gap-3 rounded-xl bg-[var(--vt-raised)] p-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))]">
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex items-center gap-2 text-[12px] font-bold text-muted-foreground">
                    <Icon name="image" className="size-3.5 text-primary" />
                    封面描述与尺寸
                  </div>
                  <TextArea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} aria-label="封面画面描述" />
                  <div className="flex flex-wrap items-center gap-2">
                    <SelectInput value={ratio} onChange={(e) => setRatio(e.target.value)} aria-label="封面尺寸" className="w-52">
                      {Object.entries(COVER_RATIOS).map(([key, value]) => (
                        <option key={key} value={key}>{key} · {value.label}</option>
                      ))}
                    </SelectInput>
                    <Button variant="primary" icon="image" busy={busy} onClick={() => void store.generateCover(index, ratio, prompt)}>
                      {busy ? "生成中…" : "生成封面（宿主图片模型）"}
                    </Button>
                    {busy ? <Button size="sm" variant="secondary" onClick={() => store.cancelCover(index)}>停止生成</Button> : null}
                  </div>
                  <span className="text-[11px] leading-relaxed text-muted-foreground">使用右上角「模型」里选中的图片模型；生成后点击缩略图即可放大预览与下载。</span>
                  {busy || state.coverJobs[index]?.status === "error" || state.coverJobs[index]?.status === "queued" ? (
                    <FlowProgress
                      label={`封面 #${String(index + 1).padStart(2, "0")} · ${topic.t.slice(0, 20)}`}
                      phase={state.coverJobs[index]?.phase}
                      progress={state.coverJobs[index]?.progress ?? 0.05}
                      startedAt={state.coverJobs[index]?.startedAt}
                      error={state.coverJobs[index]?.status === "error" ? (state.coverJobs[index]?.error ?? "生成失败") : null}
                      onRetry={() => void store.generateCover(index, ratio, prompt)}
                      onCancel={busy ? () => store.cancelCover(index) : undefined}
                    />
                  ) : null}
                </div>
                <div className="flex min-h-[176px] min-w-0 flex-col gap-2 rounded-xl bg-[var(--vt-surface)] p-3">
                  <div className="flex items-center gap-2 text-[12px] font-bold">
                    <span>生成的封面</span>
                    <span className="font-mono text-[11px] font-normal text-muted-foreground">{covers.length} 张</span>
                    <span className="flex-1" />
                    {covers.length ? <span className="text-[11px] font-normal text-muted-foreground">点击图片预览</span> : null}
                  </div>
                  {covers.length ? (
                    <div className="grid min-w-0 gap-2 [grid-template-columns:repeat(auto-fill,minmax(132px,1fr))]">
                      {covers.map((cover, i) => (
                        <div key={i} className="group overflow-hidden rounded-xl bg-[var(--vt-well)]">
                          <button
                            type="button"
                            onClick={() => setPreviewCover({ url: cover.url, ratio: cover.ratio })}
                            aria-label={`预览选题 ${index + 1} 的封面 ${i + 1}`}
                            className="relative block w-full cursor-zoom-in overflow-hidden bg-black/30"
                            style={{ aspectRatio: cover.ratio.replace(":", "/") }}
                          >
                            <SmartImage store={store} src={cover.url} fallbackSrc={coverFor(topic.t, src)} alt={`选题 ${index + 1} 的封面 ${i + 1}`} className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                            <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">点击放大</span>
                          </button>
                          <div className="flex items-center justify-between gap-1 px-2 py-1">
                            <span className="font-mono text-[11px] text-muted-foreground">{cover.ratio.replace(":", "×")}</span>
                            <div className="flex items-center gap-1">
                              <button type="button" className="text-[11px] font-semibold text-primary hover:underline" onClick={() => setPreviewCover({ url: cover.url, ratio: cover.ratio })}>预览</button>
                              <a href={cover.url} target="_blank" rel="noopener noreferrer" download={`封面-${index + 1}-${cover.ratio.replace(":", "x")}.png`} className="text-[11px] font-semibold text-muted-foreground hover:text-foreground">下载</a>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg bg-[var(--vt-inset)] px-4 py-5 text-center">
                      <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon name="image" className="size-5" /></span>
                      <span className="text-[12px] leading-relaxed text-muted-foreground">还没有生成封面。左侧描述越具体，出图越准；生成后的图片会并排收在这里，点击即可全屏预览。</span>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

        </div>
      ) : null}
      {previewCover ? (
        <PluginPortal>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="封面预览"
          className="fixed inset-0 z-[2147000000] flex items-center justify-center bg-black/72 p-4"
          onClick={() => setPreviewCover(null)}
        >
          <div data-vt-pop-dark className="vt-pop relative flex max-h-[92vh] max-w-[94vw] flex-col gap-3 rounded-xl p-3" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              aria-label="关闭封面预览"
              onClick={() => setPreviewCover(null)}
              className="absolute top-2.5 right-2.5 z-10 flex size-8 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white transition-colors hover:bg-black/80"
            >
              <Icon name="close" className="size-4" />
            </button>
            <img src={previewCover.url} alt={`选题 ${index + 1} 的封面大图`} className="max-h-[76vh] max-w-[min(86vw,980px)] rounded-xl object-contain" />
            <div className="flex flex-wrap items-center gap-2 px-1 pb-0.5 text-white">
              <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">{topic.t}</span>
              <span className="rounded-md bg-white/12 px-2 py-0.5 font-mono text-[11px]">{previewCover.ratio}</span>
              <a href={previewCover.url} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[12px] font-semibold hover:bg-white/20">在新标签打开原图</a>
              <a href={previewCover.url} target="_blank" rel="noopener noreferrer" download={`封面-${index + 1}-${previewCover.ratio.replace(":", "x")}.png`} className="rounded-lg bg-white px-2.5 py-1 text-[12px] font-bold text-black hover:bg-white/90">下载封面</a>
            </div>
          </div>
        </div>
        </PluginPortal>
      ) : null}
    </div>
  );
}

export function TopicPane({
  store,
  state,
  onShowEvidence,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  onShowEvidence: (topicIndex: number, source: string, why: string) => void;
}): ReactElement {
  const tab = useActivityTab();
  const topics = state.topics;
  const favoritesOpen = state.favoritesOpen;
  const copies = () => {
    const md = `# 选题清单（${new Date().toLocaleDateString()}）\n\n${topics.map((x, i) => `${i + 1}. **${x.t}**（${x.fmt ?? ""}）\n   ${x.why}`).join("\n")}`;
    void store.copyText(md);
  };
  const download = () => {
    const blob = new Blob([JSON.stringify({ date: new Date().toISOString(), topics, data: state.data }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `选题数据-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  return (
    <div className="flex flex-col gap-4">
      <HostResultCard store={store} result={state.hostResult?.kind === "topics" ? state.hostResult : null} />
      {topics.length ? (
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[12px] text-muted-foreground">根据这次搜集的数据生成，每条都带依据</span>
            <MetricChip tone="emerald">{topics.length} 条选题</MetricChip>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Button icon={favoritesOpen ? "starOn" : "star"} variant={favoritesOpen ? "primary" : "secondary"} onClick={() => store.setFavoritesOpen(!favoritesOpen)}>
              收藏 {state.favorites.length}
            </Button>
            <Button icon="spark" variant="primary" onClick={() => void store.sendTopicsToAi(tab.cwd ?? "")}>交给 AI 出选题</Button>
            <Button icon="spark" variant="secondary" onClick={() => void store.generateTopics()}>插件内出选题</Button>
            <Button icon="image" variant="soft" disabled={state.queueRunning} onClick={() => void store.enqueueAllCovers()}>批量生成封面</Button>
            <Button icon="copy" onClick={copies}>复制 Markdown</Button>
            <Button icon="download" onClick={download}>下载数据</Button>
          </div>
        </div>
      ) : null}
      {state.taskQueue.length ? (
        <div className="rounded-xl bg-card p-4">
          {(() => {
            const total = state.taskQueue.length;
            const done = state.taskQueue.filter((t) => t.status === "done").length;
            const failed = state.taskQueue.filter((t) => t.status === "error").length;
            const running = state.taskQueue.find((t) => t.status === "running");
            const queued = state.taskQueue.filter((t) => t.status === "queued").length;
            const ratio = total ? done / total : 0;
            return (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px]">
                  <b className="text-[13px]">封面任务队列</b>
                  <span className="inline-flex flex-wrap items-center gap-1 text-muted-foreground">
                    完成 <MetricChip tone="emerald">{done}/{total}</MetricChip>
                    排队 <MetricChip tone="sky">{queued}</MetricChip>
                    {failed ? <>失败 <MetricChip tone="amber">{failed}</MetricChip></> : null}
                  </span>
                  <span className="ml-auto flex flex-wrap gap-1.5">
                    {state.queueRunning ? <Button size="sm" variant="ghost" onClick={() => void store.cancelTaskQueue()}>取消排队</Button> : null}
                    {failed ? <Button size="sm" variant="secondary" onClick={() => void store.retryFailedTasks()}>重试失败</Button> : null}
                    {!state.queueRunning ? <Button size="sm" variant="ghost" onClick={() => void store.clearFinishedTasks()}>清除已完成</Button> : null}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--vt-well)]">
                  <div className={state.queueRunning ? "vt-flow-bar h-full rounded-full transition-[width] duration-500" : "h-full rounded-full bg-primary transition-[width] duration-500"} style={{ width: `${Math.max(2, ratio * 100)}%` }} />
                </div>
                {running ? <p className="m-0 mt-1.5 truncate text-[12px] text-muted-foreground">正在生成：{running.label}</p> : null}
              </>
            );
          })()}
        </div>
      ) : null}
      {favoritesOpen ? (
        <div className="rounded-xl bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <b className="text-[14px]">★ 我的选题收藏</b>
            <MetricChip tone="amber">{state.favorites.length}</MetricChip>
            <span className="text-[12px] text-muted-foreground">条 · 点击收藏按钮后汇总在这里</span>
            <span className="ml-auto flex gap-1.5">
              {state.favorites.length ? (
                <Button size="sm" variant="secondary" icon="copy" onClick={() => void store.copyText(`# 收藏的选题\n\n${state.favorites.map((f, i) => `${i + 1}. **${f.t}**（${f.fmt ?? ""}）\n   ${f.why}`).join("\n")}`)}>全部复制</Button>
              ) : null}
              <Button size="sm" variant="ghost" onClick={() => store.setFavoritesOpen(false)}>收起</Button>
            </span>
          </div>
          {state.favorites.length ? (
            <div className="flex flex-col gap-1.5">
              {state.favorites.map((f) => (
                <div key={f.id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-[var(--vt-inset)] px-3 py-2">
                  <span className="text-amber-500">★</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] leading-snug font-bold break-words">{f.t}{f.fmt ? <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary dark:bg-primary/15 dark:text-primary">{f.fmt}</span> : null}</div>
                    <div className="mt-0.5 text-[12px] break-words text-muted-foreground">{f.why}{f.title ? ` · 来自：${f.title}` : ""}</div>
                  </div>
                  <Button size="sm" variant="soft" icon="spark" busy={state.carouselBusy === "plan"} onClick={() => void store.createCarouselFromFavorite(f.id, { useAi: true, pageCount: 8, style: "xhs" })}>做图文</Button>
                  <Button size="sm" variant="ghost" icon="copy" onClick={() => void store.copyText(`${f.t}\n${f.why}`)}>复制</Button>
                  <Button size="sm" variant="ghost" onClick={() => void store.removeFavorite(f.id)}>取消</Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="m-0 rounded-lg bg-[var(--vt-inset)] px-3 py-4 text-center text-[12px] text-muted-foreground">还没有收藏。点击选题右边的「收藏」按钮，之后在这里做图文、复制或取消收藏。</p>
          )}
        </div>
      ) : null}
      <div className={`rounded-xl bg-card p-2 ${topics.length ? "flex flex-col gap-2" : ""}`}>
        {topics.length ? (
          topics.map((topic, index) => <TopicRow key={index} store={store} state={state} topic={topic} index={index} onShowEvidence={onShowEvidence} />)
        ) : (
          <div className="flex flex-col items-center gap-2 px-5 py-10 text-center">
            <p className="m-0 text-[13px] text-muted-foreground">
              {state.busy === "topics" ? "正在出选题，请稍候…" : "搜集完数据后：把选题任务交给宿主 AI 在对话中完成（结果会自动渲染回这里），或直接在插件内生成。"}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button icon="spark" variant="primary" onClick={() => void store.sendTopicsToAi(tab.cwd ?? "")}>交给 AI 出选题（首选）</Button>
              <Button icon="spark" variant="secondary" onClick={() => void store.generateTopics()}>插件内直接生成</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
