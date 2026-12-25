import type { RemakePlan } from "../../../domain/types";
import type { RenderAudioOptions } from "./video-render";
import { defaultImageResolver } from "./exporter";
import type { AppDeps } from "./deps";

export interface FfmpegExportRequest {
  cwd: string;
  title: string;
  plan: RemakePlan;
  assets: Array<{ kind: "image" | "video"; url: string; prompt: string; shot?: number }>;
  audio?: RenderAudioOptions;
  width?: number;
  height?: number;
}

function blobToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

function dataUrlParts(dataUrl: string): { mime: string; base64: string } {
  const m = /^data:([^;,]+)?(?:;base64)?,(.*)$/s.exec(dataUrl);
  if (!m) throw new Error("音频不是有效的 data URL");
  return { mime: m[1] ?? "audio/mpeg", base64: m[2] ?? "" };
}

function extOf(mime: string, fallback: string): string {
  if (/png/i.test(mime)) return "png";
  if (/jpe?g/i.test(mime)) return "jpg";
  if (/webp/i.test(mime)) return "webp";
  if (/mp4/i.test(mime)) return "mp4";
  if (/webm/i.test(mime)) return "webm";
  if (/wav/i.test(mime)) return "wav";
  if (/aiff/i.test(mime)) return "aiff";
  if (/mpeg|mp3/i.test(mime)) return "mp3";
  if (/m4a|aac/i.test(mime)) return "m4a";
  return fallback;
}

