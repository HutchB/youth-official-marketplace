/**
 * 渠道投影的纯函数层。
 *
 * 画布的创作目录读 `GET /api/model-catalog`，数据源是**系统渠道模型**，因此一条模型要能被
 * 创作页看见并使用，必须同时满足：渠道 `enabled`、渠道模型 `enabled`、能力配置可解析、
 * 至少一个已启用的有效价格档（`available` 由它派生）。这套过滤在
 * `backend/internal/app/model_catalog.go` 里逐条成立，所以「连接」写的是三级，
 * 而写没写对只能靠**读回同一张目录**确认。
 *
 * 这里不碰 IO：payload 形状与读回分类都是纯函数，`verify-channel-projection.mjs` 直接测它们。
 */

/** 画布没有「来源」字段，只能用名字前缀认领自己的渠道。 */
export const BRIDGE_CHANNEL_PREFIX = "youth-bridge-";
export const BRIDGE_CHANNEL_NAME = `${BRIDGE_CHANNEL_PREFIX}host-text`;
/** 画布目录里给这批模型的分组名。 */
export const BRIDGE_CHANNEL_LABEL = "Youth";
/** shim 暴露的是 OpenAI 兼容的 `/bridge/v1`，所以协议只能是它。 */
export const BRIDGE_CHANNEL_PROTOCOL = "chat-completion";

/** 创建渠道时**不带** `models`：那条路径会建出禁用且无价的渠道模型。 */
export const EMPTY_CHANNEL_MODELS: string[] = [];

export interface HostTextModel {
  modelKey: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
}

export interface BridgeChannelPayload {
  name: string;
  baseUrl: string;
  apiKey: string;
  models: string[];
  enabled: boolean;
}

export interface BridgeChannelModelPayload {
  modelKey: string;
  providerModelKey: string;
  displayName: string;
  channelLabel: string;
  capability: "text";
  protocol: string;
  enabled: boolean;
  billingMode: "fixed_request";
  unitPriceMicrocredits: number;
  priceConfigured: boolean;
  capabilityConfig: {
    version: number;
    text: {
      streaming: boolean;
      contextWindowTokens: number;
      maxOutputTokens: number;
      references: {
        promptMaxChars: number;
        maxImages: number;
        maxImageBytes: number;
        maxVideos: number;
        maxVideoBytes: number;
      };
    };
  };
}

export type BlockedReason = "unavailable" | "wrong-capability" | "no-capability";

export interface ProjectionReport {
  channelFound: boolean;
  usable: string[];
  blocked: Array<{ modelKey: string; reason: BlockedReason }>;
  missing: string[];
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
  return Math.min(max, Math.max(min, number));
}

/**
 * 能力参数按画布自己的校验区间夹住：上下文 4096–10,000,000，输出 256–1,000,000
 * 且必须小于上下文，提示词字符数至少 1（`model_capability_validate.go:19-37`）。
 */
export function textCapabilityConfig(model: Pick<HostTextModel, "contextWindow" | "maxOutputTokens">) {
  const contextWindowTokens = clampInt(model.contextWindow, 4096, 10_000_000, 128_000);
  const maxOutputTokens = clampInt(model.maxOutputTokens, 256, Math.min(1_000_000, contextWindowTokens - 1), 16_384);
  return {
    version: 1,
    text: {
      streaming: true,
      contextWindowTokens,
      maxOutputTokens,
      references: {
        promptMaxChars: 32_000,
        maxImages: 0,
        maxImageBytes: 0,
        maxVideos: 0,
        maxVideoBytes: 0,
      },
    },
  };
}

/**
 * 只投影文本能力。shim 的 `/bridge/v1/images|videos/generations` 恒回
 * `501 host-media-not-exposed`，把媒体模型也写进画布只会造出点了必然失败的条目。
 */
export function selectBridgeTextModels(
  models: Array<{ modelKey?: unknown; name?: unknown; input?: unknown; contextWindow?: unknown; maxTokens?: unknown }>,
): HostTextModel[] {
  const seen = new Set<string>();
  const selected: HostTextModel[] = [];
  for (const model of models) {
    const modelKey = typeof model.modelKey === "string" ? model.modelKey.trim() : "";
    if (!modelKey || seen.has(modelKey)) continue;
    const input = Array.isArray(model.input) ? model.input : [];
    if (!input.includes("text")) continue;
    seen.add(modelKey);
    selected.push({
      modelKey,
      displayName: typeof model.name === "string" && model.name.trim() ? model.name.trim() : modelKey,
      contextWindow: typeof model.contextWindow === "number" ? model.contextWindow : 0,
      maxOutputTokens: typeof model.maxTokens === "number" ? model.maxTokens : 16_384,
    });
  }
  return selected;
}

