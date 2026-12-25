import { z } from "zod";

/** The proxy's own dashboard data. Root-relative on the service; answers JSON. */
export const PROXY_OVERVIEW_PATH = "/__bili/overview";

const sessionSchema = z.object({
  id: z.string(),
  title: z.string().optional(),
  model: z.string().optional(),
  protocol: z.string().optional(),
  upstreamOrigin: z.string().optional(),
  live: z.boolean().optional(),
  requests: z.number(),
  contextTokens: z.number(),
  contextWindow: z.number().optional(),
  tokensSaved: z.number(),
  foldCount: z.number().optional(),
  inputTokens: z.number().optional(),
  cachedTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  cacheHitPct: z.number().optional(),
  blocks: z.number().optional(),
  grossSaved: z.number().optional(),
  netSaved: z.number().optional(),
  lastSeen: z.string()
});

const protocolSchema = z.object({
  protocol: z.string(),
  sessions: z.number(),
  requests: z.number(),
  inputTokens: z.number().optional(),
  cachedTokens: z.number().optional(),
  savedNet: z.number().optional(),
  folds: z.number().optional(),
  hitPct: z.number().optional(),
  savedUsd: z.number().optional()
});

const overviewSchema = z.object({
  overview: z.object({
    sessions: z.number(),
    live: z.number().optional(),
    requests: z.number(),
    inputTokens: z.number(),
    cachedTokens: z.number().optional(),
    outputTokens: z.number().optional(),
    grossSavedTotal: z.number(),
    netSavedTotal: z.number().optional(),
    foldsTotal: z.number(),
    blocks: z.number().optional(),
    hitPct: z.number().optional(),
    costUsdTotal: z.number().optional(),
    savedUsdTotal: z.number().optional(),
    savedUsdGrossTotal: z.number().optional(),
    hasMoneyData: z.boolean().optional(),
    hasFoldData: z.boolean().optional(),
    byProtocol: z.array(protocolSchema).optional(),
    recent: z.array(sessionSchema)
  }),
  version: z.string().optional(),
  origin: z.string().optional()
});

export type ProxySession = {
  id: string;
  /** The proxy's own label: the host's title, or the opening words of the conversation. */
  title?: string;
  model?: string;
  protocol?: string;
  upstreamOrigin?: string;
  live: boolean;
  requests: number;
  /** Tokens the model received on the latest request. */
  contextTokens: number;
  contextWindow?: number;
  /** Original tokens currently folded into summaries, so no longer sent. */
  foldedTokens: number;
  compressions: number;
  inputTokens?: number;
  cachedTokens?: number;
  outputTokens?: number;
  cacheHitPercent?: number;
  /** Gross tokens saved before summary costs, when the proxy reports it. */
  grossSavedTokens?: number;
  netSavedTokens?: number;
  lastSeen: string;
};

export type ProxyProtocol = {
  protocol: string;
  sessions: number;
  requests: number;
  sentTokens?: number;
  cachedTokens?: number;
  savedNetTokens?: number;
  compressions?: number;
  cacheHitPercent?: number;
  savedUsd?: number;
};

export type ProxyActivity = {
  /** Local clock time of the read that produced this snapshot. */
  updatedAt: number;
  sessions: number;
  live: number;
  requests: number;
  compressions: number;
  blocks: number;
  /** Input tokens sent to providers across all sessions. */
  sentTokens: number;
  cachedTokens: number;
  outputTokens: number;
  /** Input tokens that later requests did not carry because earlier turns were folded. */
  savedTokens: number;
  netSavedTokens: number;
  cacheHitPercent: number;
  costUsd?: number;
  savedUsd?: number;
  hasMoneyData: boolean;
  version?: string;
  origin?: string;
  byProtocol: ProxyProtocol[];
  recent: ProxySession[];
};

export function parseProxyOverview(body: unknown): ProxyActivity {
  const { overview, version, origin } = overviewSchema.parse(body);
  return {
    updatedAt: Date.now(),
    sessions: overview.sessions,
    live: overview.live ?? overview.sessions,
    requests: overview.requests,
    compressions: overview.foldsTotal,
    blocks: overview.blocks ?? overview.foldsTotal,
    sentTokens: overview.inputTokens,
    cachedTokens: overview.cachedTokens ?? 0,
    outputTokens: overview.outputTokens ?? 0,
    savedTokens: overview.grossSavedTotal,
    netSavedTokens: overview.netSavedTotal ?? overview.grossSavedTotal,
    cacheHitPercent: overview.hitPct ?? 0,
    ...(overview.costUsdTotal !== undefined ? { costUsd: overview.costUsdTotal } : {}),
    ...(overview.savedUsdTotal !== undefined ? { savedUsd: overview.savedUsdTotal } : {}),
    hasMoneyData: overview.hasMoneyData ?? false,
    ...(version ? { version } : {}),
    ...(origin ? { origin } : {}),
    byProtocol: (overview.byProtocol ?? []).map((protocol) => ({
      protocol: protocol.protocol,
      sessions: protocol.sessions,
      requests: protocol.requests,
      ...(protocol.inputTokens !== undefined ? { sentTokens: protocol.inputTokens } : {}),
      ...(protocol.cachedTokens !== undefined ? { cachedTokens: protocol.cachedTokens } : {}),
      ...(protocol.savedNet !== undefined ? { savedNetTokens: protocol.savedNet } : {}),
      ...(protocol.folds !== undefined ? { compressions: protocol.folds } : {}),
      ...(protocol.hitPct !== undefined ? { cacheHitPercent: protocol.hitPct } : {}),
      ...(protocol.savedUsd !== undefined ? { savedUsd: protocol.savedUsd } : {})
    })),
    recent: overview.recent.map((session) => ({
      id: session.id,
      ...(session.title ? { title: session.title } : {}),
      ...(session.model ? { model: session.model } : {}),
      ...(session.protocol ? { protocol: session.protocol } : {}),
      ...(session.upstreamOrigin ? { upstreamOrigin: session.upstreamOrigin } : {}),
      live: session.live ?? false,
      requests: session.requests,
      contextTokens: session.contextTokens,
      ...(session.contextWindow !== undefined ? { contextWindow: session.contextWindow } : {}),
      foldedTokens: session.tokensSaved,
      compressions: session.foldCount ?? 0,
      ...(session.inputTokens !== undefined ? { inputTokens: session.inputTokens } : {}),
      ...(session.cachedTokens !== undefined ? { cachedTokens: session.cachedTokens } : {}),
      ...(session.outputTokens !== undefined ? { outputTokens: session.outputTokens } : {}),
      ...(session.cacheHitPct !== undefined ? { cacheHitPercent: session.cacheHitPct } : {}),
      ...(session.grossSaved !== undefined ? { grossSavedTokens: session.grossSaved } : {}),
      ...(session.netSaved !== undefined ? { netSavedTokens: session.netSaved } : {}),
      lastSeen: session.lastSeen
    }))
  };
}