async function fetchBinary(url: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return { bytes: new Uint8Array(await res.arrayBuffer()), mime: res.headers.get("content-type") ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

function safeName(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40) || "remake";
}

/** 生成 concat demuxer 列表（相对临时目录的简单文件名，避免路径转义问题）。 */
export function buildConcatList(entries: ReadonlyArray<{ file: string; duration: number }>): string {
  const lines: string[] = [];
  for (const item of entries) {
    lines.push(`file '${item.file.replace(/'/g, "'\\''")}'`);
    lines.push(`duration ${Math.max(1, item.duration).toFixed(3)}`);
  }
  if (entries.length) lines.push(`file '${entries[entries.length - 1]!.file.replace(/'/g, "'\\''")}'`);
  return `${lines.join("\n")}\n`;
}

/**
 * 可选的原生 FFmpeg MP4 导出：把分镜图/视频片段 + 配音/配乐交给本机 ffmpeg 合成 MP4。
 * 需要宿主授予 fs + agent.command.run + 已启用 ffmpeg 命令；不可用时由调用方回退浏览器合成。
 */
export function buildScalePadFilter(width: number, height: number): string {
  return `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p`;
}

export async function exportWithFfmpeg(
  deps: AppDeps,
  request: FfmpegExportRequest,
): Promise<{ blob: Blob; filename: string }> {
  if (!deps.fs || !deps.command) throw new Error("宿主未授予文件/命令权限，无法使用 FFmpeg 导出");
  if (!request.cwd) throw new Error("当前工作区不可写，无法创建 FFmpeg 临时目录");
  const width = request.width ?? 1080;
  const height = request.height ?? 1920;
  const shots = request.plan.shots ?? [];
  if (!shots.length) throw new Error("还没有镜头方案");
  const version = await deps.command.run("ffmpeg", ["-version"], { timeoutMs: 10_000 }).catch(() => null);
  if (!version || version.exitCode !== 0) throw new Error("本机没有可用的 ffmpeg，请改用浏览器合成或安装 ffmpeg");

  const dir = `${request.cwd}/.viral-topic-ffmpeg-${Date.now().toString(36)}`;
  const created: string[] = [];
  await deps.fs.createDirectory(dir);
  const runFfmpeg = async (args: string[], step: string) => {
    const run = await deps.command!.run("ffmpeg", args, { cwd: dir, timeoutMs: 300_000 });
    if (run.exitCode !== 0) {
      const detail = (run.stderr || run.stdout || "ffmpeg 退出异常").slice(-400);
      throw new Error(`ffmpeg ${step}失败：${detail}`);
    }
    return run;
  };
  try {
    const filter = buildScalePadFilter(width, height);
    const segments: Array<{ file: string; duration: number }> = [];
    for (let i = 0; i < shots.length; i += 1) {
      const shot = shots[i]!;
      const dur = Math.max(1, shot.seconds ?? 3);
      const stamp = String(i + 1).padStart(2, "0");
      const videoAsset = request.assets.find((a) => a.kind === "video" && (a.shot === shot.no || a.prompt.includes(shot.visualPrompt)));
      let sourceFile = "";
      let isImage = false;
      if (videoAsset) {
        const bin = await fetchBinary(videoAsset.url);
        if (bin) {
          sourceFile = `source-${stamp}.${extOf(bin.mime, "mp4")}`;
          await deps.fs.writeFile(`${dir}/${sourceFile}`, blobToBase64(bin.bytes), "base64");
          created.push(`${dir}/${sourceFile}`);
        }
      }
      if (!sourceFile) {
        const imageAsset = request.assets.find((a) => a.kind === "image" && (a.shot === shot.no || a.prompt.includes(shot.visualPrompt))) ?? request.assets.find((a) => a.kind === "image");
        let bin: { bytes: Uint8Array; mime: string } | null = null;
        if (imageAsset) bin = await fetchBinary(imageAsset.url);
        if (!bin) {
          const canvas = document.createElement("canvas");
          canvas.width = 720;
          canvas.height = 1280;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#101722";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "#ffffff";
            ctx.font = "700 34px 'PingFang SC', 'Microsoft YaHei', sans-serif";
            const lines = String(shot.visualPrompt || shot.subtitle || "镜头").match(/.{1,16}/g) ?? [];
            lines.slice(0, 8).forEach((line, idx) => ctx.fillText(line, 48, 160 + idx * 52));
          }
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
          if (!blob) throw new Error("无法生成占位分镜图");
          bin = { bytes: new Uint8Array(await blob.arrayBuffer()), mime: "image/png" };
        }
        sourceFile = `source-${stamp}.${extOf(bin.mime, "png")}`;
        isImage = true;
        await deps.fs.writeFile(`${dir}/${sourceFile}`, blobToBase64(bin.bytes), "base64");
        created.push(`${dir}/${sourceFile}`);
      }
      // 先把每个镜头统一编码成同参数 H.264 MP4 片段，避免图片与视频混用 concat 时参数不一致失败
      const segment = `segment-${stamp}.mp4`;
      const segmentArgs = isImage
        ? [
            "-y", "-loop", "1", "-t", dur.toFixed(3), "-i", sourceFile,
            "-vf", filter,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-r", "30", "-an",
            segment,
          ]
        : [
            "-y", "-i", sourceFile, "-t", dur.toFixed(3),
            "-vf", filter,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-r", "30", "-an",
            segment,
          ];
      await runFfmpeg(segmentArgs, `第 ${i + 1} 镜转码`);
      created.push(`${dir}/${segment}`);
      segments.push({ file: segment, duration: dur });
    }
    const concatPath = `${dir}/concat.txt`;
    await deps.fs.writeFile(concatPath, buildConcatList(segments), "utf8");
    created.push(concatPath);

    const total = segments.reduce((sum, e) => sum + e.duration, 0);
    const args: string[] = ["-y", "-f", "concat", "-safe", "0", "-i", "concat.txt"];
    const extraInputs: Array<{ file: string; kind: "voice" | "music" }> = [];
    let voiceInput: number | null = null;
    let musicInput: number | null = null;
    let nextInput = 1;
    for (const [kind, audio] of [["voice", request.audio?.voiceover], ["music", request.audio?.music]] as const) {
      if (!audio) continue;
      try {
        const { mime, base64 } = dataUrlParts(audio.dataUrl);
        const file = `${kind}.${extOf(mime, "mp3")}`;
        await deps.fs.writeFile(`${dir}/${file}`, base64, "base64");
        created.push(`${dir}/${file}`);
        extraInputs.push({ file, kind });
        args.push("-i", file);
        if (kind === "voice") voiceInput = nextInput;
        else musicInput = nextInput;
        nextInput += 1;
      } catch {
        /* 跳过损坏的音频 */
      }
    }
    args.push("-map", "0:v");
    if (voiceInput !== null && musicInput !== null) {
      const musicGain = Math.min(1, Math.max(0, request.audio?.musicVolume ?? 0.25));
      args.push(
        "-filter_complex",
        `[${voiceInput}:a]volume=1.0[v];[${musicInput}:a]volume=${musicGain}[m];[v][m]amix=inputs=2:duration=longest[a]`,
        "-map", "[a]",
        "-c:v", "copy",
        "-c:a", "aac", "-b:a", "192k",
      );
    } else if (voiceInput !== null) {
      args.push("-map", `${voiceInput}:a`, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k");
    } else if (musicInput !== null) {
      args.push("-map", `${musicInput}:a`, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k");
    } else {
      args.push("-c:v", "copy", "-an");
    }
    args.push("-t", total.toFixed(3), "-movflags", "+faststart", "out.mp4");
    await runFfmpeg(args, "合并输出");
    const outPath = `${dir}/out.mp4`;
    const bin = await deps.fs.readBinaryFile(outPath);
    const blob = base64ToBlob(bin.data, bin.mimeType || "video/mp4");
    return { blob, filename: `${safeName(request.title)}.mp4` };
  } finally {
    for (const path of created.reverse()) {
      await deps.fs.delete(path).catch(() => undefined);
    }
    await deps.fs.delete(dir).catch(() => undefined);
  }
}
