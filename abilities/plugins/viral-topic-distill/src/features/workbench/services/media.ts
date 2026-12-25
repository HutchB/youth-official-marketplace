import type { PluginArtifactRef, PluginJob, PluginMediaArtifact, PluginMediaProviderDescriptor } from "@vetta-org/plugin-sdk";
import type { MediaOption } from "../../../domain/types";
import type { AppDeps } from "./deps";

type Cap = PluginMediaProviderDescriptor["capabilities"][number];

function hasGenerate(cap: Cap, kind: "image" | "video"): boolean {
  return cap.operation === "generate" && cap.kind === kind;
}

function modesOf(cap: Cap): string[] {
  return cap.operation === "generate" && Array.isArray(cap.modes) ? [...cap.modes] : [];
}

type LooseCapability = {
  operation?: string;
  kind?: string;
  modes?: readonly string[];
  aspectRatios?: readonly string[];
  resolutions?: readonly string[];
  durationsSeconds?: readonly number[];
  models?: ReadonlyArray<{
    id?: string;
    displayName?: string;
    modes?: readonly string[];
    aspectRatios?: readonly string[];
    resolutions?: readonly string[];
  }>;
};

function capabilityMatches(cap: LooseCapability, kind: "image" | "video"): boolean {
  if (cap.operation && cap.operation !== "generate") return false;
  if (cap.kind) return cap.kind === kind;
  // 部分宿主描述符省略 kind，只给 modes；从 modes 推断。
  const modes = Array.isArray(cap.modes) ? cap.modes : [];
  return modes.some((mode) => mode.endsWith(kind));
}

/**
 * 把宿主媒体 Provider 描述符投影成可选项。
 * 容错：provider.capabilities 可能缺失、cap.kind 可能省略、模型目录可能位于 provider 级。
 */
