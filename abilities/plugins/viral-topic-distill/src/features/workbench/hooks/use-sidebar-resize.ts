import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

const STORAGE_KEY = "vt-sidebar-width";
const MIN_WIDTH = 232;
const MAX_WIDTH = 440;

function readSavedWidth(): number {
  try {
    const saved = Number(window.localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(saved) && saved >= MIN_WIDTH && saved <= MAX_WIDTH ? saved : 272;
  } catch {
    return 272;
  }
}

/**
 * 左侧配置栏宽度 + 跟随拖拽。拖动期间临时禁掉 body 文本选择与光标，抬起 / 取消 / 卸载时都会恢复。
 */
export function useSidebarResize(wide: boolean, containerWidth: number): {
  sidebarWidth: number;
  startSidebarResize: (event: ReactPointerEvent<HTMLDivElement>) => void;
} {
  const [sidebarWidth, setSidebarWidth] = useState(readSavedWidth);
  const widthRef = useRef(sidebarWidth);
  widthRef.current = sidebarWidth;
  const stopDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(sidebarWidth));
    } catch {
      /* ignore */
    }
  }, [sidebarWidth]);

  useEffect(() => () => stopDragRef.current?.(), []);

  const startSidebarResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!wide) return;
    event.preventDefault();
    stopDragRef.current?.();
    const startX = event.clientX;
    const startWidth = widthRef.current;
    const maxWidth = Math.max(280, Math.min(MAX_WIDTH, (containerWidth || 1100) - 420));
    const onMove = (moveEvent: PointerEvent) => {
      setSidebarWidth(Math.max(MIN_WIDTH, Math.min(maxWidth, Math.round(startWidth + moveEvent.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      stopDragRef.current = null;
    };
    stopDragRef.current = onUp;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return { sidebarWidth, startSidebarResize };
}
