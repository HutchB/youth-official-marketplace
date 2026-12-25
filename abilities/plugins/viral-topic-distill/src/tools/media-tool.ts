import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { TOOL_IDS } from "../plugin-ids";
import { generateImage, generateVideo } from "../features/workbench/services/media";
import type { AppDeps } from "../features/workbench/services/deps";
import type { WorkbenchStore } from "../features/workbench/services/store";
import { SCOPES } from "./tool-helpers";

export function createMediaTool(deps: AppDeps, store: WorkbenchStore, openWorkbench?: () => void): PluginAgentToolRegistration<{ kind: "image" | "video"; prompt: string; aspectRatio?: string; durationSeconds?: number; providerId?: string; modelId?: string; topicIndex?: number; attach?: "remake" | "cover" | "none" }> {
const tool: PluginAgentToolRegistration<any> = {
  id: TOOL_IDS.media,
  label: "用宿主模型生成媒体",
  description:
    "Generate an image or short video with the user's connected host media providers (no plugin API key). Stores the result in plugin blob storage and returns its URL. For remake projects prefer the workbench; use this for topic covers, storyboard frames, or a remake clip.",
  parameters: {
    type: "object",
    properties: {
      kind: { type: "string", enum: ["image", "video"] },
      prompt: { type: "string", description: "Visual prompt for the model." },
      aspectRatio: { type: "string", description: "Optional aspect ratio supported by the provider." },
      durationSeconds: { type: "number", description: "Video duration in seconds." },
      providerId: { type: "string", description: "Optional media provider id." },
      modelId: { type: "string", description: "Optional model id." },
      topicIndex: { type: "integer", minimum: 0, description: "Optional topic index; attach an image result to that topic's cover gallery." },
      attach: { type: "string", enum: ["remake", "cover", "none"], description: "Where the result should be rendered in the plugin UI (default: cover when topicIndex is set, otherwise remake)." },
    },
    required: ["kind", "prompt"],
    additionalProperties: false,
  },
  scope_use: [...SCOPES],
  timeoutMs: 300_000,
  handler: async ({ trigger }) => {
    await store.load();
    const input = (trigger.input ?? { kind: "image", prompt: "" }) as { kind: "image" | "video"; prompt: string; aspectRatio?: string; durationSeconds?: number; providerId?: string; modelId?: string; topicIndex?: number; attach?: "remake" | "cover" | "none" };
    const state = store.getState();
    const options = input.kind === "image" ? state.imageOptions : state.videoOptions;
    if (!options.length) return { ok: false, error: input.kind === "image" ? "宿主里没有可用的图片模型，请先在 Youth 设置里配置。" : "宿主里没有可用的视频模型，请先在 Youth 设置里配置。" };
    try {
      const option =
        options.find((o) => o.providerId === input.providerId && (!input.modelId || o.modelId === input.modelId)) ??
        options.find((o) => o.providerId === input.providerId) ??
        options.find((o) => o.providerId === (input.kind === "image" ? state.settings.imageProvider : state.settings.videoProvider)) ??
        options[0]!;
      if (input.kind === "image") {
        const result = await generateImage(deps, {
          prompt: input.prompt,
          options,
          providerId: option.providerId,
          modelId: option.modelId,
          aspectRatio: input.aspectRatio,
        });
        const target = input.attach ?? (input.topicIndex !== undefined ? "cover" : "remake");
        if (input.attach !== "none") {
          await store.attachGeneratedMedia(
            { kind: "image", url: result.url, blobId: result.blobId, prompt: input.prompt },
            target === "cover" && input.topicIndex !== undefined ? { target: "cover", topicIndex: input.topicIndex, ratio: input.aspectRatio ?? "3:4" } : { target: "remake" },
          );
          openWorkbench?.();
        }
        return { ok: true, kind: "image", url: result.url, blobId: result.blobId, providerId: result.providerId, modelId: result.modelId, rendered: input.attach !== "none", target };
      }
      const result = await generateVideo(deps, {
        prompt: input.prompt,
        options,
        providerId: option.providerId,
        modelId: option.modelId,
        aspectRatio: input.aspectRatio,
        durationSeconds: input.durationSeconds,
      });
      if (input.attach !== "none") {
        await store.attachGeneratedMedia(
          { kind: "video", url: result.url, blobId: result.blobId, prompt: input.prompt },
          { target: "remake", ...(input.topicIndex !== undefined ? { shot: input.topicIndex + 1 } : {}) },
        );
        openWorkbench?.();
      }
      return { ok: true, kind: "video", url: result.url, blobId: result.blobId, providerId: result.providerId, modelId: result.modelId, rendered: input.attach !== "none", target: "remake" };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  },
};

  return tool;
}
