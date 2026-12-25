import type { RemakePlan } from "../../../domain/types";

interface AssetRef {
  kind: "image" | "video";
  url: string;
  shot?: number;
  prompt: string;
}

export interface RenderAudioOptions {
  voiceover?: { name: string; dataUrl: string } | null;
  music?: { name: string; dataUrl: string } | null;
  musicVolume?: number;
  subtitleStyle?: { position?: "bottom" | "top"; size?: "small" | "medium" | "large"; bgOpacity?: number };
}

function loadImage(url: string, fetchAsBlob = false): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 8000);
    const img = new Image();
    if (!fetchAsBlob || !/^https?:/i.test(url)) img.crossOrigin = "anonymous";
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

async function loadVideo(url: string): Promise<HTMLVideoElement | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blobUrl = URL.createObjectURL(await res.blob());
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = blobUrl;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("video timeout")), 12_000);
      video.onloadeddata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("video load failed"));
      };
    });
    return video;
  } catch {
    return null;
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of String(text ?? "").split("\n")) {
    let line = "";
    for (const ch of paragraph) {
      const next = line + ch;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawCover(ctx: CanvasRenderingContext2D, source: CanvasImageSource, sw: number, sh: number, width: number, height: number, zoom = 1): void {
  if (!sw || !sh) return;
  const scale = Math.max(width / sw, height / sh) * zoom;
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

export function pickMime(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "video/webm";
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? "video/webm";
}

export function videoMimeExtension(mime: string): "mp4" | "webm" {
  return mime.startsWith("video/mp4") ? "mp4" : "webm";
}

export interface StoryboardVideoResult {
  blob: Blob;
  mime: string;
  extension: "mp4" | "webm";
}

/**
 * 用当前浏览器把分镜图/视频片段 + 字幕 + 可选配音/配乐合成为视频。
 * 支持 MP4 的 Chromium 会优先输出 MP4，否则回落 WebM。
 */
export async function renderStoryboardVideo(
  plan: RemakePlan,
  assets: readonly AssetRef[],
  options: { width?: number; height?: number; fps?: number; audio?: RenderAudioOptions; onProgress?: (done: number, total: number) => void } = {},
): Promise<StoryboardVideoResult> {
  const shots = plan.shots ?? [];
  if (!shots.length) throw new Error("还没有镜头方案");
  const width = options.width ?? 1080;
  const height = options.height ?? 1920;
  const fps = options.fps ?? 30;
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) {
    throw new Error("当前宿主环境不支持 Canvas + MediaRecorder 合成，请改用导出素材包在剪映等工具合成");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建画布");
  const stream = canvas.captureStream(fps);

  // 准备素材：优先用镜头视频，否则用分镜图/占位文字
  const media: Array<{ type: "video"; el: HTMLVideoElement; duration: number } | { type: "image"; el: HTMLImageElement } | { type: "none" }> = [];
  for (const shot of shots) {
    const videoAsset = assets.find((a) => a.kind === "video" && a.shot === shot.no) ?? assets.find((a) => a.kind === "video" && a.prompt === shot.visualPrompt);
    if (videoAsset) {
      const el = await loadVideo(videoAsset.url);
      if (el) {
        media.push({ type: "video", el, duration: Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 5 });
        continue;
      }
    }
    const imageAsset = assets.find((a) => a.kind === "image" && a.shot === shot.no) ?? assets.find((a) => a.kind === "image" && a.prompt === shot.visualPrompt) ?? assets.find((a) => a.kind === "image");
    const img = imageAsset ? await loadImage(imageAsset.url, true) : null;
    media.push(img ? { type: "image", el: img } : { type: "none" });
  }

  // 音频混音：配音 + 背景音乐，接入录制流
  let audioContext: AudioContext | null = null;
  let sources: AudioBufferSourceNode[] = [];
  const audio = options.audio;
  if ((audio?.voiceover || audio?.music) && typeof AudioContext !== "undefined") {
    try {
      audioContext = new AudioContext();
      const dest = audioContext.createMediaStreamDestination();
      const decode = async (dataUrl: string) => {
        const res = await fetch(dataUrl);
        const arr = await res.arrayBuffer();
        return audioContext!.decodeAudioData(arr);
      };
      if (audio?.music) {
        try {
          const buffer = await decode(audio.music.dataUrl);
          const source = audioContext.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          const gain = audioContext.createGain();
          gain.gain.value = Math.min(1, Math.max(0, audio.musicVolume ?? 0.25));
          source.connect(gain).connect(dest);
          sources.push(source);
        } catch {
          /* 音乐解码失败不阻塞成片 */
        }
      }
      if (audio?.voiceover) {
        try {
          const buffer = await decode(audio.voiceover.dataUrl);
          const source = audioContext.createBufferSource();
          source.buffer = buffer;
          const gain = audioContext.createGain();
          gain.gain.value = 1;
          source.connect(gain).connect(dest);
          sources.push(source);
        } catch {
          /* 配音解码失败不阻塞成片 */
        }
      }
      for (const track of dest.stream.getAudioTracks()) stream.addTrack(track);
    } catch {
      audioContext = null;
    }
  }

  let mime = pickMime();
  let recorder: MediaRecorder | undefined;
  const candidates = [mime, "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  for (const candidate of candidates) {
    try {
      recorder = new MediaRecorder(stream, { mimeType: candidate, videoBitsPerSecond: 5_000_000 });
      mime = candidate;
      break;
    } catch {
      recorder = undefined;
    }
  }
  if (!recorder) {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error("当前宿主不支持 MediaRecorder 视频编码，请改用 FFmpeg 导出或导出素材包");
  }
  const activeRecorder = recorder;
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve, reject) => {
    activeRecorder.onstop = () => resolve();
    activeRecorder.onerror = () => reject(new Error("浏览器视频编码失败（MediaRecorder error）"));
  });
  const total = shots.reduce((sum, s) => sum + Math.max(1, s.seconds ?? 3), 0);
  activeRecorder.start(250);
  if (audioContext) {
    await audioContext.resume().catch(() => undefined);
    const startAt = audioContext.currentTime + 0.05;
    for (const source of sources) source.start(startAt);
  }
  const start = performance.now();
  const frameMs = Math.max(16, Math.round(1000 / fps));
  let frameTimer: ReturnType<typeof setTimeout> | null = null;
  let hardTimer: ReturnType<typeof setTimeout> | null = null;
  let finished = false;
  let activeVideo: HTMLVideoElement | null = null;
  let activeVideoIndex = -1;
  const stopAll = () => {
    if (finished) return;
    finished = true;
    if (frameTimer) clearTimeout(frameTimer);
    if (hardTimer) clearTimeout(hardTimer);
    try {
      if (activeRecorder.state !== "inactive") activeRecorder.stop();
    } catch {
      /* 已停止 */
    }
    stream.getTracks().forEach((track) => track.stop());
    try {
      activeVideo?.pause();
    } catch {
      /* already paused */
    }
    activeVideo = null;
    activeVideoIndex = -1;
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    }
    sources = [];
    void audioContext?.close().catch(() => undefined);
  };
  const drawFrame = () => {
    const now = (performance.now() - start) / 1000;
    let acc = 0;
    let index = 0;
    for (let i = 0; i < shots.length; i += 1) {
      const dur = Math.max(1, shots[i]!.seconds ?? 3);
      if (now < acc + dur || i === shots.length - 1) {
        index = i;
        break;
      }
      acc += dur;
    }
    const shot = shots[index]!;
    const dur = Math.max(1, shot.seconds ?? 3);
    const local = Math.min(1, Math.max(0, (now - acc) / dur));
    ctx.fillStyle = "#0f1218";
    ctx.fillRect(0, 0, width, height);
    const current = media[index];
    if (current?.type === "video") {
      try {
        // 真实视频按实时播放取帧：进入该镜头时从头 play，而不是同步 seek 后立刻画（seek 异步会导致只剩首帧/静态图）
        if (activeVideoIndex !== index) {
          if (activeVideo && activeVideo !== current.el) activeVideo.pause();
          activeVideo = current.el;
          activeVideoIndex = index;
          activeVideo.muted = true;
          try {
            activeVideo.currentTime = 0;
          } catch {
            /* 尚未可 seek 时忽略 */
          }
          void activeVideo.play().catch(() => undefined);
        }
        if (current.el.videoWidth && current.el.videoHeight) drawCover(ctx, current.el, current.el.videoWidth, current.el.videoHeight, width, height, 1);
        else {
          ctx.fillStyle = "#1c2330";
          ctx.fillRect(0, 0, width, height);
        }
      } catch {
        /* 视频帧未就绪时保持底色 */
      }
    } else if (current?.type === "image") {
      if (activeVideo) {
        try {
          activeVideo.pause();
        } catch {
          /* ignore */
        }
        activeVideo = null;
        activeVideoIndex = -1;
      }
      // 静态图片默认保持静止；仅当镜头显式设置推近/拉远时才做轻微运动
      const motion = shot.motion ?? "static";
      const zoom = motion === "pull-out" ? 1.08 - local * 0.06 : motion === "push-in" ? 1 + local * 0.04 : 1;
      drawCover(ctx, current.el, current.el.naturalWidth, current.el.naturalHeight, width, height, zoom);
    } else {
      if (activeVideo) {
        try {
          activeVideo.pause();
        } catch {
          /* ignore */
        }
        activeVideo = null;
        activeVideoIndex = -1;
      }
      ctx.fillStyle = "#1c2330";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${Math.round(width * 0.045)}px 'PingFang SC', system-ui, sans-serif`;
      const lines = wrap(ctx, shot.visualPrompt, width * 0.8);
      lines.slice(0, 8).forEach((line, i) => ctx.fillText(line, width * 0.1, height * 0.3 + i * width * 0.065));
    }
    const subtitle = (shot.subtitle || shot.dialogue || "").trim();
    if (subtitle) {
      const style = options.audio?.subtitleStyle ?? {};
      const sizeFactor = style.size === "small" ? 0.036 : style.size === "large" ? 0.055 : 0.045;
      ctx.font = `700 ${Math.round(width * sizeFactor)}px 'PingFang SC', 'Microsoft YaHei', sans-serif`;
      const lines = wrap(ctx, subtitle, width * 0.82);
      const lineH = Math.round(width * sizeFactor * 1.35);
      const boxH = lines.length * lineH + 40;
      const top = style.position === "top" ? height * 0.08 : height - boxH - height * 0.09;
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, Math.max(0, style.bgOpacity ?? 0.62))})`;
      ctx.fillRect(width * 0.06, top, width * 0.88, boxH);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      lines.forEach((line, i) => ctx.fillText(line, width / 2, top + 28 + i * lineH));
      ctx.textAlign = "left";
    }
    ctx.font = `600 ${Math.round(width * 0.026)}px ui-monospace, monospace`;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(`${String(shot.no).padStart(2, "0")} / ${shots.length}`, width * 0.06, height * 0.055);
    options.onProgress?.(Math.min(total, now), total);
    if (now < total && !finished) frameTimer = setTimeout(drawFrame, frameMs);
    else stopAll();
  };
  hardTimer = setTimeout(stopAll, (total + 8) * 1000);
  drawFrame();
  try {
    await stopped;
  } finally {
    stopAll();
  }
  const extension = videoMimeExtension(mime);
  return { blob: new Blob(chunks, { type: mime }), mime, extension };
}