export function bridgeChannelPayload(baseUrl: string, token: string): BridgeChannelPayload {
  return {
    name: BRIDGE_CHANNEL_NAME,
    baseUrl: `${baseUrl.replace(/\/+$/, "")}/bridge/v1`,
    apiKey: token,
    models: [...EMPTY_CHANNEL_MODELS],
    enabled: true,
  };
}

/**
 * 免费固定价是刻意的：桥接是本机中继，不产生计费。缺这一级时画布算 `available: false`，
 * 模型在创作页里等于不存在。
 */
export function bridgeChannelModelPayload(model: HostTextModel): BridgeChannelModelPayload {
  return {
    modelKey: model.modelKey,
    providerModelKey: model.modelKey,
    displayName: model.displayName,
    channelLabel: BRIDGE_CHANNEL_LABEL,
    capability: "text",
    protocol: BRIDGE_CHANNEL_PROTOCOL,
    enabled: true,
    billingMode: "fixed_request",
    unitPriceMicrocredits: 0,
    priceConfigured: true,
    capabilityConfig: textCapabilityConfig(model),
  };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function channelsOf(raw: unknown): Record<string, unknown>[] {
  const body = record(raw);
  const data = record(body.data);
  const list = [data.channels, body.channels].find(Array.isArray);
  return Array.isArray(list) ? list.map(record) : [];
}

/**
 * 读回分类：画布 UI 用的就是这张目录，所以这里是唯一可信的「用户能看见了吗」。
 * 不猜状态码、不看自己刚发的 payload。
 */
export function classifyProjection(
  raw: unknown,
  channelId: string,
  wanted: string[],
  capability: "text" | "image" | "video" = "text",
): ProjectionReport {
  const channel = channelsOf(raw).find((item) => text(item.id) === channelId);
  if (!channel) return { channelFound: false, usable: [], blocked: [], missing: [...wanted] };

  const rows = Array.isArray(channel.models) ? channel.models.map(record) : [];
  const byKey = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const key = text(row.modelKey);
    if (key) byKey.set(key, row);
  }

  const usable: string[] = [];
  const blocked: Array<{ modelKey: string; reason: BlockedReason }> = [];
  const missing: string[] = [];
  for (const modelKey of wanted) {
    const row = byKey.get(modelKey);
    if (!row) {
      missing.push(modelKey);
      continue;
    }
    if (text(row.capability) !== capability) {
      blocked.push({ modelKey, reason: "wrong-capability" });
      continue;
    }
    if (!record(row.capabilityConfig)[capability]) {
      blocked.push({ modelKey, reason: "no-capability" });
      continue;
    }
    if (row.available !== true) {
      blocked.push({ modelKey, reason: "unavailable" });
      continue;
    }
    usable.push(modelKey);
  }
  return { channelFound: true, usable, blocked, missing };
}

/** 需要在自家渠道里删掉的陈旧 modelKey：目录里有、但宿主已经不再提供。 */
export function staleChannelModelKeys(existingKeys: string[], wanted: string[]): string[] {
  const keep = new Set(wanted);
  return existingKeys.filter((key) => key && !keep.has(key));
}

// --- 反方向：宿主的图片模型 → 画布渠道---

/** 图片渠道单独一条：渠道协议与文本不同，混在文本渠道里会让画布按 chat 协议发送。 */
export const BRIDGE_IMAGE_CHANNEL_NAME = `${BRIDGE_CHANNEL_PREFIX}host-image`;
export const BRIDGE_IMAGE_PROTOCOL = "openai-image";

export interface HostImageModel {
  /** `providerId::modelId`：画布只回一个字符串，执行侧要靠它还原成宿主的两段身份。 */
  modelKey: string;
  providerId: string;
  modelId: string;
  displayName: string;
  aspectRatios: readonly string[];
  /** 视频模型可选的时长（秒）；没有就用 []，落到固定值兜底。 */
  durationsSeconds?: readonly number[];
}

