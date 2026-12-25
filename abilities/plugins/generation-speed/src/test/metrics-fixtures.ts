import type {
	GenerationCallMetrics,
	GenerationMetricsSnapshot,
	GenerationTurnMetrics,
} from "@vetta-org/plugin-sdk";

/**
 * 测试用快照。字段取宿主 `GenerationMetricsSnapshot` 的形状：
 * `estimated` 为 true 表示「provider 还没报真实用量」，界面才会带 `≈`；
 * 生成中的 `recentTokensPerSecond` 始终是估算值。
 */
export function makeCall(overrides: Partial<GenerationCallMetrics> = {}): GenerationCallMetrics {
	return {
		turnId: "turn-1",
		modelCallIndex: 0,
		model: { provider: "anthropic", id: "claude-opus-5-5" },
		status: "done",
		requestedAt: 1000,
		firstTokenAt: 1400,
		lastTokenAt: 5400,
		endedAt: 5400,
		timeToFirstTokenMs: 400,
		outputTokens: 480,
		tokensPerSecond: 120,
		recentTokensPerSecond: null,
		estimated: false,
		usage: { input: 2000, output: 480, cacheRead: 1500, cacheWrite: 0 },
		...overrides,
	};
}

export function makeTurn(overrides: Partial<GenerationTurnMetrics> = {}): GenerationTurnMetrics {
	return {
		turnId: "turn-1",
		startedAt: 900,
		endedAt: 9000,
		status: "completed",
		modelCalls: 2,
		outputTokens: 900,
		generationMs: 8000,
		tokensPerSecond: 112.5,
		estimated: false,
		...overrides,
	};
}

export function makeSnapshot(overrides: Partial<GenerationMetricsSnapshot> = {}): GenerationMetricsSnapshot {
	return {
		supported: true,
		sampledAt: 6000,
		sessionId: "s1",
		phase: "idle",
		call: makeCall(),
		turn: null,
		...overrides,
	};
}
