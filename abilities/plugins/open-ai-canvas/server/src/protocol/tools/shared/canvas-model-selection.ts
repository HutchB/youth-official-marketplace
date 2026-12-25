/**
 * 节点生成时自动挑选画布可用模型。
 *
 * 为什么需要它：画布的任务接口要求显式给出模型选择（`modelSelection` 或
 * `logicalModelId`），只带一个 `model` 字符串会被拒（"媒体生成必须显式指定模型"）。
 * 而用户在画布里配好的图片/视频渠道模型（含从宿主同步过来的 youth-bridge-host-*
 * 渠道）根本没有写进节点 metadata —— 于是"创建了节点却不会自动生成"。
 *
 * 这里只做一件事：读 `/api/model-catalog`，按节点类型挑一个 available 的模型，
 * 优先 youth 桥渠道（宿主那批模型），否则取第一个可用。
 */
import { rawCanvasApi } from "./canvas-api.ts";

export interface ResolvedModel {
  kind: string;
  channelId: string;
  channelModelKey: string;
  /** 画布「前台模型」id：有它时任务体顶层必须传 logicalModelId（前台模型模式）。 */
  logicalModelId?: string;
  displayName?: string;
  /** 命中的方式：节点自带还是自动挑选。 */
  source: "node" | "auto";
}

interface CatalogModel {
  modelKey?: string;
  capability?: string;
  available?: boolean;
  displayName?: string;
}

interface CatalogChannel {
  id?: string;
  name?: string;
  displayName?: string;
  models?: CatalogModel[];
}

export function catalogChannels(body: any): CatalogChannel[] {
  const data = body?.data ?? body;
  const channels = data?.channels ?? [];
  return Array.isArray(channels) ? (channels as CatalogChannel[]) : [];
}

/** 从目录里挑一个该能力下可用的模型；优先 youth 桥渠道。 */
export function pickModelFromCatalog(
  body: any,
  kind: string,
  preferredKey?: string,
): ResolvedModel | null {
  const channels = catalogChannels(body);
  const candidates: Array<{ channel: CatalogChannel; model: CatalogModel }> = [];
  for (const channel of channels) {
    if (!channel?.id || !Array.isArray(channel.models)) continue;
    for (const model of channel.models) {
      if (!model?.modelKey) continue;
      if (model.capability !== kind) continue;
      if (model.available === false) continue;
      candidates.push({ channel, model });
    }
  }
  if (candidates.length === 0) return null;

  const matchPreferred = preferredKey
    ? candidates.find(
        ({ model }) =>
          model.modelKey === preferredKey ||
          (model.displayName && model.displayName === preferredKey),
      )
    : undefined;
  const isBridge = (channel: CatalogChannel) =>
    /youth-bridge|host-image|host-video/i.test(`${channel.name ?? ""} ${channel.id ?? ""}`);
  const chosen =
    matchPreferred ??
    candidates.find(({ channel }) => isBridge(channel)) ??
    candidates[0];

  return {
    kind,
    channelId: String(chosen.channel.id),
    channelModelKey: String(chosen.model.modelKey),
    ...(chosen.model.displayName ? { displayName: chosen.model.displayName } : {}),
    source: matchPreferred ? "node" : "auto",
  };
}


interface LogicalModel {
  id?: string;
  capability?: string;
  enabled?: boolean;
  routes?: Array<{ channelModelId?: string; enabled?: boolean; weight?: number }>;
  defaultOptions?: Record<string, unknown>;
}

/** 画布前台模型列表（`GET /api/admin/logical-models`）。 */
export async function readLogicalModels(): Promise<LogicalModel[]> {
  const result = await rawCanvasApi("GET", "/api/admin/logical-models");
  if (result.status !== 200) return [];
  const body: any = result.body;
  const models = body?.data?.models ?? body?.models ?? [];
  return Array.isArray(models) ? models : [];
}

/**
 * 给一条渠道选择补上对应的前台模型 id。
 *
 * 画布可能运行在「前台模型模式」：任务体顶层必须有 logicalModelId，只给 channelId 会被
 * 400「前台模型模式下必须指定 logicalModelId」。前台模型的 routes 指向渠道模型，
 * 这里按能力 + 首选 channelModelId 匹配，找不到就不加（让画布按渠道模式处理）。
 */
export async function attachLogicalModel(
  kind: string,
  choice: { channelId?: string; channelModelKey?: string; logicalModelId?: string },
): Promise<{ logicalModelId?: string; defaultOptions?: Record<string, unknown> }> {
  if (choice.logicalModelId) return { logicalModelId: choice.logicalModelId };
  const logicals = await readLogicalModels();
  if (logicals.length === 0) return {};
  const enabled = logicals.filter((item) => item.enabled !== false && item.capability === kind);
  if (enabled.length === 0) return {};

  // 先看有没有 route 正好指向当前 channel model：这避免同一个能力有多个前台模型时选错。
  if (choice.channelModelKey) {
    const catalog = await rawCanvasApi("GET", "/api/model-catalog");
    if (catalog.status === 200) {
      const channels = catalogChannels(catalog.body);
      for (const channel of channels) {
        if (choice.channelId && channel.id !== choice.channelId) continue;
        const model = (channel.models ?? []).find((item) => item.modelKey === choice.channelModelKey);
        const modelId = (model as any)?.id;
        if (!modelId) continue;
        const matched = enabled.find((logical) =>
          (logical.routes ?? []).some((route) => route?.channelModelId === modelId && route?.enabled !== false),
        );
        if (matched?.id) {
          return { logicalModelId: matched.id, ...(matched.defaultOptions ? { defaultOptions: matched.defaultOptions } : {}) };
        }
      }
    }
  }
  // 否则取该能力下第一个启用的前台模型。
  return enabled[0]?.id ? { logicalModelId: enabled[0].id, ...(enabled[0].defaultOptions ? { defaultOptions: enabled[0].defaultOptions } : {}) } : {};
}

/** 读一次目录并挑模型。失败返回 null（调用方应给出可读原因，而不是假装成功）。 */
export async function resolveNodeModel(
  kind: string,
  preferredKey?: string,
): Promise<{ model: ResolvedModel | null; error?: string }> {
  const result = await rawCanvasApi("GET", "/api/model-catalog");
  if (result.status !== 200) {
    return { model: null, error: `model-catalog HTTP ${result.status}` };
  }
  const model = pickModelFromCatalog(result.body, kind, preferredKey);
  if (!model) return { model: null, error: `no available ${kind} model in the canvas catalog` };
  return { model };
}
