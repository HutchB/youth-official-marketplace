import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement } from "react";
import type { CarouselBlock, ImageBlock, TextBlock } from "../../../domain/carousel";
import { Button } from "../../../shared/components/button";

/** 文字块的常用文字色（在任意页面底色上都可读的一档）。 */
export const TEXT_COLOR_SWATCHES = ["#11141a", "#ffffff", "#e0583c", "#1f3a5f", "#c99a2e", "#2f7d5b"] as const;

const ALIGNS: ReadonlyArray<readonly [TextBlock["align"], "alignLeft" | "alignCenter" | "alignRight", string]> = [
  ["left", "alignLeft", "左对齐"],
  ["center", "alignCenter", "居中对齐"],
  ["right", "alignRight", "右对齐"],
];

const DEFAULT_TOOLBAR_HEIGHT = 36;

interface QuickToolbarProps {
  block: CarouselBlock | null;
  pageSelected: boolean;
  /** 当前画布缩放比例（工具条自身不缩放，只用来定位）。 */
  scale: number;
  pageWidth: number;
  pageHeight: number;
  onPatch: (patch: Partial<CarouselBlock>) => void;
  onEditText: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onAiEdit: () => void;
  onPreviewImage: () => void;
  onAddText: () => void;
  onAddImage: () => void;
  onCopyStyle: () => void;
  onPasteStyle: () => void;
  canPasteStyle: boolean;
}

/**
 * 选区浮动快捷工具条：贴近选中块的顶部（空间不足时放到下方），随页面滚动、不随 scale 缩放。
 * 高频操作（字号/字重/对齐/颜色/适配/缩放/预览）放这里，精确参数仍在右侧属性栏。
 */
