import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactElement } from "react";
import type { CarouselBlock, CarouselDoc, CarouselPage, ImageBlock, TextBlock } from "../../../domain/carousel";
import { RATIO_SIZES, blockId, emptyPage, imageBlock, resizeCarouselDoc, textBlock } from "../../../domain/carousel";
import type { WorkbenchStore } from "../services/store";
import { exportCarousel, downloadBlob, buildHtmlExport, buildSeriesPlan, buildCarouselChecklist } from "../services/exporter";
import { Button } from "../../../shared/components/button";
import { SelectInput, TextArea, TextInput } from "../../../shared/components/field";
import { Icon, type IconName } from "../../../shared/components/icons";
import { SmartImage } from "../../../shared/components/smart-image";
import { coverFor } from "../../../assets/covers/index";
import { FlowProgress } from "./flow-progress";
import { PageMiniPreview } from "./page-mini-preview";
import { CarouselQuickToolbar, TEXT_COLOR_SWATCHES } from "./carousel-quick-toolbar";

type PanelTab = "text" | "image" | "page" | "layers" | "export";
type ResizeDir = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function fontFamilyCss(value: string): string {
  if (value === "serif") return "Georgia,'Songti SC','Noto Serif SC',serif";
  if (value === "mono") return "ui-monospace,Menlo,monospace";
  if (value === "hand") return "'Kaiti SC','STKaiti',cursive";
  return "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
}

function blockCss(block: CarouselBlock): CSSProperties {
  const base: CSSProperties = {
    position: "absolute",
    left: block.x,
    top: block.y,
    width: block.width,
    height: block.height,
    opacity: block.opacity ?? 1,
  };
  if (block.type === "image") {
    return { ...base, borderRadius: block.radius ?? 0, overflow: "hidden" };
  }
  return {
    ...base,
    fontSize: block.fontSize,
    fontWeight: block.fontWeight,
    fontFamily: fontFamilyCss(block.fontFamily),
    color: block.color,
    textAlign: block.align,
    lineHeight: block.lineHeight,
    letterSpacing: block.letterSpacing ?? 0,
    background: block.background,
    borderRadius: block.radius,
    padding: block.padding,
    boxSizing: "border-box",
    overflow: "hidden",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  };
}

interface PageAction {
  key: string;
  label: string;
  icon: IconName;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}

