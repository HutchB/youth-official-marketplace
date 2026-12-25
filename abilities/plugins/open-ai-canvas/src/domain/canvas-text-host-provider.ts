/**
 * 把画布里已配好的文本模型接进宿主的模型入口（ctx.models）。
 *
 * 宿主通过插件发布的 provider 向本地 shim 的 `/bridge/canvas/v1` 发 OpenAI 形状请求，
 * shim 把它转成画布的 `canvas_text` 任务并等待结果。密钥只使用本机回环的 bridge token。
 */
import type { PluginContext } from "../runtime-contract";
import { SERVICE_ID } from "../runtime-contract";
import { BRIDGE_FILE } from "./canvas-bridge-client";
import { readCanvasCatalog } from "./canvas-media-provider";

export const CANVAS_TEXT_PROVIDER_ID = "open-ai-canvas";

async function bridgeTokenOf(ctx: PluginContext): Promise<string> {
  const raw = await ctx.services.readDataFile(SERVICE_ID, BRIDGE_FILE).catch(() => null);
  if (!raw) throw new Error("bridge.json is not present yet");
  const parsed = JSON.parse(raw) as { token?: string };
  if (typeof parsed.token !== "string" || parsed.token.length < 32) throw new Error("bridge token missing");
  return parsed.token;
}

export interface RegisterCanvasTextResult {
  /** 画布里可用的文本模型数。 */
  available: number;
  /** 实际写进宿主的模型数。 */
  registered: number;
}

export async function registerCanvasTextProvider(
  ctx: PluginContext,
  origin: string | undefined,
): Promise<{ result: RegisterCanvasTextResult; dispose: () => Promise<void> }> {
  const view = await readCanvasCatalog(ctx);
  const models = view.models.filter((model) => model.kind === "text" && model.available !== false);
  if (models.length === 0 || !origin) {
    return { result: { available: models.length, registered: 0 }, dispose: async () => undefined };
  }
  const token = await bridgeTokenOf(ctx);
  const existing = await ctx.models.listOwnedProviders().catch(() => ({}));
  await ctx.models.replaceOwnedProviders({
    ...existing,
    [CANVAS_TEXT_PROVIDER_ID]: {
      baseUrl: `${origin.replace(/\/+$/, "")}/bridge/canvas/v1`,
      apiKey: token,
      api: "openai-completions",
      displayName: "Open AI Canvas",
      models: models.map((model) => ({ id: model.id, name: model.name || model.id })),
    },
  });
  return {
    result: { available: models.length, registered: models.length },
    dispose: async () => {
      const owned = await ctx.models.listOwnedProviders().catch(() => ({}));
      const next = { ...owned };
      delete next[CANVAS_TEXT_PROVIDER_ID];
      try {
        await ctx.models.replaceOwnedProviders(next);
      } catch {
        // 宿主已不在：忽略
      }
    },
  };
}
