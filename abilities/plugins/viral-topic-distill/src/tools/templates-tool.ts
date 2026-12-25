import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { TOOL_IDS } from "../plugin-ids";
import { findTemplate } from "../domain/remake-text";
import type { WorkbenchStore } from "../features/workbench/services/store";
import { SCOPES } from "./tool-helpers";

export function createTemplatesTool(store: WorkbenchStore): PluginAgentToolRegistration<{ query?: string; platform?: string; limit?: number }> {
const tool: PluginAgentToolRegistration<any> = {
  id: TOOL_IDS.templates,
  label: "检索社区模板",
  description:
    "Search the bundled community template catalog (199 visual formats + 5 generic structures) for a hook/layout structure to reuse. Returns template ids that can be passed to viral_remake_plan.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "Keywords, e.g. 对比 / 观点解读 / 教程 / 带货 / step." },
      platform: { type: "string", description: "optional: generic | xiaohongshu | tiktok | instagram" },
      limit: { type: "integer", minimum: 1, maximum: 30 },
    },
    additionalProperties: false,
  },
  scope_use: [...SCOPES],
  handler: async ({ trigger }) => {
    await store.load();
    const input = (trigger.input ?? {}) as { query?: string; platform?: string; limit?: number };
    const hits = findTemplate(store.listTemplates(), input.query ?? "", input.platform);
    return { total: hits.length, items: hits.slice(0, input.limit ?? 10).map((t) => ({ id: t.id, platform: t.platform, name: t.name, summary: t.summary, useWhen: t.useWhen, output: t.output })) };
  },
};

  return tool;
}