/** 胶片栏底部操作条：纯图标单行；宽度不够时用三个粗圆点自适应收纳到菜单。 */
function PageActionBar({ actions }: { actions: PageAction[] }): ReactElement {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(128);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || el.getBoundingClientRect().width || 128);
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const size = 30;
  const gap = 4;
  const more = 30;
  const allFit = actions.length * size + Math.max(0, actions.length - 1) * gap <= width;
  const visibleCount = allFit ? actions.length : Math.max(0, Math.floor((width - more - gap) / (size + gap)));
  const visible = actions.slice(0, visibleCount);
  const hidden = actions.slice(visibleCount);
  return (
    <div ref={ref} className="relative flex w-full min-w-0 items-center justify-center gap-1">
      {visible.map((action) => (
        <Button
          key={action.key}
          size="icon"
          variant="ghost"
          icon={action.icon}
          title={action.label}
          aria-label={action.label}
          disabled={action.disabled}
          onClick={action.onClick}
          className={`size-[30px] rounded-[var(--vt-radius-control)] bg-[var(--vt-inset)] shrink-0 ${action.danger ? "hover:text-red-500 dark:hover:text-red-400" : ""}`}
        />
      ))}
      {hidden.length ? (
        <>
          <button
            type="button"
            title="更多页面操作"
            aria-label="更多页面操作"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className={`flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-[var(--vt-inset)] text-foreground transition-colors hover:bg-[var(--vt-wash)] ${open ? "bg-[var(--vt-wash)]" : ""}`}
          >
            <span className="flex items-center gap-[3px]" aria-hidden="true">
              <i className="block size-[4.5px] rounded-full bg-current" />
              <i className="block size-[4.5px] rounded-full bg-current" />
              <i className="block size-[4.5px] rounded-full bg-current" />
            </span>
          </button>
          {open ? (
            <div role="menu" className="vt-pop absolute bottom-full left-0 z-[70] mb-1.5 flex min-w-[132px] flex-col gap-0.5 rounded-xl bg-card p-1">
              {hidden.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  role="menuitem"
                  disabled={action.disabled}
                  onClick={() => {
                    action.onClick();
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] font-semibold whitespace-nowrap hover:bg-[var(--vt-wash)] disabled:cursor-not-allowed disabled:opacity-35 ${action.danger ? "text-red-500 dark:text-red-400" : "text-foreground"}`}
                >
                  <Icon name={action.icon} className="size-3.5 shrink-0" />
                  {action.label}
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function CarouselEditor({ store, doc }: { store: WorkbenchStore; doc: CarouselDoc }): ReactElement {
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const [draft, setDraft] = useState<CarouselDoc>(() => clone(doc));
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageSelected, setPageSelected] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelTab>("text");
  const [scale, setScale] = useState(0.42);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const past = useRef<CarouselDoc[]>([]);
  const future = useRef<CarouselDoc[]>([]);
  const dirtyRef = useRef(false);
  const seenDoc = useRef<{ id: string; updatedAt: number; pages: string }>({ id: doc.id, updatedAt: doc.updatedAt, pages: JSON.stringify(doc.pages) });
  useEffect(() => {
    const prev = seenDoc.current;
    const currentPages = JSON.stringify(doc.pages);
    if (prev.id !== doc.id) {
      seenDoc.current = { id: doc.id, updatedAt: doc.updatedAt, pages: currentPages };
      dirtyRef.current = false;
      past.current = [];
      future.current = [];
      setDraft(clone(doc));
      draftRef.current = clone(doc);
      setPageIndex(0);
      setSelectedId(null);
      setEditingId(null);
      return;
    }
    if (prev.updatedAt !== doc.updatedAt && prev.pages !== currentPages) {
      seenDoc.current = { id: doc.id, updatedAt: doc.updatedAt, pages: currentPages };
      if (!dirtyRef.current) {
        setDraft(clone(doc));
        draftRef.current = clone(doc);
        past.current = [];
        future.current = [];
      }
    }
  }, [doc]);
  const drag = useRef<{ id: string; startX: number; startY: number; x: number; y: number; w: number; h: number; mode: "move" | "resize"; dir?: ResizeDir; moved: boolean } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiPresetOpen, setAiPresetOpen] = useState(false);
  const [editingSelection, setEditingSelection] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [progressMinimized, setProgressMinimized] = useState(false);
  const [aiStartedAt, setAiStartedAt] = useState<number | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [previewImg, setPreviewImg] = useState<{ src: string; alt: string } | null>(null);
  const [comparing, setComparing] = useState(false);
  const [refImageFailed, setRefImageFailed] = useState(false);
  const [cropId, setCropId] = useState<string | null>(null);
  const cropDrag = useRef<{ id: string; startX: number; startY: number; fx: number; fy: number; boxW: number; boxH: number; moved: boolean } | null>(null);
  const aiInputRef = useRef<HTMLTextAreaElement | null>(null);
  const titleMeasureRef = useRef<HTMLSpanElement | null>(null);
  const [titleWidth, setTitleWidth] = useState(120);
  const aiEditToken = useRef(0);
  const autoTitleRef = useRef("");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; blockId: string } | null>(null);
  useEffect(() => {
    if (!ctxMenu) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("[data-vt-ctx-menu]")) return;
      setCtxMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCtxMenu(null);
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [ctxMenu]);
  useEffect(() => {
    if (!previewImg) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewImg(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewImg]);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const styleClipboard = useRef<{ type: "text" | "image"; patch: Partial<CarouselBlock> } | null>(null);
  const dragLayer = useRef<number | null>(null);

  const page = draft.pages[Math.min(pageIndex, draft.pages.length - 1)] ?? draft.pages[0]!;
  const referenceSrc = draft.referenceImages?.length
    ? draft.referenceImages[Math.min(pageIndex, draft.referenceImages.length - 1)] ?? ""
    : "";
  useEffect(() => {
    setRefImageFailed(false);
  }, [referenceSrc]);
  const fitScale = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const width = el.clientWidth - 72;
    const height = el.clientHeight - 72;
    if (width <= 0 || height <= 0) return;
    const next = Math.max(0.12, Math.min(1, Math.min(width / draftRef.current.width, height / draftRef.current.height)));
    setScale(next);
    setNotice(`已适应窗口 · ${Math.round(next * 100)}%`);
  }, []);
  useEffect(() => {
    const el = stageRef.current;
    const timer = setTimeout(fitScale, 60);
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => fitScale());
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    if (el && observer) observer.observe(el);
    window.addEventListener("resize", schedule);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [fitScale, doc.id]);
  const selected = page.blocks.find((b) => b.id === selectedId) ?? null;
  useEffect(() => {
    if (cropId && selectedId !== cropId) setCropId(null);
  }, [cropId, selectedId]);
  useEffect(() => {
    setEditingSelection(false);
  }, [editingId]);
  useEffect(() => {
    setComparing(false);
    setCropId(null);
    setPreviewImg(null);
    setRefImageFailed(false);
    setHelpOpen(false);
    setProgressMinimized(false);
    autoTitleRef.current = "";
  }, [draft.id]);
  const docImages = useMemo(() => {
    const seen: string[] = [];
    for (const item of draft.pages) {
      for (const block of item.blocks) {
        if (block.type === "image" && block.src && !seen.includes(block.src)) seen.push(block.src);
      }
    }
    return seen.slice(0, 12);
  }, [draft.pages]);
  const pageBgColors = useMemo(() => {
    const hex = /^#[0-9a-f]{6}$/i;
    return Array.from(new Set(draft.pages.map((item) => item.background).filter((color) => hex.test(color)).map((color) => color.toLowerCase()))).slice(0, 6);
  }, [draft.pages]);
  const docColors = useMemo(() => {
    const hex = /^#[0-9a-f]{6}$/i;
    const set = new Set<string>();
    for (const item of draft.pages) {
      if (hex.test(item.background)) set.add(item.background.toLowerCase());
      for (const block of item.blocks) {
        if (block.type === "text") {
          if (hex.test(block.color)) set.add(block.color.toLowerCase());
          if (block.background && hex.test(block.background)) set.add(block.background.toLowerCase());
        }
      }
    }
    return Array.from(set).slice(0, 8);
  }, [draft.pages]);
  const aiPresets = useMemo(() => {
    const list: string[] = [];
    if (selected?.type === "image") {
      list.push("换成更贴合的配图", "黑白/复古滤镜", "主体居中并调亮", "重写画面提示词");
      if (!selected.src) list.unshift("补全这张配图的画面描述");
      if (!selected.filter) list.push("试一下鲜明高对比滤镜");
      if (selected.fit === "cover") list.push("完整显示主体，不裁切");
      if (selected.prompt) list.push("让画面更有故事感与光线层次");
    } else if (selected?.type === "text") {
      list.push("更短更有冲击力", "字号放大更醒目", "换成强调色底", "优化对齐与留白", "中文表达更自然");
      const plain = selected.text.replace(/\s+/g, "");
      if (plain.length > 28) list.unshift("精简到两行以内，保留核心信息");
      if (/\d/.test(selected.text)) list.push("突出数字重点，做成数据强调");
      if (!selected.background) list.push("加一个柔和底色卡片");
      if (!/[。！？!?]$/.test(selected.text.trim())) list.push("结尾加一句行动引导");
      if (selected.align === "left") list.push("标题改为居中对齐");
      if (selected.fontSize < 44) list.push("作为标题时放大字号并加粗");
    } else {
      list.push("整体配色更高级", "重排本页布局", "精简本页文字", "换一种版式");
      if (page.blocks.length >= 4) list.push("对齐并统一各元素间距");
      if (page.blocks.length <= 1) list.push("补充一张配图与一句说明");
    }
    return Array.from(new Set(list)).slice(0, 10);
  }, [page.blocks.length, selected]);

  const apply = useCallback(
    (next: CarouselDoc, pushHistory = true) => {
      if (pushHistory) {
        past.current.push(clone(draftRef.current));
        if (past.current.length > 40) past.current.shift();
        future.current = [];
      }
      setDraft(next);
      draftRef.current = next;
      void store.saveCarousel(next);
    },
    [store],
  );

  const mutate = useCallback(
    (fn: (current: CarouselDoc) => CarouselDoc, pushHistory = true) => {
      dirtyRef.current = true;
      apply(fn(clone(draftRef.current)), pushHistory);
    },
    [apply],
  );

  const mutatePage = useCallback(
    (fn: (page: CarouselPage, doc: CarouselDoc) => CarouselPage, pushHistory = true) => {
      mutate((current) => {
        const idx = Math.min(pageIndex, current.pages.length - 1);
        const pages = current.pages.map((p, i) => (i === idx ? fn(p, current) : p));
        return { ...current, pages };
      }, pushHistory);
    },
    [mutate, pageIndex],
  );

  const updateBlock = useCallback(
    (id: string, patch: Partial<CarouselBlock>, pushHistory = true) => {
      mutatePage((p) => ({ ...p, blocks: p.blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as CarouselBlock) : b)) }), pushHistory);
    },
    [mutatePage],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(clone(draftRef.current));
    setDraft(prev);
    draftRef.current = prev;
    void store.saveCarousel(prev);
    setEditingId(null);
  }, [store]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(clone(draftRef.current));
    setDraft(next);
    draftRef.current = next;
    void store.saveCarousel(next);
    setEditingId(null);
  }, [store]);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    mutatePage((p) => ({ ...p, blocks: p.blocks.filter((b) => b.id !== selectedId) }));
    setSelectedId(null);
    setEditingId(null);
  }, [mutatePage, selectedId]);

  const duplicateSelected = useCallback(() => {
    if (!selected) return;
    const copy = { ...clone(selected), id: blockId(selected.type === "text" ? "t" : "i"), x: selected.x + 24, y: selected.y + 24 };
    mutatePage((p) => ({ ...p, blocks: [...p.blocks, copy] }));
    setSelectedId(copy.id);
  }, [mutatePage, selected]);

  const alignSelected = useCallback(
    (mode: "left" | "center-x" | "right" | "top" | "center-y" | "bottom") => {
      if (!selectedId) return;
      const block = page.blocks.find((b) => b.id === selectedId);
      if (!block) return;
      const patch: Partial<CarouselBlock> =
        mode === "left" ? { x: 0 } :
        mode === "center-x" ? { x: Math.round((draft.width - block.width) / 2) } :
        mode === "right" ? { x: draft.width - block.width } :
        mode === "top" ? { y: 0 } :
        mode === "center-y" ? { y: Math.round((draft.height - block.height) / 2) } :
        { y: draft.height - block.height };
      updateBlock(selectedId, patch);
    },
    [draft.height, draft.width, page.blocks, selectedId, updateBlock],
  );

  const copySelectedStyle = useCallback(() => {
    if (!selected) return;
    if (selected.type === "text") {
      styleClipboard.current = {
        type: "text",
        patch: {
          fontSize: selected.fontSize,
          fontWeight: selected.fontWeight,
          fontFamily: selected.fontFamily,
          color: selected.color,
          align: selected.align,
          lineHeight: selected.lineHeight,
          letterSpacing: selected.letterSpacing,
          background: selected.background,
          radius: selected.radius,
          padding: selected.padding,
          opacity: selected.opacity,
        },
      };
      setNotice("已复制文字样式，选中另一个文字块后点「粘贴样式」或按 Alt+V");
    } else {
      styleClipboard.current = {
        type: "image",
        patch: {
          fit: selected.fit,
          radius: selected.radius,
          opacity: selected.opacity,
          zoom: selected.zoom,
          focalX: selected.focalX,
          focalY: selected.focalY,
          filter: selected.filter,
        },
      };
      setNotice("已复制图片样式，选中另一个图片块后点「粘贴样式」或按 Alt+V");
    }
  }, [selected]);

  const pasteSelectedStyle = useCallback(() => {
    if (!selectedId || !selected) return;
    const clip = styleClipboard.current;
    if (!clip || clip.type !== selected.type) return;
    updateBlock(selectedId, clip.patch);
    setNotice(clip.type === "text" ? "已粘贴文字样式" : "已粘贴图片样式");
  }, [selected, selectedId, updateBlock]);

  const beginTextEdit = useCallback((id: string) => {
    past.current.push(clone(draftRef.current));
    future.current = [];
    setEditingId(id);
    setSelectedId(id);
    setPageSelected(false);
  }, []);

  const scaleSelectedBlock = useCallback(
    (delta: number) => {
      if (!selectedId) return;
      const block = page.blocks.find((b) => b.id === selectedId);
      if (!block) return;
      const factor = 1 + delta;
      updateBlock(selectedId, {
        width: Math.max(60, Math.round(block.width * factor)),
        height: Math.max(36, Math.round(block.height * factor)),
      });
    },
    [page.blocks, selectedId, updateBlock],
  );

  const reorderSelected = useCallback(
    (delta: 1 | -1) => {
      if (!selectedId) return;
      mutatePage((p) => {
        const index = p.blocks.findIndex((b) => b.id === selectedId);
        const next = index + delta;
        if (index < 0 || next < 0 || next >= p.blocks.length) return p;
        const blocks = [...p.blocks];
        const [moved] = blocks.splice(index, 1);
        blocks.splice(next, 0, moved!);
        return { ...p, blocks };
      });
    },
    [mutatePage, selectedId],
  );

  const derivedTitle = useMemo(() => {
    const firstPage = draft.pages[0];
    if (!firstPage) return "";
    const texts = firstPage.blocks
      .filter((block): block is TextBlock => block.type === "text" && Boolean(block.text.trim()))
      .sort((a, b) => b.fontSize - a.fontSize || a.y - b.y);
    const raw = (texts[0]?.text ?? "").replace(/\s+/g, " ").trim();
    return raw.slice(0, 24);
  }, [draft.pages]);

  useEffect(() => {
    if (!derivedTitle) return;
    const current = draftRef.current.title.trim();
    const generic = !current || /^(未命名|新建图文|图文|图文草稿|复刻图文|无标题|草稿|未命名图文)$/.test(current);
    if (!generic && current !== autoTitleRef.current) return;
    if (current === derivedTitle) {
      autoTitleRef.current = derivedTitle;
      return;
    }
    autoTitleRef.current = derivedTitle;
    mutate((doc) => ({ ...doc, title: derivedTitle }), false);
  }, [derivedTitle, mutate]);

  useLayoutEffect(() => {
    const measure = titleMeasureRef.current;
    const text = draft.title || "自动生成标题，可点击编辑";
    let measured = measure ? measure.getBoundingClientRect().width : 0;
    if (!measured) measured = Array.from(text).reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 14 : 8), 0);
    const next = Math.ceil(Math.max(80, measured + 20));
    setTitleWidth((prev) => (Math.abs(prev - next) < 1 ? prev : next));
  }, [draft.title]);

  useEffect(() => {
    if (!aiBusy) return;
    setClockNow(Date.now());
    const timer = setInterval(() => setClockNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [aiBusy]);

  useEffect(() => {
    if (!helpOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHelpOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [helpOpen]);

  const hasProgress = state.carouselBusy === "plan" || state.carouselBusy === "image" || Boolean(state.carouselPageJobs[page.id]) || Boolean(state.carouselPageBusy[page.id]);
  useEffect(() => {
    if (!hasProgress) setProgressMinimized(false);
  }, [hasProgress]);

  const distributeBlocks = useCallback(
    (axis: "x" | "y") => {
      const blocks = [...page.blocks];
      if (blocks.length < 3) return;
      const sorted = [...blocks].sort((a, b) => (axis === "x" ? a.x - b.x : a.y - b.y));
      const pad = 40;
      const total = sorted.reduce((sum, b) => sum + (axis === "x" ? b.width : b.height), 0);
      const available = (axis === "x" ? draft.width : draft.height) - pad * 2;
      const gap = (available - total) / (sorted.length - 1);
      if (!Number.isFinite(gap) || gap < 0) return;
      let cursor = pad;
      const positions = new Map<string, number>();
      for (const b of sorted) {
        positions.set(b.id, Math.round(cursor));
        cursor += (axis === "x" ? b.width : b.height) + gap;
      }
      mutatePage((p) => ({
        ...p,
        blocks: p.blocks.map((b) => (positions.has(b.id) ? { ...b, ...(axis === "x" ? { x: positions.get(b.id)! } : { y: positions.get(b.id)! }) } : b)),
      }));
    },
    [draft.height, draft.width, mutatePage, page.blocks],
  );

  const nudge = useCallback(
    (dx: number, dy: number) => {
      if (!selectedId) return;
      const block = page.blocks.find((b) => b.id === selectedId);
      if (!block) return;
      updateBlock(selectedId, { x: Math.round(block.x + dx), y: Math.round(block.y + dy) }, true);
    },
    [page.blocks, selectedId, updateBlock],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable));
      if (event.key === "Escape") {
        setEditingId(null);
        setSelectedId(null);
        setPageSelected(false);
        setAiOpen(false);
        return;
      }
      if (typing) return;
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.altKey && event.key.toLowerCase() === "c") {
        event.preventDefault();
        copySelectedStyle();
        return;
      }
      if (meta && event.altKey && event.key.toLowerCase() === "v") {
        event.preventDefault();
        pasteSelectedStyle();
        return;
      }
      if (event.key === "Enter" && selected?.type === "text" && !editingId) {
        event.preventDefault();
        beginTextEdit(selected.id);
        return;
      }
      if (event.key === "0" && !meta) {
        event.preventDefault();
        fitScale();
        return;
      }
      if ((event.key === "+" || event.key === "=" || event.key === "-") && !meta) {
        event.preventDefault();
        const delta = event.key === "-" ? -0.05 : 0.05;
        if (selectedId) scaleSelectedBlock(delta);
        else setScale((current) => Math.max(0.15, Math.min(1, Math.round((current + delta) * 100) / 100)));
        return;
      }
      if (event.altKey && selectedId && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
        reorderSelected(event.key === "ArrowUp" ? 1 : -1);
        return;
      }
      if (!selectedId && !pageSelected && (event.key === "PageUp" || event.key === "PageDown" || event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        const delta = event.key === "PageUp" || event.key === "ArrowLeft" ? -1 : 1;
        setPageIndex((i) => Math.max(0, Math.min(draftRef.current.pages.length - 1, i + delta)));
        setEditingId(null);
        return;
      }
      if (meta && event.key.toLowerCase() === "a") {
        event.preventDefault();
        setEditingId(null);
        setSelectedId(null);
        setPageSelected(true);
        setAiError("");
        setAiOpen(true);
        return;
      }
      if (meta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (meta && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (meta && event.key.toLowerCase() === "d") {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        deleteSelected();
        return;
      }
      if (selectedId && event.key.startsWith("Arrow")) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        if (event.key === "ArrowLeft") nudge(-step, 0);
        if (event.key === "ArrowRight") nudge(step, 0);
        if (event.key === "ArrowUp") nudge(0, -step);
        if (event.key === "ArrowDown") nudge(0, step);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [beginTextEdit, copySelectedStyle, deleteSelected, duplicateSelected, editingId, fitScale, nudge, pageSelected, pasteSelectedStyle, redo, reorderSelected, scaleSelectedBlock, selected, selectedId, undo]);

  const startDrag = (event: ReactPointerEvent, block: CarouselBlock, mode: "move" | "resize", dir?: ResizeDir) => {
    if (editingId === block.id) return;
    event.stopPropagation();
    event.preventDefault();
    setSelectedId(block.id);
    setPageSelected(false);
    drag.current = { id: block.id, startX: event.clientX, startY: event.clientY, x: block.x, y: block.y, w: block.width, h: block.height, mode, dir, moved: false };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const block = page.blocks.find((b) => b.id === d.id);
    if (!block) return;
    const dx = (event.clientX - d.startX) / scale;
    const dy = (event.clientY - d.startY) / scale;
    if (Math.abs(event.clientX - d.startX) > 3 || Math.abs(event.clientY - d.startY) > 3) d.moved = true;
    if (d.mode === "move") {
      let nx = Math.round(Math.max(0, Math.min(draft.width - 40, d.x + dx)));
      let ny = Math.round(Math.max(0, Math.min(draft.height - 40, d.y + dy)));
      let guideX: number | null = null;
      let guideY: number | null = null;
      const snap = 8;
      const targetsX = [0, Math.round((draft.width - block.width) / 2), draft.width - block.width];
      const targetsY = [0, Math.round((draft.height - block.height) / 2), draft.height - block.height];
      for (const target of targetsX) {
        if (Math.abs(nx - target) <= snap) {
          nx = target;
          guideX = target === 0 ? 0 : target + block.width / 2;
          break;
        }
      }
      for (const target of targetsY) {
        if (Math.abs(ny - target) <= snap) {
          ny = target;
          guideY = target === 0 ? 0 : target + block.height / 2;
          break;
        }
      }
      setSnapGuides({ x: guideX, y: guideY });
      updateBlock(d.id, { x: nx, y: ny }, false);
    } else {
      const dir = d.dir ?? "se";
      const minW = 60;
      const minH = 36;
      let nx = d.x;
      let ny = d.y;
      let nw = d.w;
      let nh = d.h;
      if (dir.includes("e")) nw = Math.max(minW, d.w + dx);
      if (dir.includes("s")) nh = Math.max(minH, d.h + dy);
      if (dir.includes("w")) {
        nx = d.x + dx;
        nw = d.w - dx;
        if (nw < minW) {
          nw = minW;
          nx = d.x + d.w - minW;
        }
        nx = Math.max(0, nx);
        nw = Math.min(draft.width - nx, d.x + d.w - nx);
      }
      if (dir.includes("n")) {
        ny = d.y + dy;
        nh = d.h - dy;
        if (nh < minH) {
          nh = minH;
          ny = d.y + d.h - minH;
        }
        ny = Math.max(0, ny);
        nh = Math.min(draft.height - ny, d.y + d.h - ny);
      }
      nw = Math.min(Math.max(minW, Math.round(nw)), draft.width - Math.round(nx));
      nh = Math.min(Math.max(minH, Math.round(nh)), draft.height - Math.round(ny));
      updateBlock(d.id, { x: Math.round(nx), y: Math.round(ny), width: nw, height: nh }, false);
    }
  };

  const endDrag = () => {
    const d = drag.current;
    if (d) {
      if (d.moved) {
        past.current.push(clone(draftRef.current));
        future.current = [];
      }
      drag.current = null;
    }
    setSnapGuides({ x: null, y: null });
  };

  const cancelAiEdit = () => {
    aiEditToken.current += 1;
    setAiBusy(false);
    setAiStartedAt(null);
    setAiError("");
    setNotice("已取消宿主 AI 修改");
  };

  const submitAiEdit = async () => {
    const instruction = aiInstruction.trim();
    if (!instruction || aiBusy) return;
    const token = aiEditToken.current + 1;
    aiEditToken.current = token;
    setAiStartedAt(Date.now());
    setAiBusy(true);
    setAiError("");
    try {
      const result = selected
        ? await store.aiEditCarouselBlock(pageIndex, selected.id, instruction)
        : await store.aiEditCarouselPage(pageIndex, instruction);
      if (token !== aiEditToken.current) return;
      if (!result.ok) {
        setAiError(result.error ?? "AI 修改失败，请重试。");
        return;
      }
      const latest = store.getState().carousel;
      if (latest && latest.id === draft.id) {
        past.current.push(clone(draftRef.current));
        future.current = [];
        setDraft(clone(latest));
        draftRef.current = clone(latest);
      }
      setAiInstruction("");
      setAiPresetOpen(false);
      setAiOpen(false);
      setNotice("宿主 AI 已完成二次修改");
    } catch (error) {
      if (token === aiEditToken.current) setAiError(error instanceof Error ? error.message : String(error));
    } finally {
      if (token === aiEditToken.current) {
        setAiBusy(false);
        setAiStartedAt(null);
      }
    }
  };

  const addText = (kind: "heading" | "subheading" | "body") => {
    const base = kind === "heading" ? 72 : kind === "subheading" ? 48 : 32;
    const block = textBlock({
      text: kind === "heading" ? "标题" : kind === "subheading" ? "小标题" : "在这里输入正文",
      x: 80,
      y: 220 + page.blocks.length * 40,
      width: draft.width - 160,
      height: kind === "body" ? 220 : 130,
      fontSize: Math.round((draft.width / 1080) * base),
      fontWeight: kind === "body" ? 500 : 800,
      color: draft.pages[pageIndex]?.background && /^#0|^#1|^#2/.test(draft.pages[pageIndex]!.background) ? "#f5f7fa" : "#11141a",
    });
    mutatePage((p) => ({ ...p, blocks: [...p.blocks, block] }));
    setSelectedId(block.id);
    setPageSelected(false);
    setPanel("text");
  };

  const addImage = () => {
    const block = imageBlock({
      x: 100,
      y: 300,
      width: draft.width - 200,
      height: Math.round(draft.height * 0.32),
      radius: 24,
      prompt: `${draft.title} 配图`,
      alt: "配图",
    });
    mutatePage((p) => ({ ...p, blocks: [...p.blocks, block] }));
    setSelectedId(block.id);
    setPageSelected(false);
    setPanel("image");
  };

  const uploadImage = (file: File | undefined) => {
    if (!file || !selected || selected.type !== "image") return;
    const reader = new FileReader();
    reader.onload = () => updateBlock(selected.id, { src: String(reader.result ?? ""), zoom: 1, focalX: 0.5, focalY: 0.5 });
    reader.readAsDataURL(file);
  };

  const generatePageImage = async () => {
    if (draft.pages.length === 0) return;
    setBusy("image");
    setNotice("正在调用宿主图片模型…");
    const target = selected?.type === "image" ? selected.id : undefined;
    const prompt = selected?.type === "image" ? selected.prompt : undefined;
    await store.saveCarousel(draftRef.current);
    await store.generateCarouselPageImage(pageIndex, prompt, target);
    const latest = store.getState().carousel;
    if (latest && latest.id === draft.id) {
      setDraft(clone(latest));
      draftRef.current = clone(latest);
    }
    if (store.getState().error) setNotice(store.getState().error!);
    else setNotice("配图已生成");
    setBusy(null);
  };

  const addPage = (afterIndex: number) => {
    mutate((current) => {
      const pages = [...current.pages];
      pages.splice(afterIndex + 1, 0, emptyPage(current.pages[afterIndex]?.background ?? "#f5f6f8"));
      return { ...current, pages };
    });
    setPageIndex(afterIndex + 1);
    setSelectedId(null);
  };

  const duplicatePage = (index: number) => {
    mutate((current) => {
      const copy = clone(current.pages[index]!);
      copy.id = blockId("p");
      copy.blocks = copy.blocks.map((b) => ({ ...clone(b), id: blockId(b.type === "text" ? "t" : "i") }));
      const pages = [...current.pages];
      pages.splice(index + 1, 0, copy);
      return { ...current, pages };
    });
    setPageIndex(index + 1);
  };

  const deletePage = (index: number) => {
    if (draft.pages.length <= 1) {
      setNotice("至少保留 1 页");
      return;
    }
    mutate((current) => ({ ...current, pages: current.pages.filter((_, i) => i !== index) }));
    setPageIndex(Math.max(0, Math.min(index, draft.pages.length - 2)));
    setSelectedId(null);
  };

  const movePage = (index: number, delta: number) => {
    const to = index + delta;
    if (to < 0 || to >= draft.pages.length) return;
    mutate((current) => {
      const pages = [...current.pages];
      const [item] = pages.splice(index, 1);
      pages.splice(to, 0, item!);
      return { ...current, pages };
    });
    setPageIndex(to);
  };

  const changeRatio = (ratio: CarouselDoc["ratio"]) => {
    mutate((current) => resizeCarouselDoc(current, ratio));
    setNotice(`已切换为 ${ratio} 画幅，内容已等比适配新画布`);
    window.setTimeout(() => fitScale(), 0);
  };

  const runExport = async (format: "png" | "jpg" | "html" | "pdf" | "zip" | "svg") => {
    setBusy(format);
    setNotice("正在导出…");
    try {
      await exportCarousel(draftRef.current, format);
      setNotice(`已导出 ${format.toUpperCase()}`);
    } catch (error) {
      setNotice(`导出失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(null);
    }
  };

  const exportProjectJson = () => {
    const blob = new Blob([JSON.stringify({ schemaVersion: 1, kind: "carousel", doc: draftRef.current }, null, 2)], { type: "application/json" });
    downloadBlob(`${draft.title.replace(/[\\/:*?"<>|]/g, "_")}-project.json`, blob);
    setNotice("已导出工程 JSON");
  };
  const exportSeriesPlan = () => {
    const title = draftRef.current.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40) || "图文";
    downloadBlob(`${title}-series-plan.json`, new Blob([buildSeriesPlan(draftRef.current)], { type: "application/json;charset=utf-8" }));
    setNotice("已导出系列计划 JSON");
  };
  const exportChecklist = () => {
    const title = draftRef.current.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40) || "图文";
    const md = buildCarouselChecklist(draftRef.current);
    downloadBlob(`${title}-交付自检.md`, new Blob([md], { type: "text/markdown;charset=utf-8" }));
    setNotice("已导出自检清单");
  };

  const pageStyle: CSSProperties = { width: draft.width, height: draft.height, background: page.background };
  const goPage = (delta: number) => {
    setPageIndex((i) => Math.max(0, Math.min(draft.pages.length - 1, i + delta)));
    setSelectedId(null);
    setPageSelected(false);
    setEditingId(null);
    setAiOpen(false);
  };
  const HANDLE_DEFS: Array<{ dir: ResizeDir; style: CSSProperties; cursor: string }> = [
    { dir: "nw", style: { left: -4, top: -4 }, cursor: "nwse-resize" },
    { dir: "n", style: { left: "50%", top: -4, marginLeft: -4 }, cursor: "ns-resize" },
    { dir: "ne", style: { right: -4, top: -4 }, cursor: "nesw-resize" },
    { dir: "e", style: { right: -4, top: "50%", marginTop: -4 }, cursor: "ew-resize" },
    { dir: "se", style: { right: -4, bottom: -4 }, cursor: "nwse-resize" },
    { dir: "s", style: { left: "50%", bottom: -4, marginLeft: -4 }, cursor: "ns-resize" },
    { dir: "sw", style: { left: -4, bottom: -4 }, cursor: "nesw-resize" },
    { dir: "w", style: { left: -4, top: "50%", marginTop: -4 }, cursor: "ew-resize" },
  ];
  const canPasteStyle = Boolean(selected && styleClipboard.current?.type === selected.type);
  const layerItems = useMemo(() => page.blocks.map((b) => ({ id: b.id, label: b.type === "text" ? `文字 · ${b.text.slice(0, 18) || "空白"}` : `图片 · ${b.alt || b.prompt || "图片"}` })), [page.blocks]);
  const pageJob = state.carouselPageJobs[page.id];
  const pageGenerating = state.carouselBusy === "plan" || state.carouselBusy === "image" || Boolean(pageJob) || Boolean(state.carouselPageBusy[page.id]);

  return (
    <div className={`vt-carousel-root vt-root absolute inset-0 z-[120] flex min-w-0 flex-col overflow-hidden bg-background text-foreground${inspectorOpen ? " vt-inspector-open" : ""}`}>
      <header className="flex h-12 min-w-0 shrink-0 flex-nowrap items-center gap-2 overflow-x-auto border-b border-[var(--vt-line-soft)] bg-[var(--vt-surface)] px-3 whitespace-nowrap [scrollbar-width:none]">
        <Button size="icon" variant="ghost" icon="close" title="关闭画布（自动保存）" aria-label="关闭图文画布" onClick={() => store.closeCarousel()} />
        <div className="vt-editor-title relative flex min-w-0 items-center">
          <span ref={titleMeasureRef} aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 px-1.5 text-[13px] font-bold whitespace-pre">{draft.title || "自动生成标题，可点击编辑"}</span>
          <TextInput
            value={draft.title}
            onChange={(e) => { autoTitleRef.current = ""; mutate((c) => ({ ...c, title: e.target.value }), false); }}
            aria-label="图文画布标题"
            title={draft.title || "自动生成标题，可编辑"}
            placeholder="自动生成标题，可点击编辑"
            style={{ width: `${Math.min(460, Math.max(92, titleWidth))}px` }}
            className="vt-editor-title-input min-w-0 max-w-full font-bold"
          />
        </div>
        <span className="mx-0.5 h-5 w-px shrink-0 bg-[var(--vt-line-soft)]" aria-hidden="true" />
        <div className="flex shrink-0 items-center gap-0.5">
          <Button size="icon" variant="ghost" icon="undo" title="撤销（⌘/Ctrl+Z）" aria-label="撤销" disabled={!past.current.length} onClick={undo} />
          <Button size="icon" variant="ghost" icon="redo" title="重做（⌘/Ctrl+Shift+Z）" aria-label="重做" disabled={!future.current.length} onClick={redo} />
        </div>
        <span className="mx-0.5 h-5 w-px shrink-0 bg-[var(--vt-line-soft)]" aria-hidden="true" />
        <SelectInput value={draft.ratio} onChange={(e) => changeRatio(e.target.value as CarouselDoc["ratio"])} aria-label="画幅" className="h-7 w-20 px-2 text-[11.5px]">
          {Object.keys(RATIO_SIZES).map((r) => <option key={r} value={r}>{r}</option>)}
        </SelectInput>
        {draft.referenceImages?.length ? (
          <Button
            size="sm"
            variant={comparing ? "primary" : "secondary"}
            icon="image"
            className="vt-compare-toggle shrink-0"
            aria-pressed={comparing}
            title="与解析原帖的参考图并排对比（只读）"
            onClick={() => setComparing((value) => !value)}
          >
            {comparing ? "关闭对比" : "对比参考"}
          </Button>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button size="icon" variant="ghost" icon="help" title="使用教程与快捷指引" aria-label="画布使用教程" aria-expanded={helpOpen} onClick={() => setHelpOpen((v) => !v)} />
          <Button size="icon" variant="ghost" icon="settings" title="属性面板" aria-label="打开属性面板" className="vt-narrow-only" onClick={() => setInspectorOpen((v) => !v)} />
          <Button variant="primary" icon="download" busy={busy === "png"} onClick={() => void runExport("png")}>导出 PNG</Button>
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1">
        {/* filmstrip */}
        <aside className="vt-editor-film flex w-36 shrink-0 flex-col border-r border-[var(--vt-line-soft)] bg-[var(--vt-surface)]">
          <div className="flex h-9 shrink-0 items-center gap-2 px-3">
            <span className="text-[12px] font-bold">页面</span>
            <span className="font-mono text-[11px] text-muted-foreground">{draft.pages.length}</span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2">
            {draft.pages.map((p, i) => {
              const heading = (p.blocks.find((b) => b.type === "text") as TextBlock | undefined)?.text ?? "";
              const active = i === pageIndex;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { setPageIndex(i); setSelectedId(null); setPageSelected(false); setEditingId(null); setAiOpen(false); }}
                  className="vt-film-item group flex w-full flex-col gap-1 rounded-lg p-1 text-left transition-colors hover:bg-[var(--vt-wash)]"
                  aria-current={active ? "true" : undefined}
                  title={`${i + 1}. ${heading}`}
                >
                  <div className="relative overflow-hidden rounded-[var(--vt-radius-control)]">
                    <PageMiniPreview doc={draft} page={p} width={104} />
                    {active ? <span className="absolute top-1 left-1 rounded bg-primary px-1 py-0.5 font-mono text-[11px] leading-none font-bold text-primary-foreground">{String(i + 1).padStart(2, "0")}</span> : null}
                  </div>
                  <span className="flex w-full items-center gap-1.5 px-0.5 text-[11px] leading-tight">
                    <span className={`font-mono ${active ? "text-[var(--vt-accent-ink)]" : "text-muted-foreground"}`}>{String(i + 1).padStart(2, "0")}</span>
                    <span className={`min-w-0 flex-1 truncate ${active ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{heading || `第 ${i + 1} 页`}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="shrink-0 border-t border-[var(--vt-line-soft)] px-2 py-1.5">
            <PageActionBar
              actions={[
                { key: "duplicate", label: "复制当前页", icon: "duplicate", onClick: () => duplicatePage(pageIndex) },
                { key: "up", label: "上移当前页", icon: "arrowUp", disabled: pageIndex === 0, onClick: () => movePage(pageIndex, -1) },
                { key: "down", label: "下移当前页", icon: "arrowDown", disabled: pageIndex === draft.pages.length - 1, onClick: () => movePage(pageIndex, 1) },
                { key: "delete", label: "删除当前页", icon: "trash", danger: true, onClick: () => deletePage(pageIndex) },
              ]}
            />
          </div>
        </aside>

        {/* stage + AI panel（限定在舞台列内，避免盖到胶片栏 / 属性栏） */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          ref={stageRef}
          className="relative min-h-0 min-w-0 flex-1 overflow-auto bg-[var(--vt-canvas)] px-4 pt-12 pb-4 sm:px-6 sm:pt-12 sm:pb-6"
          onPointerDown={(event) => { if (event.target === event.currentTarget) { setSelectedId(null); setPageSelected(false); setEditingId(null); setAiOpen(false); } }}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
        >
          {!progressMinimized && state.carouselBusy === "plan" ? (
            <div className="pointer-events-auto absolute left-1/2 top-4 z-30 w-[min(92%,420px)] -translate-x-1/2" onPointerDown={(event) => event.stopPropagation()}>
              <FlowProgress
                label="宿主 AI 正在生成完整图文内容"
                phase="当前先展示可编辑草稿，生成完成后自动替换"
                progress={0.45}
                startedAt={state.carouselPlanStartedAt ?? undefined}
                onMinimize={() => setProgressMinimized(true)}
                onCancel={() => store.cancelBatch()}
                compact
              />
            </div>
          ) : null}
          {!progressMinimized && (pageJob || state.carouselBusy === "image") ? (
            <div className="pointer-events-auto absolute left-1/2 top-4 z-30 w-[min(92%,430px)] -translate-x-1/2" onPointerDown={(event) => event.stopPropagation()}>
              <FlowProgress
                label={`第 ${pageIndex + 1} 页正在用宿主图片模型生成配图`}
                phase={pageJob?.phase ?? Object.values(state.carouselPageJobs).find((j) => j)?.phase ?? "模型生成中…"}
                progress={pageJob?.progress ?? 0.05}
                startedAt={pageJob?.startedAt}
                onMinimize={() => setProgressMinimized(true)}
                onCancel={() => store.cancelBatch()}
                compact
              />
            </div>
          ) : null}
          {progressMinimized && hasProgress ? (
            <button
              type="button"
              onClick={() => setProgressMinimized(false)}
              title="展开生成进度"
              aria-label="展开生成进度"
              className="vt-pop absolute top-3 right-3 z-30 flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-[11px] font-semibold text-foreground"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <span className="vt-flow-dot inline-flex size-2 rounded-full bg-primary" aria-hidden="true" />
              <span>生成中 {Math.round(Math.max(0.02, Math.min(1, pageJob?.progress ?? (state.carouselBusy === "plan" ? 0.45 : 0.05))) * 100)}%</span>
              <span className="text-muted-foreground">· 展开</span>
            </button>
          ) : null}
          <div className="mx-auto flex w-fit items-start justify-center gap-4">
            {comparing && draft.referenceImages?.length ? (
              <aside
                className="vt-compare-pane relative shrink-0 overflow-hidden rounded-[10px] bg-[var(--vt-inset)]"
                aria-label="参考图对比"
                style={{ width: draft.width * scale, height: draft.height * scale }}
              >
                <span className="pointer-events-none absolute top-2 left-2 z-10 rounded bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
                  参考图 · 第 {Math.min(pageIndex + 1, draft.referenceImages.length)}/{draft.referenceImages.length} 张 · 只读
                </span>
                {refImageFailed ? (
                  <div className="grid h-full w-full place-items-center px-4 text-center text-[12px] text-muted-foreground">参考图加载失败，可切换页码或稍后重试</div>
                ) : (
                  <img
                    src={draft.referenceImages[Math.min(pageIndex, draft.referenceImages.length - 1)]}
                    alt="原帖参考图"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="h-full w-full object-contain"
                    onError={() => setRefImageFailed(true)}
                  />
                )}
              </aside>
            ) : null}
          <div className="relative shrink-0" style={{ width: draft.width * scale, height: draft.height * scale }}>
            {pageSelected ? (
              <span className="pointer-events-none absolute -top-7 left-0 z-10 rounded-md bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">已选中整页 · 可用 AI 重排</span>
            ) : null}
            <div
              className={`vt-page-frame absolute inset-0 ${pageSelected ? "vt-page-selected" : ""}`}
              data-selected={pageSelected ? "true" : undefined}
            >
            <div
              style={{ ...pageStyle, borderRadius: Math.round(10 / Math.max(0.05, scale)), transform: `scale(${scale})`, transformOrigin: "top left", position: "absolute", left: 0, top: 0, overflow: "hidden", cursor: "default" }}
              data-carousel-page
              onPointerDown={(event) => {
                if ((event.target as HTMLElement).closest?.("[data-block-id]")) return;
                event.stopPropagation();
                setSelectedId(null);
                setPageSelected(true);
                setEditingId(null);
                setAiError("");
                setAiOpen(true);
              }}
            >
              {snapGuides.x !== null ? <span style={{ position: "absolute", left: snapGuides.x, top: 0, bottom: 0, width: 1, background: "var(--primary)", opacity: 0.7, pointerEvents: "none" }} /> : null}
              {snapGuides.y !== null ? <span style={{ position: "absolute", top: snapGuides.y, left: 0, right: 0, height: 1, background: "var(--primary)", opacity: 0.7, pointerEvents: "none" }} /> : null}
              {page.blocks.map((block) => {
                const isSelected = block.id === selectedId;
                return (
                  <div
                    key={block.id}
                    style={{ ...blockCss(block), cursor: editingId === block.id ? "text" : "move", outline: isSelected ? "3px solid var(--primary)" : undefined, outlineOffset: 2 }}
                    onDragOver={(event) => { if (block.type === "image") event.preventDefault(); }}
                    onDrop={(event) => {
                      if (block.type !== "image") return;
                      const file = event.dataTransfer?.files?.[0];
                      if (!file || !file.type.startsWith("image/")) return;
                      event.preventDefault();
                      event.stopPropagation();
                      if (file.size > 8 * 1024 * 1024) {
                        setNotice("图片超过 8MB，请压缩后再替换");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => updateBlock(block.id, { src: String(reader.result ?? ""), zoom: 1, focalX: 0.5, focalY: 0.5, fit: "cover" });
                      reader.readAsDataURL(file);
                    }}
                    onPointerDown={(event) => {
                      if (editingId === block.id) return;
                      event.stopPropagation();
                      setInspectorOpen(true);
                      startDrag(event, block, "move");
                    }}
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      if (block.type === "text") {
                        past.current.push(clone(draftRef.current));
                        future.current = [];
                        setEditingId(block.id);
                        setSelectedId(block.id);
                      } else if (block.type === "image" && block.src) {
                        setPreviewImg({ src: block.src, alt: block.alt || block.prompt || "图片预览" });
                      }
                    }}
                    data-block-id={block.id}
                    data-block-type={block.type}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setSelectedId(block.id);
                      setPageSelected(false);
                      setEditingId(null);
                      setInspectorOpen(true);
                      const maxX = (typeof window === "undefined" ? 1200 : window.innerWidth) - 176;
                      const maxY = (typeof window === "undefined" ? 800 : window.innerHeight) - 190;
                      setCtxMenu({ x: Math.max(8, Math.min(event.clientX, maxX)), y: Math.max(8, Math.min(event.clientY, maxY)), blockId: block.id });
                    }}
                  >
                    {block.type === "image" ? (
                      block.src ? (
                        <SmartImage
                          store={store}
                          src={block.src}
                          fallbackSrc={coverFor(block.alt || block.prompt || draft.title)}
                          alt={block.alt ?? ""}
                          draggable={false}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: block.fit,
                            objectPosition: `${Math.round((block.focalX ?? 0.5) * 100)}% ${Math.round((block.focalY ?? 0.5) * 100)}%`,
                            transform: `scale(${block.zoom ?? 1})`,
                            filter: block.filter,
                            display: "block",
                          }}
                        />
                      ) : (
                        pageGenerating ? (
                          <div className="vt-canvas-gen flex size-full flex-col items-center justify-center gap-4 px-8 text-center text-white">
                            <span className="vt-flow-dot inline-flex size-3 rounded-full bg-[var(--primary)]" aria-hidden="true" />
                            <span className="max-w-[85%] text-[30px] leading-snug font-extrabold">
                              {pageJob ? `正在生成配图 ${Math.round(Math.max(0.02, Math.min(1, pageJob.progress ?? 0.05)) * 100)}%` : state.carouselBusy === "plan" ? "宿主 AI 正在生成图文内容" : "正在提交配图任务"}
                            </span>
                            <span className="max-w-[80%] text-[20px] leading-relaxed text-white/75">
                              {pageJob?.phase ?? (state.carouselBusy === "plan" ? "当前先展示可编辑草稿，生成完成后自动替换" : "已提交宿主图片模型，请稍候…")}
                            </span>
                            <span className="mt-1 h-2 w-[62%] overflow-hidden rounded-full bg-white/15">
                              <i className="vt-flow-bar block h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.round((pageJob?.progress ?? (state.carouselBusy === "plan" ? 0.45 : 0.05)) * 100)}%` }} />
                            </span>
                          </div>
                        ) : (
                          <div className="flex size-full flex-col items-center justify-center gap-4 bg-[var(--vt-well)] px-8 text-center text-muted-foreground">
                            <Icon name="image" className="size-16 opacity-60" />
                            <span className="line-clamp-3 max-w-[85%] text-[28px] leading-snug font-bold text-foreground/70">{block.prompt || "点击右侧「AI 生成配图」或上传图片"}</span>
                            <span className="text-[20px] opacity-70">选中后在右侧「图片」面板生成或上传</span>
                          </div>
                        )
                      )
                    ) : editingId === block.id ? (
                      <textarea
                        data-block-textarea
                        autoFocus
                        value={block.text}
                        onChange={(e) => updateBlock(block.id, { text: e.target.value }, false)}
                        onBlur={() => { setEditingId(null); setEditingSelection(false); }}
                        onKeyDown={(e) => { if (e.key === "Escape") setEditingId(null); }}
                        onSelect={(e) => { const el = e.currentTarget; setEditingSelection(el.selectionStart !== el.selectionEnd); }}
                        onKeyUp={(e) => { const el = e.currentTarget; setEditingSelection(el.selectionStart !== el.selectionEnd); }}
                        onMouseUp={(e) => { const el = e.currentTarget; setEditingSelection(el.selectionStart !== el.selectionEnd); }}
                        onPointerDown={(e) => e.stopPropagation()}
                        aria-label="编辑文字"
                        style={{ width: "100%", height: "100%", border: 0, outline: 0, resize: "none", background: "transparent", color: "inherit", font: "inherit", lineHeight: "inherit", letterSpacing: "inherit", textAlign: "inherit", padding: 0 }}
                      />
                    ) : (
                      block.text
                    )}
                    {isSelected && editingId !== block.id ? (
                      <>
                        {HANDLE_DEFS.map((handle) => (
                          <span
                            key={handle.dir}
                            role="presentation"
                            className="vt-block-handle"
                            data-resize-dir={handle.dir}
                            onPointerDown={(event) => startDrag(event, block, "resize", handle.dir)}
                            style={{ ...handle.style, cursor: handle.cursor, pointerEvents: "auto" }}
                          />
                        ))}
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>
            </div>
            <CarouselQuickToolbar
              block={editingId === selected?.id && !editingSelection ? null : selected}
              pageSelected={pageSelected && !selected}
              scale={scale}
              pageWidth={draft.width * scale}
              pageHeight={draft.height * scale}
              onPatch={(patch) => { if (selected) updateBlock(selected.id, patch); }}
              onEditText={() => { if (selected?.type === "text") beginTextEdit(selected.id); }}
              onDuplicate={duplicateSelected}
              onDelete={deleteSelected}
              onAiEdit={() => { setAiError(""); setAiOpen(true); }}
              onPreviewImage={() => { if (selected?.type === "image" && selected.src) setPreviewImg({ src: selected.src, alt: selected.alt || selected.prompt || "图片预览" }); }}
              onAddText={() => addText("subheading")}
              onAddImage={addImage}
              onCopyStyle={copySelectedStyle}
              onPasteStyle={pasteSelectedStyle}
              canPasteStyle={canPasteStyle}
            />
            {selected?.type === "image" && cropId === selected.id ? (
              <>
                <div
                  data-crop-layer
                  role="group"
                  tabIndex={0}
                  aria-label="裁剪对齐区域：拖动或用方向键调整焦点"
                  className="absolute z-20 touch-none overflow-hidden rounded-[var(--vt-radius-control)] border-2 border-primary bg-black/20"
                  style={{ left: selected.x * scale, top: selected.y * scale, width: selected.width * scale, height: selected.height * scale, cursor: "grab" }}
                  onKeyDown={(event) => {
                    const step = event.shiftKey ? 0.1 : 0.02;
                    let fx = selected.focalX ?? 0.5;
                    let fy = selected.focalY ?? 0.5;
                    if (event.key === "ArrowLeft") fx -= step;
                    else if (event.key === "ArrowRight") fx += step;
                    else if (event.key === "ArrowUp") fy -= step;
                    else if (event.key === "ArrowDown") fy += step;
                    else return;
                    event.preventDefault();
                    event.stopPropagation();
                    updateBlock(selected.id, {
                      focalX: Math.max(0, Math.min(1, Math.round(fx * 100) / 100)),
                      focalY: Math.max(0, Math.min(1, Math.round(fy * 100) / 100)),
                    });
                  }}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
                    cropDrag.current = {
                      id: selected.id,
                      startX: event.clientX,
                      startY: event.clientY,
                      fx: selected.focalX ?? 0.5,
                      fy: selected.focalY ?? 0.5,
                      boxW: Math.max(1, selected.width * scale),
                      boxH: Math.max(1, selected.height * scale),
                      moved: false,
                    };
                  }}
                  onPointerMove={(event) => {
                    const dragState = cropDrag.current;
                    if (!dragState) return;
                    const dx = event.clientX - dragState.startX;
                    const dy = event.clientY - dragState.startY;
                    if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) return;
                    if (!dragState.moved) {
                      dragState.moved = true;
                      past.current.push(clone(draftRef.current));
                      future.current = [];
                    }
                    const patch: Partial<ImageBlock> = {
                      focalX: Math.max(0, Math.min(1, Math.round((dragState.fx - dx / dragState.boxW) * 1000) / 1000)),
                      focalY: Math.max(0, Math.min(1, Math.round((dragState.fy - dy / dragState.boxH) * 1000) / 1000)),
                    };
                    if (selected.fit === "cover") patch.zoom = Math.max(1.05, selected.zoom ?? 1);
                    updateBlock(dragState.id, patch, false);
                  }}
                  onPointerUp={() => { cropDrag.current = null; }}
                  onPointerCancel={() => { cropDrag.current = null; }}
                >
                  <span className="pointer-events-none absolute inset-0 grid place-items-center">
                    <span className="rounded bg-black/60 px-2 py-1 text-[11px] font-semibold text-white">拖动图片调整裁剪焦点 · 完成后点「完成裁剪」</span>
                  </span>
                </div>
                <div
                  role="toolbar"
                  aria-label="裁剪对齐"
                  className="vt-pop absolute z-30 flex items-center gap-1 rounded-[var(--vt-radius-control)] bg-card px-1 py-1"
                  style={{ left: Math.max(2, Math.min(selected.x * scale, Math.max(2, draft.width * scale - 220))), top: Math.min(Math.max(2, draft.height * scale - 36), selected.y * scale + selected.height * scale + 8) }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <Button size="sm" variant={selected.fit === "cover" ? "primary" : "ghost"} className="h-6 px-2 text-[11px]" aria-pressed={selected.fit === "cover"} onClick={() => updateBlock(selected.id, { fit: "cover" })}>裁剪填满</Button>
                  <Button size="sm" variant={selected.fit === "contain" ? "primary" : "ghost"} className="h-6 px-2 text-[11px]" aria-pressed={selected.fit === "contain"} onClick={() => updateBlock(selected.id, { fit: "contain" })}>完整显示</Button>
                  <Button size="sm" variant="secondary" className="h-6 px-2 text-[11px]" onClick={() => setCropId(null)}>完成裁剪</Button>
                </div>
              </>
            ) : null}
          </div>
          </div>
        </div>

                {aiOpen ? (
        <div className="vt-pop absolute bottom-3 left-1/2 z-[60] w-[min(calc(100%-24px),560px)] -translate-x-1/2 rounded-2xl bg-card p-2.5" onPointerDown={(event) => event.stopPropagation()}>
          <div className="flex items-center gap-2 px-1 pb-1.5">
            <Icon name="spark" className="size-3.5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold">让宿主 AI 修改</span>
            <span className="shrink-0 rounded bg-[var(--vt-inset)] px-1.5 py-0.5 text-[11px] text-muted-foreground">{selected ? (selected.type === "text" ? "文字块" : "图片块") : `整页 · 第 ${pageIndex + 1} 页`}</span>
            <Button size="icon" variant="ghost" className="size-6" icon="close" title="关闭 AI 修改" onClick={() => { setAiOpen(false); setAiPresetOpen(false); setAiError(""); }} aria-label="关闭 AI 修改" />
          </div>
          <div className="relative">
            {aiPresetOpen && aiPresets.length ? (
              <div role="listbox" aria-label="推荐指令" className="vt-pop absolute bottom-full left-0 z-10 mb-1.5 max-h-52 w-full overflow-y-auto rounded-xl bg-card p-1.5">
                {aiPresets.map((preset, index) => (
                  <button
                    key={preset}
                    type="button"
                    role="option"
                    aria-selected={aiInstruction === preset}
                    disabled={aiBusy}
                    onClick={() => { setAiInstruction(preset); setAiPresetOpen(false); aiInputRef.current?.focus(); }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition-colors ${aiInstruction === preset ? "bg-[var(--vt-accent-soft)] font-semibold text-[var(--vt-accent-ink)]" : "text-foreground hover:bg-[var(--vt-wash)]"}`}
                  >
                    <span className="min-w-0 flex-1 truncate">{preset}</span>
                    {index === 0 ? <span className="shrink-0 rounded bg-[var(--vt-inset)] px-1 py-0.5 font-mono text-[11px] text-muted-foreground">Tab</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="vt-ai-composer rounded-2xl bg-[var(--vt-inset)] p-2">
              <textarea
                ref={aiInputRef}
                value={aiInstruction}
                onChange={(e) => setAiInstruction(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Tab" && !e.shiftKey && !aiBusy && aiPresets.length) {
                    e.preventDefault();
                    const index = aiPresets.indexOf(aiInstruction);
                    const next = aiPresets[(index + 1) % aiPresets.length] ?? aiPresets[0];
                    if (next) setAiInstruction(next);
                    setAiPresetOpen(false);
                    return;
                  }
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    void submitAiEdit();
                    return;
                  }
                  if (e.key === "Escape") setAiOpen(false);
                }}
                rows={2}
                aria-label="AI 修改说明"
                placeholder={selected ? (selected.type === "text" ? "描述想怎么改这段文字…" : "描述想怎么改这张图片…") : "描述想怎么重排这一页…"}
                className="vt-ai-input min-h-9 w-full px-1 py-0.5 text-[13px] leading-relaxed"
              />
              {aiError ? <p className="mt-1 mb-0 px-1 text-[12px] text-red-500 dark:text-red-400">{aiError}</p> : null}
              <div className="mt-1 flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  icon="spark"
                  aria-expanded={aiPresetOpen}
                  aria-haspopup="listbox"
                  aria-label="预设提示词"
                  title="选择预设提示词（Tab 直接填入第一条推荐）"
                  onClick={() => setAiPresetOpen((value) => !value)}
                >
                  预设
                </Button>
                <Button
                  size="sm"
                  variant={aiBusy ? "secondary" : "primary"}
                  className="group ml-auto h-7 rounded-full px-2"
                  icon={aiBusy ? "close" : "arrowUp"}
                  disabled={!aiBusy && !aiInstruction.trim()}
                  aria-label={aiBusy ? "取消生成" : "发送给宿主 AI"}
                  title={aiBusy ? "取消生成" : "发送给宿主 AI（⌘/Ctrl+Enter）"}
                  onClick={() => { if (aiBusy) cancelAiEdit(); else void submitAiEdit(); }}
                >
                  <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-150 group-hover:max-w-16 group-hover:opacity-100 group-focus-visible:max-w-16 group-focus-visible:opacity-100">{aiBusy ? "取消" : "发送"}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
        ) : null}
        </div>

        {/* inspector */}
        <aside className="vt-editor-inspector flex w-64 shrink-0 flex-col border-l border-[var(--vt-line-soft)] bg-[var(--vt-surface)]">
          <div className="vt-narrow-only w-full shrink-0 items-center justify-between border-b border-[var(--vt-line-soft)] px-3 py-2 text-[12px] font-bold">
            <span>属性面板</span>
            <Button size="icon" variant="ghost" icon="close" title="关闭属性面板" aria-label="关闭属性面板" onClick={() => setInspectorOpen(false)} />
          </div>
          <div role="tablist" aria-label="属性面板" className="vt-tabs mx-2 mt-2 flex min-w-0 shrink-0 gap-0.5 rounded-lg p-1">
            {([["text", "文本"], ["image", "图片"], ["page", "页面"], ["layers", "图层"], ["export", "导出"]] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={panel === key} onClick={() => setPanel(key)} className={`min-w-0 flex-1 rounded-md px-1 py-1.5 text-[11.5px] font-semibold whitespace-nowrap transition-colors ${panel === key ? "font-bold text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
            ))}
          </div>
          <div className="flex min-w-0 shrink-0 items-center gap-2 px-3.5 pt-2.5 text-[11px] text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">
              {selected
                ? selected.type === "text"
                  ? `选中元素 · 文字「${selected.text.slice(0, 14) || "空白"}」`
                  : `选中元素 · 图片「${selected.alt || selected.prompt || "图片"}」`
                : pageSelected
                  ? "选中元素 · 整页"
                  : "未选择元素 · 点击舞台中的文字或图片"}
            </span>
            {selected ? (
              <span className="shrink-0 rounded-[var(--vt-radius-tile)] bg-[var(--vt-accent-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--vt-accent-ink)]">{selected.type === "text" ? "文字" : "图片"}</span>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {panel === "text" ? (
              <div className="flex flex-col gap-2.5">
                <div className="grid gap-1.5 [grid-template-columns:repeat(auto-fit,minmax(64px,1fr))]">
                  <Button variant="secondary" onClick={() => addText("heading")}>+ 大标题</Button>
                  <Button variant="secondary" onClick={() => addText("subheading")}>+ 小标题</Button>
                  <Button variant="secondary" onClick={() => addText("body")}>+ 正文</Button>
                </div>
                {selected?.type === "text" ? (
                  <>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">文字内容<TextArea value={selected.text} onChange={(e) => updateBlock(selected.id, { text: e.target.value })} rows={4} /></label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">字号
                        <TextInput type="number" value={selected.fontSize} onChange={(e) => updateBlock(selected.id, { fontSize: Math.max(12, Number(e.target.value) || 12) })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">行高
                        <TextInput type="number" step="0.05" value={selected.lineHeight} onChange={(e) => updateBlock(selected.id, { lineHeight: Math.max(0.8, Number(e.target.value) || 1.3) })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">字重
                        <SelectInput value={String(selected.fontWeight)} onChange={(e) => updateBlock(selected.id, { fontWeight: Number(e.target.value) })}>
                          {[400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
                        </SelectInput>
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">字体
                        <SelectInput value={selected.fontFamily} onChange={(e) => updateBlock(selected.id, { fontFamily: e.target.value })}>
                          <option value="system">黑体 / 系统</option>
                          <option value="serif">宋体 / 衬线</option>
                          <option value="hand">楷体 / 手写</option>
                          <option value="mono">等宽</option>
                        </SelectInput>
                      </label>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-[12px] text-muted-foreground">文字色 <input type="color" value={selected.color.startsWith("#") ? selected.color : "#11141a"} onChange={(e) => updateBlock(selected.id, { color: e.target.value })} className="h-6 w-8 cursor-pointer rounded-[var(--vt-radius-tile)] border-0 bg-transparent" /></label>
                      <label className="flex items-center gap-1.5 text-[12px] text-muted-foreground">底色 <input type="color" value={selected.background?.startsWith("#") ? selected.background : "#ffffff"} onChange={(e) => updateBlock(selected.id, { background: e.target.value })} className="h-6 w-8 cursor-pointer rounded-[var(--vt-radius-tile)] border-0 bg-transparent" /></label>
                    </div>
                    <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                      文字色快捷
                      <div className="flex flex-wrap gap-1">
                        {Array.from(new Set([...TEXT_COLOR_SWATCHES, ...docColors])).map((colorItem) => (
                          <button key={colorItem} type="button" aria-label={`文字色 ${colorItem}`} aria-pressed={selected.color.toLowerCase() === colorItem} onClick={() => updateBlock(selected.id, { color: colorItem })} className="size-5 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)]" style={{ background: colorItem }} />
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                      底色快捷
                      <div className="flex flex-wrap gap-1">
                        <button type="button" aria-label="文字无底色" aria-pressed={!selected.background} onClick={() => updateBlock(selected.id, { background: undefined })} className="h-5 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)] bg-transparent px-1.5 text-[11px] text-muted-foreground">无</button>
                        {Array.from(new Set(["#ffffff", "#f5f6f8", "#11141a", ...docColors])).map((colorItem) => (
                          <button key={colorItem} type="button" aria-label={`文字底色 ${colorItem}`} aria-pressed={selected.background?.toLowerCase() === colorItem} onClick={() => updateBlock(selected.id, { background: colorItem })} className="size-5 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)]" style={{ background: colorItem }} />
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {([["left", "alignLeft", "左对齐"], ["center", "alignCenter", "居中对齐"], ["right", "alignRight", "右对齐"]] as const).map(([a, icon, label]) => (
                        <Button key={a} size="sm" variant={selected.align === a ? "primary" : "secondary"} className="flex-1" icon={icon} aria-label={label} aria-pressed={selected.align === a} onClick={() => updateBlock(selected.id, { align: a })}>{a === "left" ? "左" : a === "center" ? "中" : "右"}</Button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">内边距
                        <TextInput type="number" value={selected.padding ?? 0} onChange={(e) => updateBlock(selected.id, { padding: Math.max(0, Number(e.target.value) || 0) })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">圆角
                        <TextInput type="number" value={selected.radius ?? 0} onChange={(e) => updateBlock(selected.id, { radius: Math.max(0, Number(e.target.value) || 0) })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">字距（px）
                        <TextInput type="number" step="0.5" value={selected.letterSpacing ?? 0} onChange={(e) => updateBlock(selected.id, { letterSpacing: Number(e.target.value) || 0 })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">不透明度 {Math.round((selected.opacity ?? 1) * 100)}%
                        <input type="range" min={0} max={100} step={1} value={Math.round((selected.opacity ?? 1) * 100)} onChange={(e) => updateBlock(selected.id, { opacity: Number(e.target.value) / 100 })} aria-label="文字不透明度" />
                      </label>
                    </div>
                                        <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                      对齐到页面
                      <div className="grid grid-cols-3 gap-1">
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("left")}>左</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("center-x")}>水平居中</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("right")}>右</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("top")}>上</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("center-y")}>垂直居中</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("bottom")}>下</Button>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <Button variant="secondary" className="flex-1" icon="copy" title="复制样式（Alt+C）" onClick={copySelectedStyle}>复制样式</Button>
                      <Button variant="secondary" className="flex-1" title="粘贴样式（Alt+V）" disabled={!canPasteStyle} onClick={pasteSelectedStyle}>粘贴样式</Button>
                    </div>
                    <div className="flex gap-1.5"><Button className="flex-1" icon="copy" onClick={duplicateSelected}>复制</Button><Button className="flex-1" variant="ghost" onClick={deleteSelected}>删除</Button></div>
                  </>
                ) : (
                  <p className="m-0 text-[12px] text-muted-foreground">选中文字块后可改字号、字重、对齐与颜色。</p>
                )}
              </div>
            ) : panel === "image" ? (
              <div className="flex flex-col gap-2.5">
                <Button variant="secondary" icon="image" onClick={addImage}>+ 添加图片块</Button>
                {selected?.type === "image" ? (
                  <>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">图片地址（https / data URL）<TextInput value={selected.src} onChange={(e) => updateBlock(selected.id, { src: e.target.value })} placeholder="https://… 或上传" /></label>
                    <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[var(--vt-inset)] px-2.5 py-1.5 text-[12px] font-semibold hover:bg-[var(--vt-wash)]">
                      本地上传图片<input type="file" accept="image/*" className="hidden" onChange={(e) => uploadImage(e.target.files?.[0])} />
                    </label>
                    <div className="flex gap-1.5">
                      <Button variant={cropId === selected.id ? "primary" : "secondary"} className="flex-1" icon="image" aria-pressed={cropId === selected.id} onClick={() => setCropId(cropId === selected.id ? null : selected.id)}>{cropId === selected.id ? "完成裁剪" : "裁剪对齐"}</Button>
                      <Button variant="secondary" className="flex-1" onClick={() => updateBlock(selected.id, { zoom: 1, focalX: 0.5, focalY: 0.5 })}>重置裁剪</Button>
                    </div>
                    {docImages.filter((srcItem) => srcItem !== selected.src).length ? (
                      <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                        替换为本文档已有图片
                        <div className="grid grid-cols-4 gap-1.5">
                          {docImages.filter((srcItem) => srcItem !== selected.src).slice(0, 8).map((srcItem) => (
                            <button key={srcItem} type="button" title="替换图片" aria-label="替换为已有图片" onClick={() => updateBlock(selected.id, { src: srcItem, zoom: 1, focalX: 0.5, focalY: 0.5 })} className="aspect-square overflow-hidden rounded-[var(--vt-radius-tile)] bg-[var(--vt-inset)]">
                              <img src={srcItem} alt="" className="h-full w-full object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {selected.src ? (
                      <Button variant="secondary" icon="image" onClick={() => setPreviewImg({ src: selected.src, alt: selected.alt || selected.prompt || "图片预览" })}>预览大图（也可双击画布图片）</Button>
                    ) : null}
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">填充方式
                        <SelectInput value={selected.fit} onChange={(e) => updateBlock(selected.id, { fit: e.target.value as ImageBlock["fit"] })}>
                          <option value="cover">裁剪填满 cover</option>
                          <option value="contain">完整显示 contain</option>
                        </SelectInput>
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">圆角
                        <TextInput type="number" value={selected.radius ?? 0} onChange={(e) => updateBlock(selected.id, { radius: Math.max(0, Number(e.target.value) || 0) })} />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">缩放（裁剪放大）
                        <TextInput type="number" step="0.1" min={1} max={3} value={selected.zoom ?? 1} onChange={(e) => updateBlock(selected.id, { zoom: Math.min(3, Math.max(1, Number(e.target.value) || 1)) })} />
                      </label>
                      <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                        裁剪焦点
                        <div className="grid grid-cols-3 gap-1">
                          {([
                            [0, 0, "arrowUpLeft", "左上"], [0.5, 0, "arrowUp", "上"], [1, 0, "arrowUpRight", "右上"],
                            [0, 0.5, "arrowLeft", "左"], [0.5, 0.5, "dot", "居中"], [1, 0.5, "arrowRight", "右"],
                            [0, 1, "arrowDownLeft", "左下"], [0.5, 1, "arrowDown", "下"], [1, 1, "arrowDownRight", "右下"],
                          ] as const).map(([fx, fy, icon, label]) => (
                            <button
                              key={`${fx}-${fy}`}
                              type="button"
                              aria-label={`裁剪焦点 ${label}`}
                              title={`裁剪焦点：${label}`}
                              onClick={() => updateBlock(selected.id, { focalX: fx, focalY: fy })}
                              className={`flex h-6 items-center justify-center rounded bg-[var(--vt-inset)] transition-colors ${(selected.focalX ?? 0.5) === fx && (selected.focalY ?? 0.5) === fy ? "bg-[var(--vt-accent-soft)] text-[var(--vt-accent-ink)]" : "text-muted-foreground hover:bg-[var(--vt-well)] hover:text-foreground"}`}
                            >
                              <Icon name={icon} className="size-3.5" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">滤镜
                      <SelectInput value={selected.filter ?? ""} onChange={(e) => updateBlock(selected.id, { filter: e.target.value || undefined })} aria-label="图片滤镜">
                        <option value="">无</option>
                        <option value="grayscale(1)">黑白</option>
                        <option value="sepia(0.55) contrast(1.05)">复古暖色</option>
                        <option value="contrast(1.18) saturate(1.15)">鲜明高对比</option>
                        <option value="brightness(1.08) saturate(0.9) blur(1px)">柔和氛围</option>
                      </SelectInput>
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">不透明度 {Math.round((selected.opacity ?? 1) * 100)}%
                      <input type="range" min={0} max={100} step={1} value={Math.round((selected.opacity ?? 1) * 100)} onChange={(e) => updateBlock(selected.id, { opacity: Number(e.target.value) / 100 })} aria-label="图片不透明度" />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">AI 画面提示词
                      <TextArea value={selected.prompt ?? ""} onChange={(e) => updateBlock(selected.id, { prompt: e.target.value })} rows={3} />
                    </label>
                    <Button variant="primary" icon="spark" busy={busy === "image"} onClick={() => void generatePageImage()}>用宿主图片模型生成配图</Button>
                    <div className="grid grid-cols-3 gap-1">
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("left")}>左</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("center-x")}>水平居中</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("right")}>右</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("top")}>上</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("center-y")}>垂直居中</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("bottom")}>下</Button>
                    </div>
                    <div className="flex gap-1.5">
                      <Button variant="secondary" className="flex-1" icon="copy" title="复制样式（Alt+C）" onClick={copySelectedStyle}>复制样式</Button>
                      <Button variant="secondary" className="flex-1" title="粘贴样式（Alt+V）" disabled={!canPasteStyle} onClick={pasteSelectedStyle}>粘贴样式</Button>
                    </div>
                    <div className="flex gap-1.5"><Button className="flex-1" icon="copy" onClick={duplicateSelected}>复制</Button><Button className="flex-1" variant="ghost" onClick={deleteSelected}>删除</Button></div>
                  </>
                ) : (
                  <p className="m-0 text-[12px] text-muted-foreground">选中图片块后可替换、裁剪、调色或生成配图。</p>
                )}
                <Button icon="spark" busy={busy === "image"} onClick={() => void generatePageImage()}>为当前页生成 / 更新配图</Button>
              </div>
            ) : panel === "page" ? (
              <div className="flex flex-col gap-3">
                {state.carouselPageJobs[page.id] ? (
                  <FlowProgress
                    label={`第 ${pageIndex + 1} 页配图生成中`}
                    phase={state.carouselPageJobs[page.id]?.phase}
                    progress={state.carouselPageJobs[page.id]?.progress ?? 0.05}
                    startedAt={state.carouselPageJobs[page.id]?.startedAt}
                    compact
                  />
                ) : null}
                <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                  页面背景快捷
                  <div className="flex flex-wrap gap-1">
                    {Array.from(new Set(["#ffffff", "#f5f6f8", "#11141a", "#f1ece3", "#0c1424", "#e9efe6", "#fbf0f2", ...pageBgColors])).map((colorItem) => (
                      <button key={colorItem} type="button" aria-label={`页面背景 ${colorItem}`} aria-pressed={page.background.toLowerCase() === colorItem} onClick={() => mutatePage((p) => ({ ...p, background: colorItem }))} className="size-5 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)]" style={{ background: colorItem }} />
                    ))}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[12px] text-muted-foreground">页面背景 <input type="color" value={page.background.startsWith("#") ? page.background : "#f5f6f8"} onChange={(e) => mutatePage((p) => ({ ...p, background: e.target.value }))} className="h-7 w-10 cursor-pointer rounded-[var(--vt-radius-tile)] border-0 bg-transparent" /></label>
                <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">画幅比例<SelectInput value={draft.ratio} onChange={(e) => changeRatio(e.target.value as CarouselDoc["ratio"])}>{Object.keys(RATIO_SIZES).map((r) => <option key={r} value={r}>{r}</option>)}</SelectInput></label>
                <p className="m-0 text-[11px] text-muted-foreground">画布 {draft.width}×{draft.height} · {draft.pages.length} 页</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button variant="secondary" onClick={() => addPage(pageIndex)}>+ 新页</Button>
                  <Button variant="secondary" onClick={() => duplicatePage(pageIndex)}>复制当前页</Button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button variant="secondary" onClick={() => distributeBlocks("x")}>图层水平均分</Button>
                  <Button variant="secondary" onClick={() => distributeBlocks("y")}>图层垂直均分</Button>
                </div>
                <Button
                  variant="primary"
                  icon="spark"
                  busy={busy === "all-images"}
                  onClick={async () => {
                    setBusy("all-images");
                    setNotice("正在按缺失页面批量生成配图…");
                    await store.saveCarousel(draftRef.current);
                    await store.generateAllCarouselImages();
                    const latest = store.getState().carousel;
                    if (latest && latest.id === draft.id) {
                      setDraft(clone(latest));
                      draftRef.current = clone(latest);
                    }
                    setNotice(store.getState().error ?? "批量配图完成");
                    setBusy(null);
                  }}
                >
                  批量生成全部缺图页面
                </Button>
                <Button variant="ghost" onClick={() => deletePage(pageIndex)}>删除当前页</Button>
              </div>
            ) : panel === "layers" ? (
              <div className="flex flex-col gap-1.5">
                {layerItems.length ? layerItems.map((item, i) => {
                  const block = page.blocks.find((b) => b.id === item.id)!;
                  return (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => { dragLayer.current = i; }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const from = dragLayer.current;
                        dragLayer.current = null;
                        if (from === null || from === i) return;
                        mutatePage((p) => {
                          const blocks = [...p.blocks];
                          const [moved] = blocks.splice(from, 1);
                          blocks.splice(i, 0, moved!);
                          return { ...p, blocks };
                        });
                      }}
                      onDragEnd={() => { dragLayer.current = null; }}
                      className={`flex cursor-grab items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors ${item.id === selectedId ? "bg-[var(--vt-accent-soft)]" : "bg-[var(--vt-inset)] hover:bg-[var(--vt-well)]"}`}
                    >
                      <button type="button" className="min-w-0 flex-1 truncate rounded px-0.5 text-left text-[12px] hover:text-[var(--vt-accent-ink)]" onClick={() => { setSelectedId(item.id); setPanel(block.type === "image" ? "image" : "text"); }}>{item.label}</button>
                      <Button size="icon" variant="ghost" icon="arrowUp" className="size-6" aria-label="上移图层" title="上移图层" disabled={i === page.blocks.length - 1} onClick={() => mutatePage((p) => { const blocks = [...p.blocks]; const [b] = blocks.splice(i, 1); blocks.splice(Math.min(blocks.length, i + 1), 0, b!); return { ...p, blocks }; })} />
                      <Button size="icon" variant="ghost" icon="arrowDown" className="size-6" aria-label="下移图层" title="下移图层" disabled={i === 0} onClick={() => mutatePage((p) => { const blocks = [...p.blocks]; const [b] = blocks.splice(i, 1); blocks.splice(Math.max(0, i - 1), 0, b!); return { ...p, blocks }; })} />
                      <Button size="icon" variant="ghost" icon="close" className="size-6 text-red-600 dark:text-red-400" aria-label="删除图层" title="删除图层" onClick={() => { setSelectedId(item.id); mutatePage((p) => ({ ...p, blocks: p.blocks.filter((b) => b.id !== item.id) })); }} />
                    </div>
                  );
                }) : <p className="text-[12px] text-muted-foreground">这一页还没有图层。</p>}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="m-0 text-[11px] text-muted-foreground">图片需为浏览器可读来源：上传、宿主生成或允许跨域 https。</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["png", "jpg", "svg", "html", "pdf", "zip"] as const).map((fmt) => (
                    <Button key={fmt} variant={fmt === "zip" ? "primary" : "secondary"} busy={busy === fmt} onClick={() => void runExport(fmt)}>
                      导出 {fmt.toUpperCase()}
                    </Button>
                  ))}
                </div>
                <Button variant="secondary" icon="download" onClick={exportProjectJson}>导出工程 JSON</Button>
                <Button variant="secondary" icon="download" onClick={exportSeriesPlan}>系列计划 JSON</Button>
                <Button variant="secondary" icon="download" onClick={exportChecklist}>交付自检 MD</Button>
                <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[var(--vt-inset)] px-2.5 py-1.5 text-[12px] font-semibold hover:bg-[var(--vt-wash)]">
                  导入工程 JSON
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void file.text().then((text) => {
                        try {
                          const parsed = JSON.parse(text) as { doc?: unknown } | unknown;
                          const raw = (parsed && typeof parsed === "object" && "doc" in parsed ? (parsed as { doc?: unknown }).doc : parsed) as Partial<CarouselDoc>;
                          if (!raw || !Array.isArray(raw.pages) || !raw.pages.length) throw new Error("文件里没有 pages");
                          const next: CarouselDoc = {
                            id: raw.id || draft.id,
                            title: String(raw.title || "导入的图文"),
                            ratio: raw.ratio && raw.ratio in RATIO_SIZES ? raw.ratio : draft.ratio,
                            width: Number(raw.width) || draft.width,
                            height: Number(raw.height) || draft.height,
                            templateId: raw.templateId,
                            templateName: raw.templateName,
                            pages: raw.pages as CarouselPage[],
                            updatedAt: Date.now(),
                          };
                          past.current.push(clone(draftRef.current));
                          future.current = [];
                          setDraft(next);
                          draftRef.current = next;
                          void store.saveCarousel(next);
                          setPageIndex(0);
                          setSelectedId(null);
                          setNotice("已导入工程");
                        } catch (error) {
                          setNotice(`导入失败：${error instanceof Error ? error.message : String(error)}`);
                        }
                      });
                    }}
                  />
                </label>
                <Button variant="secondary" icon="copy" onClick={() => void store.copyText(buildHtmlExport(draftRef.current))}>复制 HTML</Button>
                <Button variant="ghost" icon="download" onClick={() => downloadBlob(`${draft.title || "图文"}.html`, new Blob([buildHtmlExport(draftRef.current)], { type: "text/html" }))}>快速下载 HTML</Button>
                <p className="m-0 text-[11px] text-muted-foreground">ZIP 含每页 PNG、工程 JSON 与 HTML。</p>
              </div>
            )}
          </div>
        </aside>
      </div>
      <footer className="flex h-10 min-w-0 shrink-0 items-center gap-2 overflow-hidden border-t border-[var(--vt-line-soft)] bg-[var(--vt-surface)] px-3 text-[11px] leading-none text-muted-foreground">
        {aiBusy ? (
          <span role="status" aria-live="polite" className="flex min-w-0 flex-1 items-center gap-2">
            <span className="relative h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-[var(--vt-well)]">
              <i className="vt-flow-bar absolute inset-y-0 left-0 w-1/2 rounded-full bg-primary" />
            </span>
            <span className="min-w-0 truncate font-semibold text-foreground">宿主 AI 正在修改{selected ? (selected.type === "text" ? "文字" : "图片") : "本页"} · 已用时 {Math.max(0, Math.round((clockNow - (aiStartedAt ?? clockNow)) / 1000))}s</span>
          </span>
        ) : (pageJob || state.carouselBusy === "plan" || state.carouselBusy === "image") ? (
          <button
            type="button"
            aria-live="polite"
            aria-label="底部展开生成进度"
            title="点击查看生成进度"
            onClick={() => setProgressMinimized(false)}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left"
          >
            <span className="relative h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-[var(--vt-well)]">
              <i className="vt-flow-bar absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${Math.round(Math.max(0.04, Math.min(1, pageJob?.progress ?? (state.carouselBusy === "plan" ? 0.45 : 0.05))) * 100)}%` }} />
            </span>
            <span className="min-w-0 truncate font-semibold text-foreground">
              {pageJob ? `第 ${pageIndex + 1} 页配图生成中` : state.carouselBusy === "plan" ? "宿主 AI 正在生成图文" : "正在生成配图"} · {Math.round(Math.max(0.04, Math.min(1, pageJob?.progress ?? (state.carouselBusy === "plan" ? 0.45 : 0.05))) * 100)}%
            </span>
            {progressMinimized ? <span className="shrink-0 text-muted-foreground">· 点击展开</span> : null}
          </button>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className={`size-1.5 shrink-0 rounded-full ${notice ? "bg-primary" : "bg-emerald-500/70"}`} aria-hidden="true" />
            <span className="min-w-0 truncate" title={notice || "修改自动保存在本地"}>{notice || "已自动保存"}</span>
            {selected ? (
              <span className="hidden shrink-0 rounded bg-[var(--vt-inset)] px-1.5 py-0.5 text-[11px] font-semibold text-foreground sm:inline-flex">
                {selected.type === "text" ? "已选文字" : "已选图片"}
              </span>
            ) : pageSelected ? (
              <span className="hidden shrink-0 rounded bg-[var(--vt-inset)] px-1.5 py-0.5 text-[11px] font-semibold text-foreground sm:inline-flex">已选整页</span>
            ) : null}
            <span className="hidden shrink-0 font-mono md:inline">{draft.width}×{draft.height}</span>
          </span>
        )}
        <div className="flex shrink-0 items-center gap-0.5 rounded-[var(--vt-radius-control)] bg-[var(--vt-inset)] p-0.5" role="group" aria-label="画布缩放与翻页">
          <Button size="icon" variant="ghost" icon="minus" className="size-6" title="缩小画布（−）" aria-label="缩小画布" onClick={() => setScale((s) => Math.max(0.15, +(s - 0.05).toFixed(2)))} />
          <button type="button" className="min-w-10 rounded px-1 py-1 text-center font-mono text-[11px] tabular-nums hover:bg-[var(--vt-wash)]" title="点击切换到 100%" aria-label={`当前缩放 ${Math.round(scale * 100)}%，点击切换到 100%`} onClick={() => setScale(1)}>{Math.round(scale * 100)}%</button>
          <Button size="icon" variant="ghost" icon="plus" className="size-6" title="放大画布（+）" aria-label="放大画布" onClick={() => setScale((s) => Math.min(1, +(s + 0.05).toFixed(2)))} />
          <Button size="icon" variant="ghost" icon="fit" className="size-6" title="适应窗口（0）" aria-label="适应窗口" onClick={fitScale} />
          <Button
            size="icon"
            variant="ghost"
            icon="centerHorizontal"
            className="size-6"
            title="水平居中视图"
            aria-label="水平居中视图"
            onClick={() => {
              const el = stageRef.current;
              if (!el) return;
              const left = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
              if (typeof el.scrollTo === "function") el.scrollTo({ left, behavior: "smooth" });
              else el.scrollLeft = left;
              setNotice("视图已水平居中");
            }}
          />
        </div>
        <span className="hidden h-5 w-px shrink-0 bg-[var(--vt-line-soft)] sm:block" aria-hidden="true" />
        <div className="hidden shrink-0 items-center gap-0.5 sm:flex" role="group" aria-label="页面切换">
          <Button size="icon" variant="ghost" className="size-6 rotate-[-90deg]" icon="arrowUp" title="上一页（PgUp）" aria-label="底部快捷上一页" disabled={pageIndex <= 0} onClick={() => goPage(-1)} />
          <span className="min-w-10 text-center font-mono text-[11px] tabular-nums">{pageIndex + 1}/{draft.pages.length}</span>
          <Button size="icon" variant="ghost" className="size-6 rotate-[-90deg]" icon="arrowDown" title="下一页（PgDn）" aria-label="底部快捷下一页" disabled={pageIndex >= draft.pages.length - 1} onClick={() => goPage(1)} />
          <Button size="icon" variant="ghost" className="size-6" icon="plus" title="底部快捷新增页面" aria-label="底部快捷新增页面" onClick={() => addPage(pageIndex)} />
        </div>
      </footer>
      {helpOpen ? (
        <div className="absolute inset-0 z-[140] flex items-center justify-center bg-black/35 p-4" onPointerDown={(event) => { if (event.target === event.currentTarget) setHelpOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label="画布使用教程" className="vt-pop flex max-h-[min(78vh,640px)] w-[min(100%,600px)] flex-col rounded-2xl bg-card">
            <div className="flex items-center gap-2 border-b border-[var(--vt-line-soft)] px-4 py-3">
              <Icon name="help" className="size-4 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-bold">画布使用教程与快捷指引</div>
                <div className="text-[11px] text-muted-foreground">排版、缩放、生成与交付的常用操作</div>
              </div>
              <Button size="icon" variant="ghost" icon="close" title="关闭教程" aria-label="关闭教程" onClick={() => setHelpOpen(false)} />
            </div>
            <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4 text-[12.5px] leading-relaxed">
              <section className="rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[12.5px]">1. 选中与编辑</b>
                <p className="m-0 mt-1 text-muted-foreground">点击文字或图片选中，上方出现快捷工具条（可多行显示，不遮挡文本框）；双击或按 Enter 直接改字；点击空白处（或 ⌘/Ctrl+A）选中整页让 AI 重排；拖动移动，拖动八个控制点缩放。</p>
              </section>
              <section className="rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[12.5px]">2. 画布与缩放</b>
                <p className="m-0 mt-1 text-muted-foreground">底部状态栏提供 − / 百分比（点击切 100%）/ + / 适应窗口 / 水平居中，以及上一页 / 页码 / 下一页 / 新增页面；顶部切换画幅时内容会等比缩放居中适配，不裁切文字；解析原帖的参考图可在顶部「对比参考」并排查看。</p>
              </section>
              <section className="rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[12.5px]">3. 图片与文字样式</b>
                <p className="m-0 mt-1 text-muted-foreground">图片支持裁剪对齐（拖动调整焦点）、裁剪填满/完整显示、从已有图片替换、拖入本地图片替换、滤镜、不透明度；文字支持字号、字重、字体、颜色、底色、对齐、行高、字距、内边距、圆角与不透明度，可复制/粘贴样式。</p>
              </section>
              <section className="rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[12.5px]">4. 宿主 AI 修改</b>
                <p className="m-0 mt-1 text-muted-foreground">快捷工具条或属性栏的 AI 按钮打开底部对话框：点击「预设」选择推荐指令（随选中文字/图片/整页变化），或在输入框按 Tab 填入推荐；右侧发送按钮悬停显示「发送」，生成中切换为「取消」。</p>
              </section>
              <section className="rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[12.5px]">5. 生成与交付</b>
                <p className="m-0 mt-1 text-muted-foreground">生成中的进度条可点「最小化」收进顶部按钮后台继续；标题自动取封面首句，可点击二次编辑；页数与自动保存、选中元素显示在底部状态栏；导出支持 PNG / JPG / SVG / HTML / PDF / ZIP、工程 JSON、系列计划与交付自检清单。</p>
              </section>
              <section className="rounded-xl bg-[var(--vt-inset)] p-3">
                <b className="block text-[12.5px]">6. 快捷键</b>
                <div className="mt-1.5 grid gap-1.5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))] text-[12px]">
                  {([
                    ["⌘/Ctrl + Z / Shift+Z", "撤销 / 重做"],
                    ["⌘/Ctrl + D", "复制选中元素"],
                    ["Enter", "编辑选中文字"],
                    ["+ / −", "缩放选中块或画布"],
                    ["0", "适应窗口"],
                    ["Alt + ↑ / ↓", "上移 / 下移图层"],
                    ["Alt + C / V", "复制 / 粘贴元素样式"],
                    ["PgUp / PgDn", "上一页 / 下一页"],
                    ["方向键（Shift 10px）", "微移选中元素"],
                    ["Delete / Esc", "删除选中 / 取消选择"],
                  ] as const).map(([keys, action]) => (
                    <div key={keys} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--vt-well)] px-2 py-1">
                      <span className="font-mono text-[11px] text-foreground">{keys}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{action}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : null}
      {ctxMenu ? (() => {
        const block = page.blocks.find((b) => b.id === ctxMenu.blockId);
        if (!block) return null;
        const close = () => setCtxMenu(null);
        const moveLayer = (dir: 1 | -1) => {
          mutatePage((p) => {
            const idx = p.blocks.findIndex((b) => b.id === ctxMenu.blockId);
            const target = idx + dir;
            if (idx < 0 || target < 0 || target >= p.blocks.length) return p;
            const blocks = [...p.blocks];
            const [item] = blocks.splice(idx, 1);
            if (item) blocks.splice(target, 0, item);
            return { ...p, blocks };
          });
          close();
        };
        return (
          <div
            data-vt-ctx-menu
            role="menu"
            aria-label="元素操作"
            className="vt-pop fixed z-[220] flex min-w-[156px] flex-col gap-0.5 rounded-xl bg-card p-1 text-[12px]"
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onPointerDown={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.preventDefault()}
          >
            <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold hover:bg-[var(--vt-wash)]" onClick={() => { duplicateSelected(); close(); }}>复制元素</button>
            <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold hover:bg-[var(--vt-wash)]" onClick={() => moveLayer(1)}>上移一层</button>
            <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold hover:bg-[var(--vt-wash)]" onClick={() => moveLayer(-1)}>下移一层</button>
            <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-400" onClick={() => { deleteSelected(); close(); }}>删除元素</button>
            <span className="px-2.5 pt-0.5 pb-1 text-[11px] text-muted-foreground">Delete 键也可删除</span>
          </div>
        );
      })() : null}
      {previewImg ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="图片预览"
          className="absolute inset-0 z-[200] flex items-center justify-center bg-black/75 p-6"
          onClick={() => setPreviewImg(null)}
        >
          <img src={previewImg.src} alt={previewImg.alt} className="max-h-full max-w-full rounded-[10px] object-contain" onClick={(event) => event.stopPropagation()} />
          <Button size="icon" variant="secondary" icon="close" title="关闭预览" aria-label="关闭图片预览" className="absolute top-4 right-4" onClick={() => setPreviewImg(null)} />
        </div>
      ) : null}
    </div>
  );
}
