const frameCache = new Map<string, Promise<string | null>>();

/**
 * 从视频地址截取一帧（约 12% 处的画面）作为封面 data URL。
 * 跨域受限、无视频尺寸或解码失败时返回 null，由调用方回退默认封面。
 */
export function captureVideoFrame(url: string, timeoutMs = 8000): Promise<string | null> {
  if (typeof document === "undefined" || !url) return Promise.resolve(null);
  const cached = frameCache.get(url);
  if (cached) return cached;
  const task = new Promise<string | null>((resolve) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("playsinline", "");
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute("src");
      try {
        video.load();
      } catch {
        /* ignore */
      }
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const target = duration > 0 ? Math.min(Math.max(0.1, duration * 0.12), Math.max(0.1, duration - 0.05)) : 0.1;
      try {
        video.currentTime = target;
      } catch {
        finish(null);
      }
    };
    video.onseeked = () => {
      try {
        const vw = video.videoWidth || 0;
        const vh = video.videoHeight || 0;
        if (!vw || !vh) return finish(null);
        const width = Math.min(720, vw);
        const height = Math.max(1, Math.round((width * vh) / vw));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return finish(null);
        ctx.drawImage(video, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        finish(dataUrl.startsWith("data:image") ? dataUrl : null);
      } catch {
        finish(null);
      }
    };
    video.onerror = () => finish(null);
    video.src = url;
    try {
      video.load();
    } catch {
      finish(null);
    }
  });
  frameCache.set(url, task);
  return task;
}
