import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { ModelPicker } from "@vetta-org/plugin-sdk";
import type { WorkbenchState, WorkbenchStore } from "../services/store";
import { Button } from "../../../shared/components/button";
import { Icon, LogoMark } from "../../../shared/components/icons";
import { SolarIcon } from "../../../shared/components/solar-icons";
import { PluginPortal } from "../../../shared/components/plugin-portal";

interface ModelChoice { value: string; label: string }

/** 媒体模型选择器：触发器与展开列表沿用宿主文本模型选择器的视觉（字段 + 浮层选项列表）。 */
function EntityModelSelect({
  value,
  choices,
  fallbackLabel,
  onChange,
  ariaLabel,
}: {
  value: string;
  choices: ModelChoice[];
  fallbackLabel: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}): ReactElement {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const current = choices.find((choice) => choice.value === value);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (triggerRef.current?.contains(target as Node)) return;
      if (target?.closest?.("[data-vt-model-menu]")) return;
      setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setMenuOpen(false); };
    const onResize = () => setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [menuOpen]);

  const toggle = () => {
    if (menuOpen) { setMenuOpen(false); return; }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const viewportWidth = typeof window === "undefined" ? 1024 : window.innerWidth;
      const viewportHeight = typeof window === "undefined" ? 768 : window.innerHeight;
      const width = Math.max(200, Math.min(rect.width, viewportWidth - 16));
      const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
      const below = viewportHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const openUp = below < 180 && above > below;
      const maxHeight = openUp ? Math.max(60, Math.min(260, above - 4)) : Math.max(120, Math.min(260, below));
      // 向上展开时锚定触发器上沿（bottom），内容不足 maxHeight 时不会悬浮在半空。
      setMenuStyle(openUp ? { left, bottom: Math.max(8, viewportHeight - rect.top + 4), width, maxHeight } : { left, top: rect.bottom + 4, width, maxHeight });
    }
    setMenuOpen(true);
  };

  return (
    <div className="relative min-w-0">
      <button
        ref={triggerRef}
        type="button"
        className="vt-model-trigger"
        aria-haspopup="listbox"
        aria-expanded={menuOpen}
        aria-label={ariaLabel}
        onClick={toggle}
      >
        <span className="min-w-0 flex-1 truncate">{current ? current.label : fallbackLabel}</span>
        <Icon name="chevron" className="size-3.5 shrink-0 opacity-70" />
      </button>
      {menuOpen && menuStyle ? (
        <PluginPortal>
          <div
            data-vt-model-menu
            role="listbox"
            aria-label={ariaLabel}
            className="vt-model-menu"
            style={{ left: menuStyle.left, top: menuStyle.top, bottom: menuStyle.bottom, width: menuStyle.width, maxHeight: menuStyle.maxHeight }}
          >
            {choices.length ? choices.map((choice) => (
              <button
                key={choice.value}
                type="button"
                role="option"
                aria-selected={choice.value === value}
                className="vt-model-option"
                onClick={() => { onChange(choice.value); setMenuOpen(false); }}
              >
                <span className="min-w-0 flex-1 truncate">{choice.label}</span>
                {choice.value === value ? <Icon name="check" className="size-3.5 shrink-0" /> : null}
              </button>
            )) : (
              <div className="px-2 py-2 text-[12px] text-muted-foreground">未读取到宿主媒体模型</div>
            )}
          </div>
        </PluginPortal>
      ) : null}
    </div>
  );
}