export function mediaOptions(providers: readonly PluginMediaProviderDescriptor[], kind: "image" | "video"): MediaOption[] {
  const out: MediaOption[] = [];
  const seen = new Set<string>();
  const providerList = providers as unknown as readonly PluginMediaProviderDescriptor[] | { providers?: readonly PluginMediaProviderDescriptor[] };
  const rawProviders = Array.isArray(providerList)
    ? providerList
    : providerList && typeof providerList === "object" && Array.isArray((providerList as { providers?: unknown }).providers)
      ? ((providerList as { providers?: readonly PluginMediaProviderDescriptor[] }).providers ?? [])
      : [];
  for (const provider of rawProviders) {
    if (!provider || typeof provider !== "object") continue;
    const providerAny = provider as unknown as {
      id?: string;
      displayName?: string;
      capabilities?: readonly LooseCapability[];
      models?: LooseCapability["models"];
    };
    const providerId = String(providerAny.id ?? "");
    if (!providerId) continue;
    const providerName = String(providerAny.displayName ?? providerId);
    const capabilities = Array.isArray(providerAny.capabilities) ? providerAny.capabilities : [];
    const capabilityList: LooseCapability[] = capabilities.length
      ? capabilities
      : Array.isArray(providerAny.models)
        ? [{ operation: "generate", modes: providerAny.models.flatMap((m) => m.modes ?? []), models: providerAny.models }]
        : [];
    for (const cap of capabilityList) {
      if (!capabilityMatches(cap, kind)) continue;
      const capModes = Array.isArray(cap.modes) ? [...cap.modes] : [];
      const models = Array.isArray(cap.models) && cap.models.length > 0 ? cap.models : [null];
      for (const model of models) {
        const modelId = model?.id ?? undefined;
        const key = `${providerId}::${modelId ?? ""}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          providerId,
          providerName,
          ...(modelId ? { modelId } : {}),
          ...(model?.displayName || providerName ? { modelName: model?.displayName ?? providerName } : {}),
          aspectRatios: [...(model?.aspectRatios ?? cap.aspectRatios ?? [])],
          resolutions: [...(model?.resolutions ?? cap.resolutions ?? [])],
          durations: [...(Array.isArray(cap.durationsSeconds) ? cap.durationsSeconds : [])],
          modes: [...(model?.modes ?? capModes)],
        });
      }
    }
  }
  return out;
}

const MEDIA_ERROR_TEXT: Record<string, string> = {
  unauthenticated: "宿主里对应的模型提供方还没有登录 / 配置 Key，请到 Youth 设置里配置。",
  "provider-unavailable": "当前没有可用的媒体模型，请先在宿主设置里配置图片或视频模型。",
  "operation-unsupported": "当前模型不支持所选生成方式（例如文生视频），请换一个模型。",
  "invalid-request": "生成请求被模型拒绝，尝试缩短或改写提示词。",
  "not-entitled": "当前账号没有该模型的权益。",
  "quota-exhausted": "该模型额度已用完。",
  "content-rejected": "模型拒绝了这段提示词，请调整描述后重试。",
  "provider-timeout": "模型生成超时，可以重试。",
  "provider-failed": "模型生成失败，可以重试或换一个模型。",
  cancelled: "生成已取消。",
};

export function mediaErrorText(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code && MEDIA_ERROR_TEXT[code]) return MEDIA_ERROR_TEXT[code];
  return error instanceof Error ? error.message : String(error);
}

function mediaErrorCode(error: unknown): string | undefined {
  const direct = (error as { code?: string } | null)?.code;
  if (typeof direct === "string") return direct;
  const nested = (error as { failure?: { code?: string }; error?: { code?: string } } | null);
  return nested?.failure?.code ?? nested?.error?.code;
}

function toMediaError(failure: unknown): Error & { code?: string } {
  const code = mediaErrorCode(failure);
  const error = new Error(mediaErrorText(failure)) as Error & { code?: string };
  if (code) error.code = code;
  return error;
}

function uniqueCandidates(options: readonly MediaOption[], preferred?: MediaOption, compatible?: (option: MediaOption) => boolean): MediaOption[] {
  const list: MediaOption[] = [];
  const seen = new Set<string>();
  const add = (option: MediaOption | undefined) => {
    if (!option) return;
    const key = `${option.providerId}::${option.modelId ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    list.push(option);
  };
  add(preferred);
  for (const option of options) if (compatible?.(option) ?? true) add(option);
  for (const option of options) add(option);
  return list;
}

function pickOption(options: readonly MediaOption[], providerId: string, modelId: string): MediaOption {
  return (
    options.find((o) => o.providerId === providerId && (!modelId || o.modelId === modelId)) ??
    options.find((o) => o.providerId === providerId) ??
    options[0]!
  );
}

export interface MediaProgress {
  value: number;
  phase?: string;
}

function normalizeProgress(value: number | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value > 1 ? value / 100 : value));
}

async function runJob(
  deps: AppDeps,
  job: PluginJob<PluginMediaArtifact>,
  options: { onProgress?: (progress: MediaProgress) => void; timeoutMs?: number; shouldCancel?: () => boolean } = {},
): Promise<{ url: string; blobId: string; mimeType: string }> {
  if (job.status === "failed") throw toMediaError(job.error);
  const timeoutMs = options.timeoutMs ?? 300_000;
  const started = Date.now();
  let current: PluginJob<PluginMediaArtifact> = job;
  options.onProgress?.({ value: 0.05, phase: "任务已提交" });
  while (current.status === "queued" || current.status === "running") {
    if (options.shouldCancel?.()) {
      await deps.media.cancel?.(current.id).catch(() => undefined);
      const abort = new Error(MEDIA_ERROR_TEXT.cancelled) as Error & { code?: string };
      abort.code = "cancelled";
      throw abort;
    }
    if (Date.now() - started > timeoutMs) {
      await deps.media.cancel?.(current.id).catch(() => undefined);
      throw new Error(`生成超时（已等待 ${Math.round((Date.now() - started) / 1000)} 秒），请重试或换一个模型。`);
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
    try {
      current = deps.media.get
        ? await deps.media.get(current)
        : await Promise.race([
            deps.media.wait(current, { pollIntervalMs: 800 }),
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error("生成响应超时")), Math.max(1_000, timeoutMs - (Date.now() - started)))),
          ]);
    } catch (error) {
      // 轮询暂时失败（例如宿主正在切换会话）时继续尝试，直到超时。
      if (Date.now() - started > timeoutMs) throw error;
      continue;
    }
    const elapsedRatio = Math.min(0.9, 0.1 + ((Date.now() - started) / timeoutMs) * 0.6);
    const value = Math.max(normalizeProgress(current.progress?.value), elapsedRatio);
    options.onProgress?.({ value, phase: current.progress?.phase ?? (current.status === "queued" ? "排队中" : "模型生成中") });
  }
  if (current.status !== "succeeded") throw toMediaError(current.error ?? new Error("生成未完成"));
  options.onProgress?.({ value: 0.96, phase: "保存结果" });
  const artifact = current.artifacts[0] as PluginMediaArtifact | undefined;
  if (!artifact) throw new Error("模型任务完成但没有返回文件");
  const persisted = await deps.media.persist(artifact as PluginArtifactRef);
  options.onProgress?.({ value: 1, phase: "完成" });
  return persisted;
}