export interface BridgeImageChannelModelPayload {
  modelKey: string;
  providerModelKey: string;
  displayName: string;
  channelLabel: string;
  capability: "image";
  protocol: string;
  enabled: boolean;
  billingMode: "fixed_request";
  unitPriceMicrocredits: number;
  priceConfigured: boolean;
  capabilityConfig: {
    version: number;
    image: {
      parameters: null;
      references: { promptMaxChars: number; maxImages: number; maxImageBytes: number; maskSupported: boolean };
      size: { parameter: string; values: string[]; default: string; allowCustom: boolean };
      resolution: { supported: boolean; values: string[]; default: string };
      quality: { supported: boolean; values: string[]; default: string };
      responseFormat: { supported: boolean; default: string };
      outputFormat: { supported: boolean; default: string };
      transparentBackground: { supported: boolean; default: boolean };
      maxOutputs: number;
    };
  };
}

// 不能用 "::"：画布的模型选择器把 `::` 当成「渠道::模型」的拼接符，会先拆一遍再匹配，
// 于是 modelKey 里自带 `::` 的系统模型在前端被过滤成 0 个可用（图片/视频消失、文本正常）。
export const MEDIA_KEY_SEPARATOR = "|";

export function mediaModelKey(providerId: string, modelId: string): string {
  return `${providerId}${MEDIA_KEY_SEPARATOR}${modelId}`;
}

export function splitMediaModelKey(value: string): { providerId: string; modelId?: string } {
  const index = value.indexOf(MEDIA_KEY_SEPARATOR);
  if (index <= 0) return { providerId: value };
  const providerId = value.slice(0, index);
  const modelId = value.slice(index + MEDIA_KEY_SEPARATOR.length);
  return modelId ? { providerId, modelId } : { providerId };
}

/**
 * 从宿主媒体 Provider 里挑出可生成的图片模型。
 *
 * 只挑 `operation: generate` 且带 `image` 能力的描述；模型清单缺省表示「provider 级能力」，
 * 用 provider 自己做 modelId——宿主的 submit 接受这种写法。视频暂不投影（见 ）：
 * 时长/分辨率/操作集合的校验面比图片大，没验证过就不写进画布造成"点了必然失败"的条目。
 */
export function selectHostMediaModels(
  providers: ReadonlyArray<{
    id: string;
    displayName?: string;
    capabilities?: ReadonlyArray<{
      operation?: string;
      kind?: string;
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
    }>;
  }>,
  kind: "image" | "video" = "image",
): HostImageModel[] {
  const selected: HostImageModel[] = [];
  const seen = new Set<string>();
  for (const provider of providers) {
    for (const capability of provider.capabilities ?? []) {
      if (capability.operation !== "generate" || capability.kind !== kind) continue;
      const models = Array.isArray(capability.models) && capability.models.length > 0 ? capability.models : [null];
      for (const model of models) {
        const modelId = model?.id ?? provider.id;
        const modelKey = mediaModelKey(provider.id, modelId);
        if (seen.has(modelKey)) continue;
        seen.add(modelKey);
        selected.push({
          modelKey,
          providerId: provider.id,
          modelId,
          displayName: model?.displayName ?? provider.displayName ?? modelId,
          aspectRatios: Array.isArray(model?.aspectRatios)
            ? model.aspectRatios
            : Array.isArray(capability.aspectRatios)
              ? capability.aspectRatios
              : [],
          durationsSeconds: Array.isArray((capability as any).durationsSeconds) ? (capability as any).durationsSeconds : [],
        });
      }
    }
  }
  return selected;
}

export function selectHostImageModels(providers: Parameters<typeof selectHostMediaModels>[0]): HostImageModel[] {
  return selectHostMediaModels(providers, "image");
}

/**
 * 图片能力配置的最小合规形状（`model_capability_validate.go:validateImageCapabilityConfig`）：
 * 默认尺寸必须属于可选值、单次 1 张、提示词上限在 1..1e6。其它维度一律声明不支持——
 * 未声明的能力让画布隐藏对应控件，比写一个点不动的开关诚实。
 */
export function imageCapabilityConfig(model: Pick<HostImageModel, "aspectRatios">) {
  const ratios = model.aspectRatios.filter((ratio) => /^\d+:\d+$/.test(ratio));
  const preferred = ratios.includes("1:1") ? "1:1" : (ratios[0] ?? "1:1");
  return {
    version: 1,
    image: {
      parameters: null,
      references: { promptMaxChars: 32_000, maxImages: 0, maxImageBytes: 0, maskSupported: false },
      size: { parameter: "aspect_ratio", values: ratios.length > 0 ? ratios : ["1:1"], default: preferred, allowCustom: false },
      resolution: { supported: false, values: [] as string[], default: "" },
      quality: { supported: false, values: [] as string[], default: "" },
      responseFormat: { supported: false, default: "" },
      outputFormat: { supported: false, default: "" },
      transparentBackground: { supported: false, default: false },
      maxOutputs: 1,
    },
  };
}

