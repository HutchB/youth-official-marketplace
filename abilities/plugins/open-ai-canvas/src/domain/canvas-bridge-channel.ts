/**
 * 画布渠道的投影。
 *
 * 「让画布用上 Youth 的模型」不是在画布里建一条渠道就完事：画布创作页读的是
 * `GET /api/model-catalog`，而那张目录只收**启用的渠道 + 启用的渠道模型 + 可解析的能力配置 +
 * 至少一个有效价格档**。少任何一级，模型在画布里就等于不存在。
 *
 * 所以这里按三级写：渠道（接线）→ 渠道模型（能力与启用）→ 免费固定价档（`available`）。
 * 写完不宣布成功，而是**读回同一张目录**，按 usable / blocked / missing 分类如实报告——
 * 把「我发了请求」当成「用户看得见」正是 CWE-602 的老毛病。
 *
 * 反方向（画布渠道 → 宿主）早已删除：`GET /api/admin/channels` 是 system 作用域，用户渠道不在其中
 * （ 记录）。把画布的图片/视频模型接进宿主走媒体 Provider，不复制凭据。
 */
import type { PluginContext } from "../runtime-contract";
import {
  BRIDGE_CHANNEL_NAME,
  BRIDGE_CHANNEL_PREFIX,
  BRIDGE_IMAGE_CHANNEL_NAME,
  BRIDGE_VIDEO_CHANNEL_NAME,
  bridgeChannelModelPayload,
  bridgeChannelPayload,
  bridgeImageChannelModelPayload,
  bridgeVideoChannelModelPayload,
  classifyProjection,
  selectBridgeTextModels,
  selectHostImageModels,
  selectHostMediaModels,
  staleChannelModelKeys,
} from "./canvas-channel-projection";
import type { BlockedReason } from "./canvas-channel-projection";
import { bridgeRequest, bridgeToken, BridgeError } from "./canvas-bridge-client";

export { BridgeError as BridgeChannelError } from "./canvas-bridge-client";
export { BRIDGE_CHANNEL_PREFIX } from "./canvas-channel-projection";

interface CanvasChannel {
  id: string;
  name: string;
  baseUrl?: string;
}

interface CanvasChannelModel {
  id: string;
  modelKey: string;
  enabled?: boolean;
}

interface ChannelListBody {
  data?: { channels?: CanvasChannel[] };
  channels?: CanvasChannel[];
}

interface ChannelModelListBody {
  data?: { models?: CanvasChannelModel[] };
  models?: CanvasChannelModel[];
}

export interface BridgeChannelResult {
  channelId: string;
  created: boolean;
  /** 宿主当前提供的文本模型。 */
  requested: string[];
  /** 读回目录后确认「画布看得见且可用」的模型。 */
  usable: string[];
  /** 写进去了但目录判为不可用：价格档、能力配置或启用位没落地。 */
  blocked: Array<{ modelKey: string; reason: BlockedReason }>;
  /** 目录里压根没出现：渠道或渠道模型被画布跳过。 */
  missing: string[];
  /** 写请求本身被拒的模型（能力合同、重复键等）。 */
  rejected: Array<{ modelKey: string; message: string }>;
  /** 在本渠道内清掉的陈旧模型数。 */
  removed: number;
}

function channelsOf(body: ChannelListBody | undefined): CanvasChannel[] {
  return body?.data?.channels ?? body?.channels ?? [];
}

function channelModelsOf(body: ChannelModelListBody | undefined): CanvasChannelModel[] {
  return body?.data?.models ?? body?.models ?? [];
}

function idOf(body: { data?: { channel?: CanvasChannel }; channel?: CanvasChannel } | undefined): string {
  return body?.data?.channel?.id ?? body?.channel?.id ?? "";
}

