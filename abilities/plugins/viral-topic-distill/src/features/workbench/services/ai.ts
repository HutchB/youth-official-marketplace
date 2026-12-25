import type { PluginAiModelListResult } from "@vetta-org/plugin-sdk";
import type { CollectInput, RemakePlan, RemakePost, RunData, TemplateEntry, Topic } from "../../../domain/types";
import { parseRemakePlan, remakePlanPrompt, topicPrompt, digest, parseTopics, answerOf } from "../../../domain/remake-text";
import type { AppDeps } from "./deps";

export interface ResolvedModel {
  modelKey: string | null;
  source: "settings" | "default" | "first" | "none";
}

export function resolveTextModel(models: PluginAiModelListResult | null | undefined, preferred: string | null | undefined): ResolvedModel {
  const available = models?.models ?? [];
  const keys = new Set(available.map((model) => model.modelKey));
  const wanted = preferred?.trim();
  if (wanted && keys.has(wanted)) return { modelKey: wanted, source: "settings" };
  if (models?.defaultModel) return { modelKey: models.defaultModel, source: "default" };
  const first = available[0]?.modelKey;
  return { modelKey: first ?? null, source: first ? "first" : "none" };
}

export const NO_MODEL_TEXT = "宿主里还没有可用的文本模型。请先在 Youth 的模型设置里配置国内或国外模型，再回来生成。";

export async function generateTopics(
  deps: AppDeps,
  models: PluginAiModelListResult | null | undefined,
  preferred: string,
  run: RunData,
  input: CollectInput,
  me: string,
  count = 10,
): Promise<{ topics: Topic[]; modelKey: string }> {
  const resolved = resolveTextModel(models, preferred);
  const prompt = topicPrompt(digest(run, input), me, count);
  const result = await deps.ai.complete({ ...(resolved.modelKey ? { modelKey: resolved.modelKey } : {}), prompt, temperature: 0.7, maxTokens: 2400 });
  const topics = parseTopics(result.text);
  if (!topics.length && result.text.trim()) {
    const { fallback } = parseRemakePlan(result.text);
    void fallback;
  }
  return { topics: topics.length ? topics : parseTopics(answerOf(result.text)), modelKey: resolved.modelKey ?? result.modelKey };
}

export async function planRemake(
  deps: AppDeps,
  models: PluginAiModelListResult | null | undefined,
  preferred: string,
  input: {
    post: RemakePost;
    brief: string;
    targetPlatform: string;
    language: string;
    sound: string;
    continuity?: string;
    template?: TemplateEntry;
  },
): Promise<{ plan: RemakePlan; modelKey: string }> {
  const resolved = resolveTextModel(models, preferred);
  const prompt = remakePlanPrompt(input);
  const result = await deps.ai.complete({ ...(resolved.modelKey ? { modelKey: resolved.modelKey } : {}), prompt, temperature: 0.6, maxTokens: 3600 });
  const parsed = parseRemakePlan(result.text);
  if (!parsed.plan) {
    // 模型没按 JSON 输出时仍然交付一份可编辑的文字方案，而不是把内容丢掉。
    return {
      modelKey: resolved.modelKey ?? result.modelKey,
      plan: {
        analysis: {},
        keep: [],
        swap: [],
        shots: [],
        instruction: parsed.fallback || result.text,
      },
    };
  }
  const plan: RemakePlan = { ...parsed.plan, instruction: parsed.plan.instruction || parsed.fallback || result.text };
  return { plan, modelKey: resolved.modelKey ?? result.modelKey };
}
