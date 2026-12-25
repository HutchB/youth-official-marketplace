import { useEffect, useRef, useState, type ImgHTMLAttributes, type ReactElement } from "react";
import type { WorkbenchStore } from "../../features/workbench/services/store";

/**
 * 远程图片组件：立刻显示占位封面，再在后台加载真实图片（直连或宿主代理），加载完无缝替换；
 * 不使用会在加载中/失败时露出破图图标的 <img> 直接加载远程 URL。
 */
export function SmartImage({
  src,
  store,
  fallbackSrc,
  onFailed,
  onLoad,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { src?: string; store: WorkbenchStore; fallbackSrc?: string; onFailed?: () => void }): ReactElement | null {
  const [shown, setShown] = useState<string>(() => fallbackSrc || src || "");
  const [usingFallback, setUsingFallback] = useState<boolean>(!src || !!fallbackSrc);
  const requestId = useRef(0);

  useEffect(() => {
    const id = ++requestId.current;
    const target = src ?? "";
    // 先立即显示占位图（本地资源），真实图在后台加载完成后替换，避免空白和破图。
    if (!target) {
      setShown(fallbackSrc ?? "");
      setUsingFallback(true);
      return;
    }
    if (target === fallbackSrc || /^data:|^blob:/i.test(target)) {
      setShown(target);
      setUsingFallback(false);
      return;
    }
    setShown(fallbackSrc ?? "");
    setUsingFallback(Boolean(fallbackSrc));
    let cancelled = false;
    const loader = new Image();
    loader.decoding = "async";
    loader.referrerPolicy = "no-referrer";
    loader.onload = () => {
      if (cancelled || requestId.current !== id) return;
      setShown(target);
      setUsingFallback(false);
    };
    loader.onerror = () => {
      if (cancelled || requestId.current !== id) return;
      void store.resolveImage(target).then((dataUrl) => {
        if (cancelled || requestId.current !== id) return;
        if (dataUrl) {
          setShown(dataUrl);
          setUsingFallback(false);
        } else if (!fallbackSrc) {
          setShown("");
          onFailed?.();
        }
      });
    };
    loader.src = target;
    return () => {
      cancelled = true;
    };
  }, [src, fallbackSrc, store, onFailed]);

  if (!shown) return null;
  return (
    <img
      {...props}
      src={shown}
      data-placeholder={usingFallback ? "true" : "false"}
      onLoad={(event) => {
        if (!usingFallback) onLoad?.(event);
      }}
      onError={() => {
        if (shown !== fallbackSrc && fallbackSrc) {
          setShown(fallbackSrc);
          setUsingFallback(true);
          return;
        }
        if (!fallbackSrc) {
          setShown("");
          onFailed?.();
        }
      }}
    />
  );
}