export async function provisionBridgeChannel(
  ctx: PluginContext,
  baseUrl: string | undefined,
  options: { refreshAll?: boolean; selectedKeys?: readonly string[] } = {},
): Promise<BridgeChannelResult> {
  if (!baseUrl) {
    throw new BridgeError("canvas-channel-write-failed", "canvas service is not running");
  }
  const token = await bridgeToken(ctx);
  const listed = await ctx.ai.listModels();
  const allModels = selectBridgeTextModels(listed.models);
  const wanted = options.selectedKeys ? new Set(options.selectedKeys) : null;
  const models = wanted ? allModels.filter((model) => wanted.has(model.modelKey)) : allModels;
  if (models.length === 0) {
    throw new BridgeError("no-text-models", "the host has no text model available");
  }
  const requested = models.map((model) => model.modelKey);

  // 1. 渠道：只有接线，模型留空（带 models 会让画布建出禁用且无价的渠道模型）。
  const existing = await bridgeRequest<ChannelListBody>(ctx, { path: "/bridge/admin/channels", method: "GET" });
  const channelPayload = bridgeChannelPayload(baseUrl, token);
  const claimed = channelsOf(existing);
  const current = claimed.find((channel) => channel.name === BRIDGE_CHANNEL_NAME)
    ?? claimed.find((channel) => channel.name.startsWith(BRIDGE_CHANNEL_PREFIX));

  let channelId: string;
  let created: boolean;
  if (current) {
    // 地址没变就不 PATCH：每次同步都重写渠道会让画布重建 website 绑定（孤儿行），
    // 并刷新 updatedAt——启动时这一步对宿主是纯开销。
    const wantBaseUrl = channelPayload.baseUrl.replace(/\/+$/, "");
    const currentBaseUrl = (current.baseUrl ?? "").replace(/\/+$/, "");
    if (currentBaseUrl !== wantBaseUrl) {
      await bridgeRequest(ctx, { path: `/bridge/admin/channels/${current.id}`, method: "PATCH", body: channelPayload });
    }
    channelId = current.id;
    created = false;
  } else {
    const response = await bridgeRequest<{ data?: { channel?: CanvasChannel }; channel?: CanvasChannel }>(ctx, {
      path: "/bridge/admin/channels",
      method: "POST",
      body: channelPayload,
    });
    channelId = idOf(response);
    created = true;
    if (!channelId) {
      throw new BridgeError("canvas-channel-write-failed", "canvas accepted the channel but returned no id");
    }
  }

  // 2. 渠道模型：按 modelKey 就地 upsert。逐条写，单条被拒不该拖垮其余模型。
  const listedModels = await bridgeRequest<ChannelModelListBody>(ctx, {
    path: `/bridge/admin/channels/${channelId}/models`,
    method: "GET",
  });
  const existingModels = channelModelsOf(listedModels);
  const existingByKey = new Map(existingModels.map((model) => [model.modelKey, model.id]));

  const rejected: Array<{ modelKey: string; message: string }> = [];
  // 只写「缺失」或「存在但被禁用」的模型：payload 完全由宿主模型目录生成，
  // 重复写同样的内容不会带来新信息，却会让启动时对画布发上百个写请求（宿主明显卡顿）。
  // 需要把能力/价格重新对齐时走手动「重新同步」（refreshAll）。
  let skipped = 0;
  for (const model of models) {
    const row = existingModels.find((item) => item.modelKey === model.modelKey);
    if (!options.refreshAll && row && row.enabled !== false) {
      skipped += 1;
      continue;
    }
    const body = bridgeChannelModelPayload(model);
    try {
      if (row) {
        await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models/${row.id}`, method: "PATCH", body });
      } else {
        await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models`, method: "POST", body });
      }
    } catch (error) {
      rejected.push({ modelKey: model.modelKey, message: error instanceof Error ? error.message : String(error) });
    }
  }

  if (skipped > 0) {
    // 服务端日志：一次性确认「自动同步只补缺」生效，不必每次开画布都发上百个写请求。
    console.log(`[open-ai-canvas] channel models unchanged: skipped ${skipped}/${models.length}`);
  }

  // 3. 陈旧条目：只在自家渠道内删，别人的渠道一个字都不动。
  let removed = 0;
  for (const key of staleChannelModelKeys(existingModels.map((model) => model.modelKey), requested)) {
    const id = existingByKey.get(key);
    if (!id) continue;
    try {
      await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models/${id}`, method: "DELETE" });
      removed += 1;
    } catch {
      // 删不掉不算失败：目录分类会把它算进 missing/blocked，用户看得见。
    }
  }

  // 4. 读回画布 UI 自己用的那张目录，只有它说的话算数。
  const catalog = await bridgeRequest<unknown>(ctx, { path: "/bridge/canvas/model-catalog", method: "GET" });
  const report = classifyProjection(catalog, channelId, requested);
  if (report.usable.length === 0) {
    throw new BridgeError(
      "canvas-models-invisible",
      `canvas catalog shows none of ${requested.length} model(s) (blocked ${report.blocked.length}, missing ${report.missing.length})`,
    );
  }

  if (report.usable.length > 0) {
    await ensureForegroundModels(ctx, channelId, report.usable).catch(() => undefined);
  }

  return {
    channelId,
    created,
    requested,
    usable: report.usable,
    blocked: report.blocked,
    missing: report.missing,
    rejected,
    removed,
  };
}

/**
 * 宿主的图片模型 → 画布图片渠道。
 *
 * 与文本渠道同一套三级写入（渠道 → 渠道模型 → 价格档），只是能力换成 image、协议换成
 * openai-image。执行侧在插件里：画布按 OpenAI 语义 POST `/bridge/v1/images/generations`，
 * shim 挂起作业，`MediaJobExecutor` 用 `ctx.media.submit` 真正生成。
 *
 * 与文本渠道分开建：渠道协议不同，混在一起画布会按 chat 协议发请求。
 */
export async function provisionHostImageChannel(
  ctx: PluginContext,
  baseUrl: string | undefined,
  providers: Parameters<typeof selectHostImageModels>[0],
  selectedKeys?: readonly string[],
): Promise<{ channelId: string; created: boolean; requested: string[]; usable: string[]; blocked: BridgeChannelResult["blocked"]; missing: string[]; rejected: BridgeChannelResult["rejected"]; removed: number }> {
  if (!baseUrl) {
    throw new BridgeError("canvas-channel-write-failed", "canvas service is not running");
  }
  const allModels = selectHostImageModels(providers);
  const wanted = selectedKeys ? new Set(selectedKeys) : null;
  const models = wanted ? allModels.filter((model) => wanted.has(model.modelKey)) : allModels;
  const requested = models.map((model) => model.modelKey);
  const result = {
    channelId: "",
    created: false,
    requested,
    usable: [] as string[],
    blocked: [] as BridgeChannelResult["blocked"],
    missing: [] as string[],
    rejected: [] as BridgeChannelResult["rejected"],
    removed: 0,
  };
  if (models.length === 0) return result;

  const token = await bridgeToken(ctx);
  const payload = {
    ...bridgeChannelPayload(baseUrl, token),
    name: BRIDGE_IMAGE_CHANNEL_NAME,
  };
  const existing = await bridgeRequest<ChannelListBody>(ctx, { path: "/bridge/admin/channels", method: "GET" });
  const claimed = channelsOf(existing);
  const current = claimed.find((channel) => channel.name === BRIDGE_IMAGE_CHANNEL_NAME);

  let channelId: string;
  if (current) {
    const wantBaseUrl = payload.baseUrl.replace(/\/+$/, "");
    if ((current.baseUrl ?? "").replace(/\/+$/, "") !== wantBaseUrl) {
      await bridgeRequest(ctx, { path: `/bridge/admin/channels/${current.id}`, method: "PATCH", body: payload });
    }
    channelId = current.id;
  } else {
    const response = await bridgeRequest<{ data?: { channel?: CanvasChannel }; channel?: CanvasChannel }>(ctx, {
      path: "/bridge/admin/channels",
      method: "POST",
      body: payload,
    });
    channelId = idOf(response);
    result.created = true;
    if (!channelId) {
      throw new BridgeError("canvas-channel-write-failed", "canvas accepted the image channel but returned no id");
    }
  }
  result.channelId = channelId;

  const listedModels = await bridgeRequest<ChannelModelListBody>(ctx, {
    path: `/bridge/admin/channels/${channelId}/models`,
    method: "GET",
  });
  const existingModels = channelModelsOf(listedModels);
  const existingByKey = new Map(existingModels.map((model) => [model.modelKey, model.id]));

  for (const model of models) {
    const row = existingModels.find((item) => item.modelKey === model.modelKey);
    if (row && row.enabled !== false) continue;
    const body = bridgeImageChannelModelPayload(model);
    try {
      if (row) {
        await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models/${row.id}`, method: "PATCH", body });
      } else {
        await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models`, method: "POST", body });
      }
    } catch (error) {
      result.rejected.push({ modelKey: model.modelKey, message: error instanceof Error ? error.message : String(error) });
    }
  }

  for (const key of staleChannelModelKeys(existingModels.map((model) => model.modelKey), requested)) {
    const id = existingByKey.get(key);
    if (!id) continue;
    try {
      await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models/${id}`, method: "DELETE" });
      result.removed += 1;
    } catch {
      // 删不掉不算失败：下次同步还会再试。
    }
  }

  const catalog = await bridgeRequest<unknown>(ctx, { path: "/bridge/canvas/model-catalog", method: "GET" });
  const report = classifyProjection(catalog, channelId, requested, "image");
  result.usable = report.usable;
  result.blocked = report.blocked;
  result.missing = report.missing;
  if (report.usable.length > 0) {
    await ensureForegroundModels(ctx, channelId, report.usable).catch(() => undefined);
  }
  return result;
}