export async function generateImage(
  deps: AppDeps,
  request: {
    prompt: string;
    options: readonly MediaOption[];
    providerId?: string;
    modelId?: string;
    aspectRatio?: string;
    dimensions?: { width: number; height: number };
    onProgress?: (progress: MediaProgress) => void;
    timeoutMs?: number;
    shouldCancel?: () => boolean;
  },
): Promise<{ url: string; blobId: string; mimeType: string; providerId: string; modelId?: string; prompt: string }> {
  if (!request.options.length) throw new Error(MEDIA_ERROR_TEXT["provider-unavailable"]);
  const preferred = pickOption(request.options, request.providerId ?? "", request.modelId ?? "");
  const candidates = uniqueCandidates(request.options, preferred, (option) => !option.modes.length || option.modes.includes("text-to-image"));
  let lastError: unknown = null;
  for (const option of candidates) {
    const aspect = request.aspectRatio && option.aspectRatios.includes(request.aspectRatio) ? request.aspectRatio : request.aspectRatio || option.aspectRatios[0];
    const mode = (option.modes.includes("text-to-image") || !option.modes.length ? "text-to-image" : option.modes[0]!) as "text-to-image" | "image-to-image";
    try {
      const job = await deps.media.submit({
        operation: "generate",
        providerId: option.providerId,
        ...(option.modelId ? { modelId: option.modelId } : {}),
        kind: "image",
        mode,
        prompt: request.prompt,
        ...(request.dimensions ? { dimensions: request.dimensions } : {}),
        ...(aspect ? { aspectRatio: aspect } : {}),
        inputs: [],
      });
      const result = await runJob(deps, job, { onProgress: request.onProgress, timeoutMs: request.timeoutMs ?? 180_000, shouldCancel: request.shouldCancel });
      return { ...result, providerId: option.providerId, modelId: option.modelId, prompt: request.prompt };
    } catch (error) {
      lastError = error;
      const code = mediaErrorCode(error);
      // 选中的提供方未登录/不可用时，自动尝试下一个宿主已配置的图片模型（顶部模型菜单仍可手动指定）
      if (code === "unauthenticated" || code === "provider-unavailable" || code === "not-entitled") continue;
      throw error;
    }
  }
  const finalError = toMediaError(lastError);
  if (candidates.length > 1) finalError.message = `${finalError.message}（已自动尝试 ${candidates.length} 个宿主图片模型，可在顶部「模型」菜单切换提供方）`;
  throw finalError;
}

export async function generateVideo(
  deps: AppDeps,
  request: {
    prompt: string;
    options: readonly MediaOption[];
    providerId?: string;
    modelId?: string;
    aspectRatio?: string;
    resolution?: string;
    durationSeconds?: number;
    imageBlobId?: string;
    onProgress?: (progress: MediaProgress) => void;
    timeoutMs?: number;
    shouldCancel?: () => boolean;
  },
): Promise<{ url: string; blobId: string; mimeType: string; providerId: string; modelId?: string; prompt: string }> {
  if (!request.options.length) throw new Error(MEDIA_ERROR_TEXT["provider-unavailable"]);
  const preferred = pickOption(request.options, request.providerId ?? "", request.modelId ?? "");
  const candidates = uniqueCandidates(
    request.options,
    preferred,
    (option) => option.modes.length === 0 || option.modes.includes("text-to-video") || (Boolean(request.imageBlobId) && option.modes.includes("image-to-video")),
  );
  let lastError: unknown = null;
  for (const option of candidates) {
    const wantsI2V = Boolean(request.imageBlobId) && option.modes.includes("image-to-video");
    const mode = (wantsI2V ? "image-to-video" : option.modes.includes("text-to-video") ? "text-to-video" : (option.modes[0] ?? "text-to-video")) as "text-to-video" | "image-to-video" | "video-to-video" | "reference-to-video";
    const aspect = request.aspectRatio && option.aspectRatios.includes(request.aspectRatio) ? request.aspectRatio : option.aspectRatios[0];
    const resolution = request.resolution && option.resolutions.includes(request.resolution) ? request.resolution : option.resolutions[0];
    const durationSources = option.durations.length ? option.durations : [];
    const duration = request.durationSeconds && durationSources.includes(request.durationSeconds) ? request.durationSeconds : durationSources[0];
    try {
      const job = await deps.media.submit({
        operation: "generate",
        providerId: option.providerId,
        ...(option.modelId ? { modelId: option.modelId } : {}),
        kind: "video",
        mode,
        prompt: request.prompt,
        ...(aspect ? { aspectRatio: aspect } : {}),
        ...(resolution ? { resolution } : {}),
        ...(duration ? { durationSeconds: duration } : {}),
        inputs: wantsI2V && request.imageBlobId ? [{ kind: "image", mimeType: "image/png", source: { type: "plugin-blob", blobId: request.imageBlobId } }] : [],
      });
      const result = await runJob(deps, job, { onProgress: request.onProgress, timeoutMs: request.timeoutMs ?? 600_000, shouldCancel: request.shouldCancel });
      return { ...result, providerId: option.providerId, modelId: option.modelId, prompt: request.prompt };
    } catch (error) {
      lastError = error;
      const code = mediaErrorCode(error);
      if (code === "unauthenticated" || code === "provider-unavailable" || code === "not-entitled") continue;
      throw error;
    }
  }
  const finalError = toMediaError(lastError);
  if (candidates.length > 1) finalError.message = `${finalError.message}（已自动尝试 ${candidates.length} 个宿主视频模型，可在顶部「模型」菜单切换提供方）`;
  throw finalError;
}
