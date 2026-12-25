/**
 * 宿主媒体模型的执行侧：替画布把图片/视频真正生成出来。
 *
 * 画布没有宿主的模型凭据，宿主也没有画布的渠道；桥只传"要做一件事"，凭据始终留在
 * 各自一侧。执行链是：桥的队列 → 本模块 `ctx.media.submit` → 轮询到完成 → 回 URL。
 *
 * 为什么是长轮询：宿主的媒体任务是异步的（几十秒到几分钟），而画布那个 HTTP 请求
 * 正挂着等结果。执行器只要活着并在轮询，桥就会把作业交给它。
 */
import type { PluginContext } from "@vetta-org/plugin-sdk";
import { bridgeAuthHeaders, serviceBaseUrl } from "../../domain/canvas-bridge-client";
import { splitMediaModelKey } from "../../domain/canvas-channel-projection";

export interface HostMediaJob {
  id: string;
  kind: "image" | "video";
  prompt: string;
  model: string;
  size?: string;
  aspectRatio?: string;
  resolution?: string;
  seconds?: number;
}

/** "1024x1024" → {width, height}；不是该形状就返回 undefined。 */
export function dimensionsFromSize(size: string | undefined): { width: number; height: number } | undefined {
  const match = /^(\d+)\s*[xX×]\s*(\d+)$/.exec(size ?? "");
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return width > 0 && height > 0 ? { width, height } : undefined;
}

const POLL_INTERVAL_MS = 1500;

/** 一次执行 = 取作业 → 提交 → 等完成 → 回报。失败也要回报，否则画布那边会挂到超时。 */
export class MediaJobExecutor {
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly ctx: PluginContext) {}

  start(): void {
    this.stopped = false;
    void this.loop();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(delay = POLL_INTERVAL_MS): void {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.loop(), delay);
  }

  private async loop(): Promise<void> {
    if (this.stopped) return;
    try {
      const base = await serviceBaseUrl(this.ctx);
      if (!base) {
        this.schedule(3000);
        return;
      }
      const auth = await bridgeAuthHeaders(this.ctx);
      const response = await fetch(`${base}/bridge/media/jobs`, { headers: auth });
      if (!response.ok) {
        this.schedule();
        return;
      }
      const body = (await response.json()) as { job?: HostMediaJob | null };
      if (!body.job) {
        this.schedule();
        return;
      }
      // 有活就先立刻跑，跑完再排下一次轮询。
      await this.run(body.job, base, await bridgeAuthHeaders(this.ctx));
      this.schedule(200);
    } catch {
      // 桥没起/服务重启：退避重试，不要打日志刷屏。
      this.schedule(3000);
    }
  }

  private async run(job: HostMediaJob, base: string, auth: Record<string, string>): Promise<void> {
    try {
      // 画布回传的 model 是 `providerId::modelId`：宿主 submit 需要两段身份。
      // 没有分隔符时按旧约定把整串当 providerId——画布自己的模型注册走的就是那条路。
      const identity = splitMediaModelKey(job.model);
      // 宿主 ctx.media.submit 是 union（generate / compose / transcode），必须带 `operation`；
      // 并且只认 dimensions / aspectRatio / resolution / durationSeconds —— 传 `size`
      // 会整个 union 校验失败（"Expected union value"），这是视频桥 502 的直接原因。
      const dimensions = dimensionsFromSize(job.size);
      const submitted = await this.ctx.media.submit({
        operation: "generate",
        providerId: identity.providerId,
        ...(identity.modelId ? { modelId: identity.modelId } : {}),
        kind: job.kind === "video" ? "video" : "image",
        mode: job.kind === "video" ? "text-to-video" : "text-to-image",
        prompt: job.prompt,
        ...(dimensions ? { dimensions } : {}),
        ...(job.aspectRatio ? { aspectRatio: job.aspectRatio } : {}),
        ...(job.resolution ? { resolution: job.resolution } : {}),
        ...(job.seconds ? { durationSeconds: job.seconds } : {}),
        inputs: [],
      });

      // ctx.media 没有 getJob：等任务用 ctx.jobs.wait（宿主自己的任务表）。
      const done = await this.ctx.jobs.wait(submitted);
      const status = String(done.status ?? "");
      if (status !== "succeeded" && status !== "completed") {
        throw new Error(done.error?.message ?? `host-media-${status || "failed"}`);
      }
      const artifact = done.artifacts?.[0];
      if (!artifact) {
        await this.report(base, auth, job.id, { error: "host-media-empty: 宿主任务完成但没有产物" });
        return;
      }
      // 产物只有临时引用，画布要的是可下载 URL：先落到插件 blob 再取 url。
      const persisted = await this.ctx.artifacts.persist(artifact, { type: "plugin-blob" });
      if (persisted.type !== "plugin-blob") {
        await this.report(base, auth, job.id, { error: "host-media-not-url: 产物落在工作区，画布拿不到 URL" });
        return;
      }
      // vetta-media:// 自定义协议画布 Go 后端下载不了（报「作品已生成，但保存未完成：下载结果失败」），
      // 所以把 blob 内容一并回报，由桥暴露成本地短时 HTTP 地址。
      try {
        const blob = await this.ctx.storage.readBlob(persisted.blobId);
        if (blob) {
          await this.report(base, auth, job.id, {
            url: persisted.url,
            blob: { mimeType: blob.mimeType, data: blob.data },
          });
        } else {
          await this.report(base, auth, job.id, { url: persisted.url });
        }
      } catch {
        await this.report(base, auth, job.id, { url: persisted.url });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.report(base, auth, job.id, { error: message.slice(0, 300) });
    }
  }

  private async report(
    base: string,
    auth: Record<string, string>,
    jobId: string,
    outcome: { url?: string; error?: string; blob?: { mimeType: string; data: string } },
  ): Promise<void> {
    try {
      await fetch(`${base}/bridge/media/jobs/${jobId}/result`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify(outcome),
      });
    } catch {
      // 回报失败等于画布那次请求会超时——已经尽力，不重试（作业已被取走）。
    }
  }
}
