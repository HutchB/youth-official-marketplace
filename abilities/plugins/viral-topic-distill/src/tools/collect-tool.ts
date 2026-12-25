import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { TOOL_IDS } from "../plugin-ids";
import type { CollectInput } from "../domain/types";
import type { WorkbenchStore } from "../features/workbench/services/store";
import { SCOPES, summaryOf } from "./tool-helpers";

export function createCollectTool(store: WorkbenchStore, openWorkbench?: () => void): PluginAgentToolRegistration<Partial<CollectInput>> {
const tool: PluginAgentToolRegistration<any> = {
  id: TOOL_IDS.collect,
  label: "搜集爆款素材",
  description:
    "Collect public viral posts for a niche from YouTube / TikTok / Reddit / X / 小红书 / 抖音 using public web pages (no plugin API key). Returns counts and top items; results also appear in the Viral Topic workbench UI. Use before viral_topics.",
  parameters: {
    type: "object",
    properties: {
      keywords: { type: "string", description: "Comma separated niche keywords, searched on YouTube and TikTok." },
      channel: { type: "string", description: "YouTube benchmark channel @handle or UC channel id." },
      reddit: { type: "string", description: "Comma separated subreddit names." },
      xAccounts: { type: "string", description: "Comma separated X handles." },
      xhsKeywords: { type: "string", description: "Comma separated 小红书 keywords." },
      douyinKeywords: { type: "string", description: "Comma separated 抖音 keywords." },
      wechatKeywords: { type: "string", description: "Comma separated 微信视频号 keywords." },
      deep: { type: "boolean", description: "Also fetch opening captions / comments (default true)." },
    },
    additionalProperties: false,
  },
  scope_use: [...SCOPES],
  timeoutMs: 180_000,
  handler: async ({ trigger }) => {
    await store.load();
    const input = (trigger.input ?? {}) as Partial<CollectInput>;
    const current = store.getState().settings.form;
    const next: CollectInput = {
      keywords: input.keywords ?? current.keywords,
      channel: input.channel ?? current.channel,
      reddit: input.reddit ?? current.reddit,
      tiktokRange: input.tiktokRange ?? current.tiktokRange,
      deep: input.deep ?? current.deep,
      xAccounts: input.xAccounts ?? current.xAccounts,
      xhsKeywords: input.xhsKeywords ?? current.xhsKeywords,
      douyinKeywords: input.douyinKeywords ?? current.douyinKeywords,
      wechatKeywords: input.wechatKeywords ?? current.wechatKeywords,
    };
    await store.updateForm(next);
    await store.collect();
    store.setActiveTab("M");
    openWorkbench?.();
    const state = store.getState();
    if (state.error) return { ok: false, error: state.error };
    const data = state.data as unknown as Record<string, unknown[]>;
    const top = {
      yt: state.data.yt.slice(0, 5).map((x) => ({ title: x.title, views: x.views, url: x.url })),
      tt: state.data.tt.slice(0, 5).map((x) => ({ title: x.title, views: x.views, url: x.url })),
      ch: state.data.ch.slice(0, 5).map((x) => ({ title: x.title, views: x.views, url: x.url })),
      rd: state.data.rd.slice(0, 5),
    };
    return {
      ok: true,
      counts: summaryOf({ ...data, runs: [] as unknown[] }),
      failures: state.logs.filter((l) => !l.ok).map((l) => `${l.label}: ${l.err ?? "failed"}`),
      top,
      note: "素材已同步到「爆款选题」面板；下一步可调用 viral_topics 出选题。",
    };
  },
};

  return tool;
}