export function WorkbenchTopbar({
  store,
  state,
  compact = false,
  containerWidth = 640,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  compact?: boolean;
  containerWidth?: number;
}): ReactElement {
  const [open, setOpen] = useState<null | "history" | "model" | "tutorial">(null);
  const [popoverStyle, setPopoverStyle] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null);
  const [historyTab, setHistoryTab] = useState<"S" | "R" | "C">("S");
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (box.current?.contains(target as Node)) return;
      if (target?.closest?.('[data-vt-popover], [role="listbox"], [role="option"], [role="menu"], [role="combobox"], [data-radix-popper-content-wrapper]')) return;
      setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(null);
    const onResize = () => setOpen(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const imageModelValue = `${state.settings.imageProvider}::${state.settings.imageModel}`;
  const videoModelValue = `${state.settings.videoProvider}::${state.settings.videoModel}`;
  const imageChoices = state.imageOptions.map((o) => ({ value: `${o.providerId}::${o.modelId ?? ""}`, label: `${o.providerName}${o.modelName ? ` · ${o.modelName}` : ""}` }));
  const videoChoices = state.videoOptions.map((o) => ({ value: `${o.providerId}::${o.modelId ?? ""}`, label: `${o.providerName}${o.modelName ? ` · ${o.modelName}` : ""}` }));

  const exportBackup = async () => {
    const data = await store.exportBackup();
    const blob = new Blob([data], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `youtube-topic-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text().catch(() => "");
    if (text) await store.importBackup(text);
  };

  /** 顶栏弹层统一锚定在触发按钮正下方：右缘对齐按钮右缘，并夹在视口内。 */
  const togglePopover = (kind: "history" | "model" | "tutorial", element: HTMLElement | null) => {
    if (open === kind) {
      setOpen(null);
      return;
    }
    if (element) {
      const rect = element.getBoundingClientRect();
      const viewportWidth = typeof window === "undefined" ? 1024 : window.innerWidth;
      const viewportHeight = typeof window === "undefined" ? 768 : window.innerHeight;
      const preferred = kind === "tutorial" ? 660 : kind === "model" ? 440 : 544;
      const width = Math.max(220, Math.min(preferred, viewportWidth - 16));
      const left = Math.max(8, Math.min(rect.right - width, viewportWidth - width - 8));
      const top = Math.max(8, rect.bottom + 6);
      setPopoverStyle({ left, top, width, maxHeight: Math.max(200, viewportHeight - top - 12) });
    }
    setOpen(kind);
  };

  const brandNode = (
        <div className="vt-masthead-brand">
          <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-[var(--vt-radius-tile)]">
            <LogoMark className="size-6" />
          </span>
          {containerWidth < 380 ? null : (
            <div className="min-w-0 leading-tight">
              <div className="vt-masthead-title truncate">爆款选题</div>
              {compact || containerWidth < 620 ? null : <div className="vt-masthead-sub truncate">搜集各平台爆款，一键出选题 · 复刻同款</div>}
            </div>
          )}
        </div>
  );

  const actionsNode = (
        <div className="vt-masthead-actions">
          <Button size="sm" className="px-1.5" variant="ghost" title="回到首页 / 新建搜集" onClick={() => { setOpen(null); store.reset(); }}>
            <SolarIcon name="home" className="size-4 shrink-0" />
            {containerWidth >= 620 ? <span>首页</span> : null}
          </Button>
          <Button size="sm" className="px-1.5" variant={state.favoritesOpen ? "primary" : "ghost"} title="查看收藏的选题" onClick={() => { setOpen(null); store.setActiveTab("T"); store.setFavoritesOpen(!state.favoritesOpen); }}>
            <SolarIcon name="star" className="size-4 shrink-0" />
            {containerWidth >= 620 ? <span>收藏 {state.favorites.length || ""}</span> : null}
          </Button>
          {state.carouselLibrary.length ? (
            <Button size="sm" className="px-1.5" variant="ghost" title="我的图文项目" onClick={(e) => { if (open === "history" && historyTab === "C") { setOpen(null); return; } setHistoryTab("C"); togglePopover("history", e.currentTarget); }}>
              <SolarIcon name="gallery" className="size-4 shrink-0" />
              {containerWidth >= 620 ? <span>图文</span> : null}
            </Button>
          ) : null}
          <div className="relative">
            <Button size="sm" className="px-1.5" variant="ghost" title="历史记录、收藏与备份" aria-haspopup="dialog" aria-expanded={open === "history"} onClick={(e) => togglePopover("history", e.currentTarget)}>
              <SolarIcon name="history" className="size-4 shrink-0" />
              {containerWidth >= 620 ? <span>历史记录</span> : null}
              <span className="text-[11px] text-muted-foreground">{state.history.length + state.remakeHistory.length + state.carouselLibrary.length || ""}</span>
            </Button>
            {open === "history" && popoverStyle ? (
              <PluginPortal>
              <div data-vt-popover role="dialog" aria-modal="true" aria-label="历史记录" className="vt-pop overflow-y-auto rounded-xl bg-card p-0 whitespace-normal" style={{ position: "fixed", left: popoverStyle.left, top: popoverStyle.top, width: popoverStyle.width, maxHeight: popoverStyle.maxHeight, zIndex: 2147000000 }}>
                <div className="flex flex-wrap items-center gap-2 px-4 pt-3 pb-2">
                  <b className="text-[14px] font-bold">历史记录</b>
                  <span className="text-[12px] text-muted-foreground">存在插件存储里</span>
                  <span className="flex-1" />
                  <Button size="sm" variant="secondary" onClick={() => void exportBackup()}>导出备份</Button>
                  <label className="inline-flex cursor-pointer items-center rounded-lg bg-[var(--vt-inset)] px-2.5 py-1 text-[12px] font-semibold hover:bg-[var(--vt-wash)]">
                    导入
                    <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importBackup(e.target.files?.[0])} />
                  </label>
                  <Button size="icon" variant="ghost" className="ml-auto shrink-0" icon="close" title="关闭历史记录" aria-label="关闭历史记录" onClick={() => setOpen(null)} />
                </div>
                <div role="tablist" aria-label="历史记录分类" className="vt-tabs mx-4 mb-2 flex items-center gap-1 rounded-lg p-1">
                  {([["S", `搜集 ${state.history.length}`], ["R", `复刻 ${state.remakeHistory.length}`], ["C", `图文 ${state.carouselLibrary.length}`]] as const).map(([k, label]) => (
                    <button key={k} type="button" role="tab" aria-selected={historyTab === k} onClick={() => setHistoryTab(k)} className={`flex-1 rounded-md px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${historyTab === k ? "font-bold text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex max-h-80 flex-col gap-1 overflow-y-auto px-2 pb-2">
                  {historyTab === "S" ? (
                    state.history.length ? (
                      state.history.map((run) => (
                        <div key={run.id} className={`flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 ${run.id === state.runId ? "bg-primary/10 dark:bg-primary/15" : ""}`}>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12.5px] font-semibold">{run.title}</div>
                            <div className="truncate text-[11px] text-muted-foreground">{new Date(run.ts).toLocaleString()} · {run.topics.length} 个选题</div>
                          </div>
                          <Button size="sm" variant="secondary" onClick={() => { store.openRun(run.id); setOpen(null); }}>打开</Button>
                          <Button size="sm" variant="ghost" icon="close" aria-label="删除这条记录" onClick={() => void store.deleteRun(run.id)} />
                        </div>
                      ))
                    ) : (
                      <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">还没有搜集记录</p>
                    )
                  ) : historyTab === "C" ? (
                    state.carouselLibrary.length ? (
                      state.carouselLibrary.map((doc) => (
                        <div key={doc.id} className="flex flex-wrap items-center gap-2 rounded-lg px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12.5px] font-semibold">{doc.title}</div>
                            <div className="truncate text-[11px] text-muted-foreground">{new Date(doc.updatedAt).toLocaleString()} · {doc.pages.length} 页 · {doc.ratio}</div>
                          </div>
                          <Button size="sm" variant="secondary" onClick={() => { store.openCarouselById(doc.id); setOpen(null); }}>打开</Button>
                          <Button size="sm" variant="ghost" onClick={() => void store.duplicateCarousel(doc.id)}>复制</Button>
                          <Button size="sm" variant="ghost" icon="close" aria-label="删除这份图文" onClick={() => void store.deleteCarouselFromLibrary(doc.id)} />
                        </div>
                      ))
                    ) : (
                      <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">还没有保存的图文项目</p>
                    )
                  ) : state.remakeHistory.length ? (
                    state.remakeHistory.map((rec) => (
                      <div key={rec.id} className="flex flex-wrap items-center gap-2 rounded-lg px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-semibold">{rec.platform} · {rec.brief || rec.post?.title || rec.url}</div>
                          <div className="truncate text-[11px] text-muted-foreground">{new Date(rec.ts).toLocaleString()}</div>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => { store.openRemakeRecord(rec.id); setOpen(null); }}>打开</Button>
                        <Button size="sm" variant="ghost" icon="close" aria-label="删除这条复刻记录" onClick={() => void store.deleteRemakeRecord(rec.id)} />
                      </div>
                    ))
                  ) : (
                    <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">还没有复刻记录</p>
                  )}
                </div>
                {state.favorites.length ? (
                  <div className="mt-1 rounded-b-[var(--vt-radius-control)] bg-[var(--vt-inset)] p-3">
                    <div className="mb-1 flex items-center gap-2 text-[12px]">
                      <b>★ 收藏的选题</b>
                      <span className="text-muted-foreground">{state.favorites.length}</span>
                      <span className="flex-1" />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void store.copyText(
                            `# 收藏的选题\n\n${state.favorites.map((f, i) => `${i + 1}. **${f.t}**（${f.fmt ?? ""}）\n   ${f.why}`).join("\n")}`,
                          )
                        }
                      >
                        全部复制为 Markdown
                      </Button>
                    </div>
                    {state.favorites.slice(0, 8).map((f) => (
                      <div key={f.id} className="flex items-center gap-2 py-0.5 text-[12px]">
                        <span className="text-amber-500">★</span>
                        <span className="min-w-0 flex-1 truncate font-medium">{f.t}</span>
                        <span className="max-w-32 truncate text-muted-foreground">{f.title}</span>
                        <Button size="sm" variant="ghost" onClick={() => void store.removeFavorite(f.id)}>取消</Button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
              </PluginPortal>
            ) : null}
          </div>
          <div className="relative">
            <Button size="sm" className="px-1.5" variant="ghost" title="选择宿主已配置的文本 / 图片 / 视频模型" aria-haspopup="dialog" aria-expanded={open === "model"} onClick={(e) => { togglePopover("model", e.currentTarget); void store.refreshModels(); }}>
              <SolarIcon name="cpu" className="size-4 shrink-0" />
              {containerWidth >= 520 ? <span>模型</span> : null}
            </Button>
            {open === "model" && popoverStyle ? (
              <PluginPortal>
                <div
                  data-vt-popover
                  role="dialog"
                  aria-modal="true"
                  aria-label="宿主模型设置"
                  data-slot="dialog-content"
                  className="vt-model-dialog vt-anchored-pop vt-pop flex min-w-0 flex-col"
                  style={{ left: popoverStyle.left, top: popoverStyle.top, "--vt-pop-w": `${popoverStyle.width}px`, "--vt-pop-max-h": `${popoverStyle.maxHeight}px`, zIndex: 2147000000 } as CSSProperties}
                >
                    <div className="flex min-w-0 items-center gap-2 px-4 pt-4 pb-3">
                      <b className="min-w-0 truncate text-[14px] font-bold">使用宿主模型</b>
                      <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">无需插件 Key</span>
                      <span className="ml-auto flex shrink-0 items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          icon="refresh"
                          busy={state.modelBusy}
                          aria-label="重新获取宿主模型"
                          title="重新获取宿主模型"
                          onClick={() => void store.refreshModels()}
                        />
                        <Button size="icon" variant="ghost" icon="close" title="关闭宿主模型设置" aria-label="关闭宿主模型设置" onClick={() => setOpen(null)} />
                      </span>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                      <p className="m-0 pt-3 pb-1 text-[12px] leading-relaxed break-words text-muted-foreground">
                        文本与图片/视频都走 Youth 已配置的国内外模型，插件不保存任何密钥。宿主媒体提供方 {state.mediaProviderCount} 个 · 图片模型 {imageChoices.length} 个 · 视频模型 {videoChoices.length} 个。
                      </p>
                      {state.modelErrors.media ? (
                        <div className="mt-2 mb-1 rounded-[var(--vt-radius-control)] bg-destructive/10 px-2.5 py-2 text-[11px] leading-relaxed text-destructive">
                          <div>媒体模型读取失败：{state.modelErrors.media}{/permission|权限/i.test(state.modelErrors.media) ? "（请到 设置 → 能力 → 插件 里重新授权）" : ""}</div>
                        </div>
                      ) : null}
                      <div className="flex flex-col gap-2">
                        <div className="vt-model-row">
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="vt-model-label">文本模型</span>
                            <span className="vt-model-hint">出选题 / 复刻方案 / 洞察</span>
                          </div>
                          <ModelPicker
                            value={state.settings.textModel || null}
                            onChange={(modelKey) => void store.updateSettings({ textModel: modelKey ?? "" })}
                            emptyOption={{ label: "跟随宿主默认模型" }}
                            placeholder="跟随宿主默认模型"
                            ariaLabel="文本模型"
                            variant="field"
                            className="vt-model-control w-full"
                          />
                        </div>
                        <div className="vt-model-row">
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="vt-model-label">图片模型</span>
                            <span className="vt-model-hint">封面 / 分镜图{imageChoices.length ? ` · 已读取 ${imageChoices.length} 个` : ""}</span>
                          </div>
                          <EntityModelSelect
                            value={imageModelValue}
                            choices={imageChoices}
                            fallbackLabel={state.settings.imageProvider ? `上次选择：${state.settings.imageProvider}${state.settings.imageModel ? ` / ${state.settings.imageModel}` : ""}` : "未读取到宿主图片模型"}
                            ariaLabel="图片模型"
                            onChange={(next) => {
                              const [providerId = "", modelId = ""] = next.split("::");
                              void store.updateSettings({ imageProvider: providerId, imageModel: modelId });
                            }}
                          />
                        </div>
                        <div className="vt-model-row">
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="vt-model-label">视频模型</span>
                            <span className="vt-model-hint">复刻视频{videoChoices.length ? ` · 已读取 ${videoChoices.length} 个` : ""}</span>
                          </div>
                          <EntityModelSelect
                            value={videoModelValue}
                            choices={videoChoices}
                            fallbackLabel={state.settings.videoProvider ? `上次选择：${state.settings.videoProvider}${state.settings.videoModel ? ` / ${state.settings.videoModel}` : ""}` : "未读取到宿主视频模型"}
                            ariaLabel="视频模型"
                            onChange={(next) => {
                              const [providerId = "", modelId = ""] = next.split("::");
                              void store.updateSettings({ videoProvider: providerId, videoModel: modelId });
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
              </PluginPortal>
            ) : null}
          </div>
          <Button size="sm" className="px-1.5" variant="ghost" title="使用教程与说明" aria-haspopup="dialog" aria-expanded={open === "tutorial"} onClick={(e) => togglePopover("tutorial", e.currentTarget)}>
            <SolarIcon name="help" className="size-4 shrink-0" />
            {containerWidth >= 620 ? <span>使用教程</span> : null}
          </Button>
          <Button size="sm" className="px-1.5" variant={state.activeTab === "L" ? "primary" : "ghost"} title="社区模板库" onClick={() => { setOpen(null); store.setActiveTab(state.activeTab === "L" ? "T" : "L"); }}>
            <SolarIcon name="layers" className="size-4 shrink-0" />
            {containerWidth >= 520 ? <span>模板库</span> : null}
          </Button>
        </div>
  );

  const tutorialDialog = open === "tutorial" && popoverStyle ? (
        <PluginPortal>
          <div
            data-vt-popover
            role="dialog"
            aria-modal="true"
            aria-label="使用教程"
            className="vt-anchored-pop vt-pop flex min-w-0 flex-col rounded-xl bg-card"
            style={{ left: popoverStyle.left, top: popoverStyle.top, "--vt-pop-w": `${popoverStyle.width}px`, "--vt-pop-max-h": `${popoverStyle.maxHeight}px`, zIndex: 2147000000 } as CSSProperties}
          >
            <div className="flex items-center gap-2.5 px-5 pt-4 pb-3">
              <SolarIcon name="help" className="size-4" />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-extrabold">使用教程与完整创作流程</div>
                <div className="text-[12px] text-muted-foreground">搜集素材 → 生成选题 → 封面 / 图文画布 → 复刻同款 → 导出交付</div>
              </div>
              <Button size="icon" variant="ghost" icon="close" title="关闭使用教程" aria-label="关闭使用教程" onClick={() => setOpen(null)} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 text-[12.5px] leading-relaxed">
              <div className="vt-tut-flow mb-3.5" aria-label="创作流程动画">
                <div className="vt-tut-track" aria-hidden="true" />
                {([
                  { n: "1", title: "搜集素材", desc: "公开网页 / 示例", icon: <SolarIcon name="home" className="size-4" /> },
                  { n: "2", title: "出选题", desc: "10 个带依据", icon: <SolarIcon name="star" className="size-4" /> },
                  { n: "3", title: "封面 / 图文", desc: "封面 + 图文画布", icon: <SolarIcon name="gallery" className="size-4" /> },
                  { n: "4", title: "复刻同款", desc: "拆解 + 生成", icon: <SolarIcon name="cpu" className="size-4" /> },
                  { n: "5", title: "导出交付", desc: "图片 / ZIP / 剪映", icon: <Icon name="download" className="size-5 text-emerald-600 dark:text-emerald-400" /> },
                ] as const).map((step, i) => (
                  <div key={step.n} className="vt-tut-node" style={{ animationDelay: `${i * 0.55}s` }}>
                    <span className="vt-tut-icon">{step.icon}</span>
                    <b className="text-[12px]">{step.n}. {step.title}</b>
                    <span className="text-[11px] leading-tight text-muted-foreground">{step.desc}</span>
                  </div>
                ))}
              </div>
              <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[13px]">1. 搜集对标素材</b>
                <p className="m-0 mt-1 text-muted-foreground">左侧填写我的定位、赛道关键词、YouTube 对标频道、Reddit 社区；「更多平台对标」可填 X 账号、小红书 / 抖音 / 微信视频号关键词。点「开始搜集」抓取公开网页；没有网络数据时点「示例数据」或「导入素材」也能体验。左侧栏右边缘可拖动调宽并在本地记忆，最小宽度下不换行遮挡。</p>
              </div>
              <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[13px]">2. 出选题与交给宿主 AI</b>
                <p className="m-0 mt-1 text-muted-foreground">在「选题」页点「交给 AI 出选题（首选）」会把任务发送到宿主对话，由宿主已配置的模型完成；完成后结果自动解析并渲染回「选题」面板（若是列表文字也会以结果卡片展示）。也可点「插件内直接生成」不经过对话，直接调用宿主文本模型在面板内出选题。可收藏、复制 Markdown、下载数据。</p>
              </div>
              <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[13px]">3. 封面生成</b>
                <p className="m-0 mt-1 text-muted-foreground">点选题右侧「出封面」展开全宽面板：左侧写画面描述与比例，点「生成封面（宿主图片模型）」；使用右上角「模型」里选中的图片模型。生成中可「停止生成」，失败可重试；批量队列支持排队、取消与清除已完成。生成后的封面并排在图库，点击缩略图全屏预览并下载。</p>
              </div>
              <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[13px]">4. 什么是「图文画布」</b>
                <p className="m-0 mt-1 text-muted-foreground">「图文画布」就是点「做图文」或「插件内生成可编辑图文（图文画布）」后打开的全屏编辑器：左侧是页面胶片栏（可新增 / 复制 / 上下移 / 删除页，底部图标放不下时收进三个点菜单）；中间是可拖拽、缩放、裁剪、滤镜、对齐与吸附的画布；右侧可改文字/图片/页面/图层，或点元素、点空白处（或 ⌘/Ctrl+A 选整页）让宿主 AI 二次修改并生成真实配图。支持导出 PNG/JPG/SVG/HTML/PDF/ZIP、工程 JSON、系列计划 JSON、交付自检 MD，并可导入工程 JSON。</p>
              </div>
              <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[13px]">5. 复刻同款</b>
                <p className="m-0 mt-1 text-muted-foreground">粘贴抖音、小红书、视频号、X、TikTok、YouTube、B 站等链接解析原帖；没有链接可在第 1 步填写内容描述直接生成方案。方案生成后可「交给 AI（首选）」让宿主对话继续执行，结果自动渲染回本面板；或点「插件内生成」直接由宿主文本模型完成。支持逐镜生图/生视频、字幕样式、导入/导出 SRT、配音配乐、浏览器合成视频与剪映草稿/分镜脚本/ZIP 导出。</p>
              </div>
              <div className="rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[13px]">6. 模型、模板库与数据说明</b>
                <p className="m-0 mt-1 text-muted-foreground">右上角「模型」弹窗中文本 / 图片 / 视频统一为卡片样式；头部右侧图标按钮可「重新获取宿主模型」，hover 显示文字。所有生成复用 Youth 已配置的国内外模型，不需要插件 Key；无模型时入口会提示配置路径。模板库支持搜索、平台、分类筛选；点「查看完整模板规范」弹窗阅读；点「在外部浏览器预览原版 HTML」会用响应式缩放修复文字溢出；点「交给宿主 AI 生成图文」会在对话完成后打开图文画布，也可插件内直接生成。素材来自公开网页，失败会在调用记录写明原因，不编造数据。</p>
              </div>
            </div>
          </div>
        </PluginPortal>
      ) : null;

  return (
    <>
      <header className="vt-masthead min-w-0 shrink-0 flex-nowrap overflow-visible" ref={box}>
        {brandNode}
        {actionsNode}
      </header>
      {tutorialDialog}
    </>
  );
}