/**
 * 宿主的视频模型 → 画布视频渠道。与图片渠道同构，协议换成 newapi。
 */
export async function provisionHostVideoChannel(
  ctx: PluginContext,
  baseUrl: string | undefined,
  providers: Parameters<typeof selectHostImageModels>[0],
  selectedKeys?: readonly string[],
): Promise<{ channelId: string; created: boolean; requested: string[]; usable: string[]; blocked: BridgeChannelResult["blocked"]; missing: string[]; rejected: BridgeChannelResult["rejected"]; removed: number }> {
  if (!baseUrl) {
    throw new BridgeError("canvas-channel-write-failed", "canvas service is not running");
  }
  const allModels = selectHostMediaModels(providers, "video");
  const wanted = selectedKeys ? new Set(selectedKeys) : null;
  const models = wanted ? allModels.filter((model) => wanted.has(model.modelKey)) : allModels;
  const requested = models.map((model) => model.modelKey);
  const result = {
    channelId: "",
    created: false,
    requested,
    usable: [] as string[],
    blocked: [] as BridgeChannelResult["blocked"],
    missing: [] as string[],
    rejected: [] as BridgeChannelResult["rejected"],
    removed: 0,
  };
  if (models.length === 0) return result;

  const token = await bridgeToken(ctx);
  const payload = {
    ...bridgeChannelPayload(baseUrl, token),
    name: BRIDGE_VIDEO_CHANNEL_NAME,
  };
  const existing = await bridgeRequest<ChannelListBody>(ctx, { path: "/bridge/admin/channels", method: "GET" });
  const claimed = channelsOf(existing);
  const current = claimed.find((channel) => channel.name === BRIDGE_VIDEO_CHANNEL_NAME);

  let channelId: string;
  if (current) {
    const wantBaseUrl = payload.baseUrl.replace(/\/+$/, "");
    if ((current.baseUrl ?? "").replace(/\/+$/, "") !== wantBaseUrl) {
      await bridgeRequest(ctx, { path: `/bridge/admin/channels/${current.id}`, method: "PATCH", body: payload });
    }
    channelId = current.id;
  } else {
    const response = await bridgeRequest<{ data?: { channel?: CanvasChannel }; channel?: CanvasChannel }>(ctx, {
      path: "/bridge/admin/channels",
      method: "POST",
      body: payload,
    });
    channelId = idOf(response);
    result.created = true;
    if (!channelId) {
      throw new BridgeError("canvas-channel-write-failed", "canvas accepted the image channel but returned no id");
    }
  }
  result.channelId = channelId;

  const listedModels = await bridgeRequest<ChannelModelListBody>(ctx, {
    path: `/bridge/admin/channels/${channelId}/models`,
    method: "GET",
  });
  const existingModels = channelModelsOf(listedModels);
  const existingByKey = new Map(existingModels.map((model) => [model.modelKey, model.id]));

  for (const model of models) {
    const row = existingModels.find((item) => item.modelKey === model.modelKey);
    if (row && row.enabled !== false) continue;
    const body = bridgeVideoChannelModelPayload(model);
    try {
      if (row) {
        await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models/${row.id}`, method: "PATCH", body });
      } else {
        await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models`, method: "POST", body });
      }
    } catch (error) {
      result.rejected.push({ modelKey: model.modelKey, message: error instanceof Error ? error.message : String(error) });
    }
  }

  for (const key of staleChannelModelKeys(existingModels.map((model) => model.modelKey), requested)) {
    const id = existingByKey.get(key);
    if (!id) continue;
    try {
      await bridgeRequest(ctx, { path: `/bridge/admin/channels/${channelId}/models/${id}`, method: "DELETE" });
      result.removed += 1;
    } catch {
      // 删不掉不算失败：下次同步还会再试。
    }
  }

  const catalog = await bridgeRequest<unknown>(ctx, { path: "/bridge/canvas/model-catalog", method: "GET" });
  const report = classifyProjection(catalog, channelId, requested, "video");
  result.usable = report.usable;
  result.blocked = report.blocked;
  result.missing = report.missing;
  if (report.usable.length > 0) {
    await ensureForegroundModels(ctx, channelId, report.usable).catch(() => undefined);
  }
  return result;
}