export function bridgeImageChannelModelPayload(model: HostImageModel): BridgeImageChannelModelPayload {
  return {
    modelKey: model.modelKey,
    providerModelKey: model.modelKey,
    displayName: model.displayName,
    channelLabel: BRIDGE_CHANNEL_LABEL,
    capability: "image",
    protocol: BRIDGE_IMAGE_PROTOCOL,
    enabled: true,
    billingMode: "fixed_request",
    unitPriceMicrocredits: 0,
    priceConfigured: true,
    capabilityConfig: imageCapabilityConfig(model),
  };
}


// --- 宿主视频模型写入画布视频渠道 ---

export const BRIDGE_VIDEO_CHANNEL_NAME = `${BRIDGE_CHANNEL_PREFIX}host-video`;
export const BRIDGE_VIDEO_PROTOCOL = "newapi";

export interface BridgeVideoChannelModelPayload {
  modelKey: string;
  providerModelKey: string;
  displayName: string;
  channelLabel: string;
  capability: "video";
  protocol: string;
  enabled: boolean;
  billingMode: "fixed_request";
  unitPriceMicrocredits: number;
  priceConfigured: boolean;
  capabilityConfig: {
    version: number;
    video: {
      references: {
        promptMaxChars: number;
        minImages: number;
        maxImages: number;
        maxImageBytes: number;
        maxVideos: number;
        maxVideoBytes: number;
        maxVideoDurationSeconds: number;
        maxAudios: number;
        maxAudioBytes: number;
        maxAudioDurationSeconds: number;
      };
      duration:
        | { selection: "enum"; values: number[]; default: number }
        | { selection: "range"; min: number; max: number; step: number; default: number };
      ratios: string[];
      defaultRatio: string;
      resolutions: string[];
      defaultResolution: string;
      generateAudio: { supported: boolean; default: boolean };
      watermark: { supported: boolean; default: boolean };
      operations: string[];
      defaultOperation: string;
    };
  };
}

/** 视频能力配置的最小合规形状：默认比例必须属于可选值、至少一个生成模式。 */
export function videoCapabilityConfig(model: Pick<HostImageModel, "aspectRatios"> & { durationsSeconds?: readonly number[] }) {
  const ratios = model.aspectRatios.filter((ratio) => /^\d+:\d+$/.test(ratio));
  const durations = (model.durationsSeconds ?? []).filter((value) => Number.isFinite(value) && value > 0);
  const defaultRatio = ratios.includes("16:9") ? "16:9" : (ratios[0] ?? "16:9");
  return {
    version: 1,
    video: {
      references: {
        promptMaxChars: 32_000,
        minImages: 0,
        maxImages: 0,
        maxImageBytes: 0,
        maxVideos: 0,
        maxVideoBytes: 0,
        maxVideoDurationSeconds: 0,
        maxAudios: 0,
        maxAudioBytes: 0,
        maxAudioDurationSeconds: 0,
      },
      // 画布只认 range 或 enum 两种时长选择（报错原文：视频时长选择方式仅支持范围或固定值）。
      duration: {
        selection: "enum" as const,
        values: durations.length > 0 ? durations : [5],
        default: durations.length > 0 ? durations[0] : 5,
      },
      ratios: ratios.length > 0 ? ratios : ["16:9"],
      defaultRatio,
      // 目录把「默认分辨率必须在 resolutions 里」当可用性条件；空列表会让模型从
      // 创作目录里消失（后台看得见、前台看不到）。
      resolutions: ["720p"] as string[],
      defaultResolution: "720p",
      generateAudio: { supported: false, default: false },
      watermark: { supported: false, default: false },
      operations: ["text_to_video"],
      defaultOperation: "text_to_video",
    },
  };
}

export function bridgeVideoChannelModelPayload(model: HostImageModel): BridgeVideoChannelModelPayload {
  return {
    modelKey: model.modelKey,
    providerModelKey: model.modelKey,
    displayName: model.displayName,
    channelLabel: BRIDGE_CHANNEL_LABEL,
    capability: "video",
    protocol: BRIDGE_VIDEO_PROTOCOL,
    enabled: true,
    billingMode: "fixed_request",
    unitPriceMicrocredits: 0,
    priceConfigured: true,
    capabilityConfig: videoCapabilityConfig(model),
  };
}
