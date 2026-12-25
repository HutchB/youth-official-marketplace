import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { TOOL_IDS } from "../plugin-ids";
import type { WorkbenchStore } from "../features/workbench/services/store";
import { SCOPES } from "./tool-helpers";

export function createTopicsTool(store: WorkbenchStore, openWorkbench?: () => void): PluginAgentToolRegistration<{ modelKey?: string; profile?: string; count?: number }> {
const tool: PluginAgentToolRegistration<any> = {
  id: TOOL_IDS.topics,
  label: "生成选题清单",
  description:
    "Generate 10 evidence-based topic ideas from the collected data using the host's configured text model (no API key). Call viral_collect first. Returns topics with title, evidence and format, and stores them in the workbench.",
  parameters: {
    type: "object",
    properties: {
      modelKey: { type: "string", description: "Optional host text model key; omit to use the selected/default model." },
      profile: { type: "string", description: "Creator positioning, e.g. AI video tutorials posted on X and 小红书." },
      count: { type: "integer", minimum: 3, maximum: 20, description: "How many topics (default 10)." },
    },
    additionalProperties: false,
  },
  scope_use: [...SCOPES],
  timeoutMs: 120_000,
  handler: async ({ trigger }) => {
    await store.load();
    const input = (trigger.input ?? {}) as { modelKey?: string; profile?: string; count?: number };
    if (input.modelKey || input.profile) {
      await store.updateSettings({ ...(input.modelKey ? { textModel: input.modelKey } : {}), ...(input.profile ? { me: input.profile } : {}) });
    }
    const total = Object.values(store.getState().data).reduce((s, v) => s + (Array.isArray(v) ? v.length : 0), 0);
    if (!total) return { ok: false, error: "还没有素材数据，请先调用 viral_collect。" };
    await store.generateTopics();
    store.setActiveTab("T");
    openWorkbench?.();
    const state = store.getState();
    if (state.error && !state.topics.length) return { ok: false, error: state.error };
    return { ok: true, modelKey: state.settings.textModel, count: state.topics.length, topics: state.topics };
  },
};

  return tool;
}
