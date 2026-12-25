import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { TOOL_IDS } from "../plugin-ids";
import type { WorkbenchStore } from "../features/workbench/services/store";
import { SCOPES } from "./tool-helpers";

export function createRemakeTool(store: WorkbenchStore, openWorkbench?: () => void): PluginAgentToolRegistration<{ url: string; brief?: string; targetPlatform?: string; language?: string; sound?: string; templateId?: string; modelKey?: string }> {
const tool: PluginAgentToolRegistration<any> = {
  id: TOOL_IDS.remakePlan,
  label: "生成复刻方案",
  description:
    "Parse a social post link (YouTube, TikTok, X, 小红书, 抖音, etc.) and build a remake plan with the host's configured text model: analysis, what to keep/swap, shot list with visual prompts, title/caption/hashtags and an editable remake instruction. No third-party data API key is used.",
  parameters: {
    type: "object",
    properties: {
      url: { type: "string", description: "Reference post link or share text containing a link." },
      brief: { type: "string", description: "The user's own topic / content idea." },
      targetPlatform: { type: "string", description: "同原平台 / 抖音竖屏视频 / 小红书图文 / X / TikTok / YouTube Shorts / Instagram" },
      language: { type: "string", description: "中文 / 英文 / 与原帖一致" },
      sound: { type: "string", description: "原片声音处理方式" },
      templateId: { type: "string", description: "Optional template id from viral_templates." },
      modelKey: { type: "string", description: "Optional host text model key." },
    },
    required: ["url"],
    additionalProperties: false,
  },
  scope_use: [...SCOPES],
  timeoutMs: 150_000,
  handler: async ({ trigger }) => {
    await store.load();
    const input = (trigger.input ?? { url: "" }) as { url: string; brief?: string; targetPlatform?: string; language?: string; sound?: string; templateId?: string; modelKey?: string };
    const url = String(input.url ?? "").trim();
    if (!url) return { ok: false, error: "url is required" };
    if (input.modelKey) await store.updateSettings({ textModel: input.modelKey });
    store.updateRemake({
      url,
      brief: input.brief ?? store.getState().remake.brief,
      ...(input.targetPlatform ? { targetPlatform: input.targetPlatform } : {}),
      ...(input.language ? { language: input.language } : {}),
      ...(input.sound ? { sound: input.sound } : {}),
      ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
    });
    await store.parseRemake(url);
    if (store.getState().remake.error) return { ok: false, error: store.getState().remake.error };
    await store.planRemake();
    const r = store.getState().remake;
    if (r.error) return { ok: false, error: r.error };
    store.setActiveTab("R");
    openWorkbench?.();
    return { ok: true, post: r.post, plan: r.plan, instruction: r.plan?.instruction ?? "", rendered: true };
  },
};

  return tool;
}