/**
 * 给「可用渠道模型」补前台模型（逻辑模型）。
 *
 * 为什么必需：画布前台模型页与模型选择器读的是 `/api/admin/logical-models`，只写渠道模型
 * 的话后台管理能看到、创作目录里可用，但前台模型列表依然为空（用户截图的现象）。
 * 每条前台模型用 routes 指回它的 channelModelId；已有一条 route 指过去就跳过（幂等）。
 */
export async function ensureForegroundModels(
  ctx: PluginContext,
  channelId: string,
  usableModelKeys: readonly string[],
): Promise<{ created: string[]; existing: number; failed: Array<{ modelKey: string; message: string }> }> {
  const created: string[] = [];
  const failed: Array<{ modelKey: string; message: string }> = [];
  if (usableModelKeys.length === 0) return { created, existing: 0, failed };

  const channelModels = await bridgeRequest<any>(ctx, {
    path: `/bridge/admin/channels/${channelId}/models`,
    method: "GET",
  }).catch(() => null);
  const rows: any[] = (channelModels as any)?.data?.models ?? (channelModels as any)?.models ?? [];
  if (rows.length === 0) return { created, existing: 0, failed };

  const listed = await bridgeRequest<any>(ctx, { path: "/bridge/admin/logical-models", method: "GET" }).catch(() => null);
  const existing: any[] = (listed as any)?.data?.models ?? (listed as any)?.models ?? [];

  // 文本渠道不建前台模型：112 个文本模型前台模型既没意义又拖慢同步（模型选择直接读渠道）。
  // 顺手把上一版自动生成的文本前台模型停用，避免管理页多出 100 多条垃圾记录。
  if (String(rows[0]?.capability) === "text") {
    for (const row of rows) {
      const autoCode = foregroundModelCode(String(row?.modelKey || ""));
      const logical = existing.find((item: any) => String(item?.code) === autoCode && item?.enabled !== false);
      if (logical?.id) {
        await bridgeRequest(ctx, {
          path: `/bridge/admin/logical-models/${logical.id}`,
          method: "PATCH",
          body: { enabled: false },
        }).catch(() => undefined);
      }
    }
    return { created, existing: 0, failed };
  }
  const claimedChannelModels = new Set<string>();
  const logicalByChannelModel = new Map<string, any>();
  for (const logical of existing) {
    for (const route of logical?.routes ?? []) {
      if (route?.channelModelId) {
        claimedChannelModels.add(String(route.channelModelId));
        logicalByChannelModel.set(String(route.channelModelId), logical);
      }
    }
  }

  let existingCount = 0;
  for (const modelKey of usableModelKeys) {
    const row = rows.find((item) => String(item?.modelKey) === modelKey);
    if (!row?.id) continue;
    const capability = String(row.capability || "image");
    if (claimedChannelModels.has(String(row.id))) {
      existingCount += 1;
      // 已存在的前台模型可能是旧版本写下的空 capabilitySpec（operations: []）——
      // 那在「模型选择」里等同于不可用。每次同步都补齐一次（幂等 PATCH）。
      const logical = logicalByChannelModel.get(String(row.id));
      const currentSpec = logical?.capabilitySpec || {};
      const nextSpec = buildForegroundCapabilitySpec(capability, row.capabilityConfig);
      if (logical?.id && (!Array.isArray(currentSpec.operations) || currentSpec.operations.length === 0)) {
        try {
          await bridgeRequest(ctx, {
            path: `/bridge/admin/logical-models/${logical.id}`,
            method: "PATCH",
            body: { capabilitySpec: nextSpec },
          });
        } catch (error) {
          failed.push({ modelKey, message: error instanceof Error ? error.message : String(error) });
        }
      }
      continue;
    }
    const body = {
      // 画布校验：code 只能 2-80 位小写字母/数字/点/下划线/连字符——modelKey 里的
      // `:` 与 `|` 都会让 POST 被拒（所以之前自动建前台模型一直失败）。
      code: foregroundModelCode(String(row.modelKey)),
      name: String(row.displayName || row.modelKey),
      icon: "",
      description: "",
      capability,
      enabled: true,
      sortOrder: 0,
      pricePolicy: "channel",
      billingMode: "fixed_request",
      unitPriceMicrocredits: 0,
      inputPriceMicrocredits: 0,
      outputPriceMicrocredits: 0,
      cachedPriceMicrocredits: 0,
      capabilitySpec: buildForegroundCapabilitySpec(capability, row.capabilityConfig),
      defaultOptions: {},
      routes: [{ channelModelId: String(row.id), enabled: true, priority: 100, weight: 100 }],
    };
    try {
      await bridgeRequest(ctx, { path: "/bridge/admin/logical-models", method: "POST", body });
      created.push(modelKey);
      // 旧版用 `::` 作为 provider/model 分隔符，模型的 code 是旧 key；切到 `|` 后把旧前台
      // 模型停用，避免管理页出现一条指向已删除渠道模型的死记录。
      const legacyCode = String(row.modelKey || "").replace("|", "::");
      if (legacyCode && legacyCode !== String(row.modelKey)) {
        const legacy = existing.find(
          (logical: any) => String(logical?.code) === legacyCode && logical?.enabled !== false,
        );
        if (legacy?.id) {
          await bridgeRequest(ctx, {
            path: `/bridge/admin/logical-models/${legacy.id}`,
            method: "PATCH",
            body: { enabled: false },
          }).catch(() => undefined);
        }
      }
    } catch (error) {
      failed.push({ modelKey, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return { created, existing: existingCount, failed };
}

/**
 * 从前台模型的「能力规格」从渠道模型的 capabilityConfig 推出来。
 *
 * 空规格（operations: []）会在前台的模型选择里被判成不可用——这正是「渠道同步了、
 * 模型选择里 0 个可用」的直接成因。这里按画布自己的 capabilityConfig 形状映射：
 * 图片给尺寸/质量/数量选项，视频给时长/比例/分辨率与 operation 列表。
 */
export function buildForegroundCapabilitySpec(capability: string, config: any) {
  const cfg = config && typeof config === "object" ? config : {};
  if (capability === "image") {
    const image = cfg.image && typeof cfg.image === "object" ? cfg.image : {};
    const references = image.references && typeof image.references === "object" ? image.references : {};
    const size = image.size && typeof image.size === "object" ? image.size : {};
    const quality = image.quality && typeof image.quality === "object" ? image.quality : {};
    return {
      version: 1,
      capability,
      operations: ["text_to_image"],
      inputs: {
        image: { min: 0, max: Number(references.maxImages) || 0 },
        ...(references.maskSupported ? { mask: { min: 0, max: 1 } } : {}),
      },
      options: {
        ...(Array.isArray(size.values) && size.values.length > 0 ? { size: { values: size.values } } : {}),
        ...(quality.supported && Array.isArray(quality.values) ? { quality: { values: quality.values } } : {}),
        count: { min: 1, max: Number(image.maxOutputs) || 1, step: 1 },
      },
    };
  }
  if (capability === "video") {
    const video = cfg.video && typeof cfg.video === "object" ? cfg.video : {};
    const references = video.references && typeof video.references === "object" ? video.references : {};
    const duration = video.duration && typeof video.duration === "object" ? video.duration : {};
    // 画布前台规格的选项键名与渠道配置不同（videoSeconds / size / vquality），
    // 写成 duration/ratio/resolution 会被后端拒绝，导致视频前台模型永远建不出来。
    const seconds =
      duration.selection === "enum"
        ? { values: Array.isArray(duration.values) ? duration.values : [5] }
        : {
            min: Number(duration.min) || 1,
            max: Number(duration.max) || 15,
            step: Number(duration.step) || 1,
          };
    const audio = video.generateAudio && typeof video.generateAudio === "object" ? video.generateAudio : {};
    const watermark = video.watermark && typeof video.watermark === "object" ? video.watermark : {};
    return {
      version: 1,
      capability,
      operations: Array.isArray(video.operations) && video.operations.length > 0 ? video.operations : ["text_to_video"],
      inputs: {
        image: { min: Number(references.minImages) || 0, max: Number(references.maxImages) || 0 },
        video: { min: 0, max: Number(references.maxVideos) || 0 },
        audio: { min: 0, max: Number(references.maxAudios) || 0 },
      },
      options: {
        videoSeconds: seconds,
        ...(Array.isArray(video.ratios) && video.ratios.length > 0 ? { size: { values: video.ratios } } : {}),
        ...(Array.isArray(video.resolutions) && video.resolutions.length > 0 ? { vquality: { values: video.resolutions } } : {}),
        videoGenerateAudio: { values: audio.supported ? [false, true] : [false] },
        videoWatermark: { values: watermark.supported ? [false, true] : [false] },
      },
    };
  }
  return { version: 1, capability, operations: [], inputs: {}, options: {} };
}

export function foregroundModelCode(modelKey: string): string {
  const lower = modelKey.toLowerCase();
  let slug = lower.replace(/[^a-z0-9._-]+/g, "-").replace(/^[-._]+|[-._]+$/g, "").replace(/-{2,}/g, "-");
  if (slug.length < 2) slug = "host-model";
  if (slug.length > 76) {
    let hash = 0;
    for (let i = 0; i < lower.length; i += 1) hash = (hash * 31 + lower.charCodeAt(i)) >>> 0;
    slug = `${slug.slice(0, 64)}-${hash.toString(16)}`;
  }
  return slug.slice(0, 80);
}
