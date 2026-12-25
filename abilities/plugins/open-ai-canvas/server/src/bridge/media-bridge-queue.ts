/**
 * 宿主媒体模型 → 画布的作业队列。
 *
 * 为什么需要它：画布里的图片/视频生成跑在画布自己的渠道上，而宿主的图片/视频模型
 * 只活在宿主里（`ctx.media`）。两边唯一的公共面就是这条本地 HTTP 桥：
 *
 *   画布 → POST /bridge/v1/images/generations（OpenAI 形状）
 *        → 本队列挂起一个作业，HTTP 请求保持打开
 *   插件运行时 → GET /bridge/media/jobs 取作业 → ctx.media.submit 真执行
 *             → POST /bridge/media/jobs/:id/result {url}
 *        → 画布那个请求拿到 {"data":[{"url":…}]}
 *
 * 同步等待而不是"先返回 id 让画布轮询"：画布的图片渠道按 OpenAI 语义同步取结果，
 * 回一个任务 id 它不会去查。超时才降级成错误，不假装成功。
 */
import crypto from "node:crypto";

export interface MediaBridgeJob {
  id: string;
  kind: "image" | "video";
  prompt: string;
  model: string;
  size?: string;
  aspectRatio?: string;
  resolution?: string;
  seconds?: number;
  createdAt: number;
  /** 插件取走后置 true，避免同一条作业被两个执行器重复提交。 */
  assigned: boolean;
  resolve: (value: { url: string }) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

const jobs = new Map<string, MediaBridgeJob>();

/** 画布侧愿意等多久。宿主一次图片生成常在 20–60 秒，给到 180 秒。 */
const IMAGE_WAIT_MS = 300_000;
const VIDEO_WAIT_MS = 600_000;

/** 画布后端（Go）下载不了 vetta-media:// 自定义协议，产物改由本地桥的短时 HTTP 地址提供。 */
const blobs = new Map<string, { mimeType: string; data: Buffer; at: number }>();

export function storeMediaBlob(mimeType: string, base64: string): string | null {
  const data = Buffer.from(base64, "base64");
  if (data.length === 0) return null;
  const id = `blob-${crypto.randomUUID()}`;
  blobs.set(id, { mimeType: mimeType || "application/octet-stream", data, at: Date.now() });
  while (blobs.size > 24) {
    const oldest = [...blobs.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (!oldest) break;
    blobs.delete(oldest[0]);
  }
  return id;
}

export function readMediaBlob(id: string): { mimeType: string; data: Buffer } | null {
  const blob = blobs.get(id);
  return blob ? { mimeType: blob.mimeType, data: blob.data } : null;
}

export function enqueueMediaJob(input: {
  kind: "image" | "video";
  prompt: string;
  model: string;
  size?: string;
  aspectRatio?: string;
  resolution?: string;
  seconds?: number;
}): Promise<{ url: string }> {
  const id = `media-${crypto.randomUUID()}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      jobs.delete(id);
      reject(new Error("host-media-timeout: 宿主没有在限定时间内完成这次生成"));
    }, input.kind === "video" ? VIDEO_WAIT_MS : IMAGE_WAIT_MS);
    timer.unref?.();
    jobs.set(id, {
      id,
      kind: input.kind,
      prompt: input.prompt,
      model: input.model,
      ...(input.size ? { size: input.size } : {}),
      ...(input.aspectRatio ? { aspectRatio: input.aspectRatio } : {}),
      ...(input.resolution ? { resolution: input.resolution } : {}),
      ...(input.seconds ? { seconds: input.seconds } : {}),
      createdAt: Date.now(),
      assigned: false,
      resolve,
      reject,
      timer,
    });
  });
}

/** 取一条待执行作业（插件长轮询用）；没有就返回 null。 */
export function takeMediaJob(): Omit<MediaBridgeJob, "resolve" | "reject" | "timer" | "assigned"> | null {
  for (const job of jobs.values()) {
    if (job.assigned) continue;
    job.assigned = true;
    return {
      id: job.id,
      kind: job.kind,
      prompt: job.prompt,
      model: job.model,
      ...(job.size ? { size: job.size } : {}),
      ...(job.aspectRatio ? { aspectRatio: job.aspectRatio } : {}),
      ...(job.resolution ? { resolution: job.resolution } : {}),
      ...(job.seconds ? { seconds: job.seconds } : {}),
      createdAt: job.createdAt,
    };
  }
  return null;
}

export function completeMediaJob(id: string, outcome: { url?: string; error?: string }): boolean {
  const job = jobs.get(id);
  if (!job) return false;
  clearTimeout(job.timer);
  jobs.delete(id);
  if (outcome.url) job.resolve({ url: outcome.url });
  else job.reject(new Error(outcome.error || "host-media-failed: 宿主生成失败但没有给出原因"));
  return true;
}

export function pendingMediaJobs(): number {
  return jobs.size;
}
