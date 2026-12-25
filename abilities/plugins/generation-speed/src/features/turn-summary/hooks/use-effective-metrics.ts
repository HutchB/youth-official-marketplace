import type { GenerationCallMetrics, GenerationMetricsSnapshot } from "@vetta-org/plugin-sdk";
import { useMemo } from "react";

/**
 * 每个轮次最近一次「有数据」的模型调用。
 *
 * 宿主把 `snapshot.call` 指向轮内最后一次调用，而那次调用有时只剩一个壳：
 * `model.request.started` 之后直接收到轮次终态，`firstTokenAt` / `usage` / `model`
 * 全是 null。详情卡于是显示「首字延迟 —」「本次平均 —」「模型 —」「token 构成 ——」，
 * 而整轮汇总（本轮平均、输出 token、调用次数）却正常——用户看到的就是「指标丢了」。
 *
 * 记下同轮里上一次真正跑出过 token 的调用，在轮次结束后用它补齐这些格子。
 */
const rememberedCalls = new Map<string, GenerationCallMetrics>();
/** 记住的轮次数：够翻几轮，也不至于在长会话里无限增长。 */
const MAX_REMEMBERED_TURNS = 12;

function callKey(snapshot: GenerationMetricsSnapshot): string {
	return `${snapshot.sessionId ?? ""}:${snapshot.turn?.turnId ?? snapshot.call?.turnId ?? ""}`;
}

/** 这次调用有没有可展示的数据（而不是只有开始时间戳的空壳）。 */
function hasData(call: GenerationCallMetrics | null | undefined): call is GenerationCallMetrics {
	if (!call) return false;
	return (
		call.firstTokenAt !== null ||
		call.usage !== null ||
		call.outputTokens > 0 ||
		call.tokensPerSecond !== null ||
		call.model !== null
	);
}

function remember(key: string, call: GenerationCallMetrics): void {
	rememberedCalls.delete(key);
	rememberedCalls.set(key, call);
	while (rememberedCalls.size > MAX_REMEMBERED_TURNS) {
		const oldest = rememberedCalls.keys().next().value;
		if (oldest === undefined) break;
		rememberedCalls.delete(oldest);
	}
}

function replaceCall(
	snapshot: GenerationMetricsSnapshot,
	call: GenerationCallMetrics | undefined,
): GenerationMetricsSnapshot {
	return call ? { ...snapshot, call } : snapshot;
}

/**
 * 把快照里的空的「最后一次调用」换成本轮上一次有数据的调用。
 *
 * 只在**轮次已不在进行中**时替换：生成期间的空壳正是「等待首字」，必须原样显示。
 * 纯展示逻辑，不改宿主快照本身。
 */
export function withRememberedCall(snapshot: GenerationMetricsSnapshot): GenerationMetricsSnapshot {
	if (!snapshot.supported) return snapshot;
	const key = callKey(snapshot);
	if (hasData(snapshot.call)) {
		remember(key, snapshot.call);
		return snapshot;
	}
	if (snapshot.turn?.status === "running") return snapshot;
	return replaceCall(snapshot, rememberedCalls.get(key));
}

export function useEffectiveMetrics(snapshot: GenerationMetricsSnapshot): GenerationMetricsSnapshot {
	return useMemo(() => withRememberedCall(snapshot), [snapshot]);
}

/** 测试用：清空跨轮次记忆。 */
export function clearRememberedCalls(): void {
	rememberedCalls.clear();
}