export function CarouselQuickToolbar({
  block,
  pageSelected,
  scale,
  pageWidth,
  pageHeight,
  onPatch,
  onEditText,
  onDuplicate,
  onDelete,
  onAiEdit,
  onPreviewImage,
  onAddText,
  onAddImage,
  onCopyStyle,
  onPasteStyle,
  canPasteStyle,
}: QuickToolbarProps): ReactElement | null {
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: DEFAULT_TOOLBAR_HEIGHT });

  useLayoutEffect(() => {
    const el = toolbarRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) => (Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1 ? prev : { width: rect.width, height: rect.height }));
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [block?.id, block?.type, pageSelected]);

  if (!block && !pageSelected) return null;

  const toolbarHeight = size.height || DEFAULT_TOOLBAR_HEIGHT;
  const toolbarWidth = size.width || 360;
  let style: CSSProperties;
  if (block) {
    const blockTop = block.y * scale;
    const blockLeft = block.x * scale;
    const blockBottom = blockTop + block.height * scale;
    const above = blockTop - toolbarHeight - 8;
    const below = blockBottom + 8;
    // 优先放到选区上方；上方放不下且下方有空间才放下方；上下都放不下时贴页面上方悬浮，绝不压住选中内容。
    const top = above >= 2 ? above : below + toolbarHeight <= pageHeight ? below : above;
    const maxLeft = Math.max(2, pageWidth - toolbarWidth - 2);
    const left = Math.max(2, Math.min(blockLeft, maxLeft));
    style = { left, top, maxWidth: Math.max(220, pageWidth - 4) };
  } else {
    style = { left: "50%", top: 8, transform: "translateX(-50%)" };
  }

  const sep = <span className="mx-0.5 h-4 w-px shrink-0 bg-[var(--vt-line-soft)]" aria-hidden="true" />;

  const textActions = (b: TextBlock): ReactElement => {
    const bold = b.fontWeight >= 700;
    return (
      <>
        <Button size="icon" variant="ghost" icon="minus" className="size-6" title="减小字号" aria-label="减小字号" onClick={() => onPatch({ fontSize: Math.max(12, b.fontSize - 2) })} />
        <span className="w-7 shrink-0 text-center font-mono text-[11px] tabular-nums text-muted-foreground" aria-label={`当前字号 ${Math.round(b.fontSize)}`}>{Math.round(b.fontSize)}</span>
        <Button size="icon" variant="ghost" icon="plus" className="size-6" title="增大字号" aria-label="增大字号" onClick={() => onPatch({ fontSize: Math.min(400, b.fontSize + 2) })} />
        {sep}
        <Button
          size="icon"
          variant={bold ? "primary" : "ghost"}
          className="size-6"
          icon="bold"
          title={bold ? "取消加粗" : "加粗"}
          aria-label="加粗"
          aria-pressed={bold}
          onClick={() => onPatch({ fontWeight: bold ? 500 : 800 })}
        />
        {ALIGNS.map(([align, icon, label]) => (
          <Button
            key={align}
            size="icon"
            variant={b.align === align ? "primary" : "ghost"}
            className="size-6"
            icon={icon}
            title={label}
            aria-label={label}
            aria-pressed={b.align === align}
            onClick={() => onPatch({ align })}
          />
        ))}
        {sep}
        {TEXT_COLOR_SWATCHES.map((color) => (
          <button
            key={color}
            type="button"
            title={`文字颜色 ${color}`}
            aria-label={`文字颜色 ${color}`}
            aria-pressed={b.color.toLowerCase() === color}
            onClick={() => onPatch({ color })}
            className="size-4 shrink-0 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)] transition-transform hover:scale-110"
            style={{ background: color }}
          />
        ))}
        {sep}
        <Button size="icon" variant="ghost" className="size-6" title="编辑文字（Enter / 双击）" aria-label="编辑文字" icon="textBlock" onClick={onEditText} />
        <Button size="icon" variant="ghost" className="size-6" title="复制样式（Alt+C）" aria-label="复制样式" icon="duplicate" onClick={onCopyStyle} />
        <Button size="icon" variant="ghost" className="size-6" title="粘贴样式（Alt+V）" aria-label="粘贴样式" icon="check" disabled={!canPasteStyle} onClick={onPasteStyle} />
      </>
    );
  };

  const imageActions = (b: ImageBlock): ReactElement => {
    const zoom = b.zoom ?? 1;
    return (
      <>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 shrink-0 px-1.5 text-[11px]"
          title="切换填充方式（裁剪填满 / 完整显示）"
          aria-label="切换填充方式"
          onClick={() => onPatch({ fit: b.fit === "cover" ? "contain" : "cover" })}
        >
          {b.fit === "cover" ? "裁剪填满" : "完整显示"}
        </Button>
        {sep}
        <Button size="icon" variant="ghost" icon="minus" className="size-6" title="缩小图片" aria-label="缩小图片" disabled={zoom <= 1} onClick={() => onPatch({ zoom: Math.max(1, Math.round((zoom - 0.1) * 10) / 10) })} />
        <span className="w-9 shrink-0 text-center font-mono text-[11px] tabular-nums text-muted-foreground" aria-label={`当前缩放 ${Math.round(zoom * 100)}%`}>{Math.round(zoom * 100)}%</span>
        <Button size="icon" variant="ghost" icon="plus" className="size-6" title="放大图片" aria-label="放大图片" disabled={zoom >= 3} onClick={() => onPatch({ zoom: Math.min(3, Math.round((zoom + 0.1) * 10) / 10) })} />
        {sep}
        <Button size="icon" variant="ghost" className="size-6" title="预览大图" aria-label="预览大图" icon="image" disabled={!b.src} onClick={onPreviewImage} />
        <Button size="icon" variant="ghost" className="size-6" title="复制样式（Alt+C）" aria-label="复制样式" icon="duplicate" onClick={onCopyStyle} />
        <Button size="icon" variant="ghost" className="size-6" title="粘贴样式（Alt+V）" aria-label="粘贴样式" icon="check" disabled={!canPasteStyle} onClick={onPasteStyle} />
      </>
    );
  };

  const commonActions = (
    <>
      {sep}
      <Button size="icon" variant="ghost" className="size-6" title="复制元素（Ctrl/Cmd+D）" aria-label="复制元素" icon="copy" onClick={onDuplicate} />
      <Button size="icon" variant="ghost" className="size-6 text-red-600 dark:text-red-400" title="删除元素（Delete）" aria-label="删除元素" icon="trash" onClick={onDelete} />
      <Button size="icon" variant="ghost" className="size-6" title="让宿主 AI 修改" aria-label="让宿主 AI 修改" icon="spark" onClick={onAiEdit} />
    </>
  );

  return (
    <div
      ref={toolbarRef}
      data-quick-toolbar
      role="toolbar"
      aria-label="选中元素快捷操作"
      className="vt-pop vt-quick-toolbar absolute z-30 flex flex-wrap items-center gap-0.5 rounded-[var(--vt-radius-control)] bg-card px-1 py-1"
      style={style}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
    >
      {block?.type === "text" ? textActions(block) : null}
      {block?.type === "image" ? imageActions(block) : null}
      {block ? commonActions : null}
      {!block && pageSelected ? (
        <>
          <Button size="sm" variant="secondary" className="h-6 shrink-0 px-2 text-[11px]" icon="plus" title="添加文字块" onClick={onAddText}>文字</Button>
          <Button size="sm" variant="secondary" className="h-6 shrink-0 px-2 text-[11px]" icon="image" title="添加图片块" onClick={onAddImage}>图片</Button>
          <Button size="sm" variant="ghost" className="h-6 shrink-0 px-2 text-[11px]" icon="spark" title="让宿主 AI 重排本页" onClick={onAiEdit}>AI 重排</Button>
        </>
      ) : null}
    </div>
  );
}
