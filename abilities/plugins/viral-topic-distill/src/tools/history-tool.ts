import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { TOOL_IDS } from "../plugin-ids";
import type { WorkbenchStore } from "../features/workbench/services/store";
import { SCOPES, summaryOf } from "./tool-helpers";

export function createHistoryTool(store: WorkbenchStore): PluginAgentToolRegistration<{ limit?: number }> {
const tool: PluginAgentToolRegistration<any> = {
  id: TOOL_IDS.history,
  label: "查看选题历史",
  description: "List saved collection runs, favorited topics and remake records from the Viral Topic workbench.",
  parameters: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 20 } }, additionalProperties: false },
  scope_use: [...SCOPES],
  handler: async ({ trigger }) => {
    await store.load();
    const limit = ((trigger.input as { limit?: number } | undefined)?.limit ?? 5) | 0;
    const state = store.getState();
    return {
      runs: state.history.slice(0, limit).map((r) => ({ id: r.id, title: r.title, ts: r.ts, counts: summaryOf(r.data as unknown as Record<string, unknown[]>), topics: r.topics.slice(0, 5) })),
      favorites: state.favorites.slice(0, limit),
      remakes: state.remakeHistory.slice(0, limit).map((r) => ({ id: r.id, url: r.url, platform: r.platform, brief: r.brief, ts: r.ts })),
    };
  },
};

  return tool;
}
