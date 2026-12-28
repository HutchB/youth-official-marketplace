import type { GenerationMetricsSnapshot } from "@vetta-org/plugin-sdk";
import { useEffect } from "react";

export interface SpeedSample {
	/** 宿主采样时刻（ms）。 */
	at: number;
	/** 最近 2 秒的 tok/s。 */
	value: number;
}

/**
 * 走势图的采样窗口。
 *
 * 这里定义的时长是唯一真源：样本上限由它和采样间隔推导，
 * `speed-sparkline` 的横轴窗口也从这里取，避免两处各写一个「约 30 秒」而漂移。
 */
export const SPEED_HISTORY_WINDOW_MS = 30_000;
/** 宿主生成中每 250ms 采样一次（store 的 `SAMPLE_INTERVAL_MS`）。 */
export const SPEED_SAMPLE_INTERVAL_MS = 250;
/** 保留的样本上限：由窗口时长推导，不手写常数。 */
export const SPEED_HISTORY_LIMIT = Math.ceil(SPEED_HISTORY_WINDOW_MS / SPEED_SAMPLE_INTERVAL_MS);
/** 记多少个轮次：够用户来回翻看几轮，又不至于在长会话里无限增长。 */
const MAX_REMEMBERED_TURNS = 12;

/**
 * 样本存在模块级而不是组件 state 里。
 *
 * 这一行挂在宿主的 turn-card 插槽上，轮次结束、切换会话、重开详情时组件会被重新挂载；
 * 放在 state 里就意味着「生成中能看到走势，生成结束后打开详情是空的」——正是用户报的那个现象。
 */
const samplesByTurn = new Map<string, SpeedSample[]>();

function remember(key: string, samples: SpeedSample[]): SpeedSample[] {
	samplesByTurn.delete(key);
	samplesByTurn.set(key, samples);
	while (samplesByTurn.size > MAX_REMEMBERED_TURNS) {
		const oldest = samplesByTurn.keys().next().value;
		if (oldest === undefined) break;
		samplesByTurn.delete(oldest);
	}
	return samples;
}

/** 测试用：清空跨挂载保留的样本。 */
export function clearSpeedHistory(): void {
	samplesByTurn.clear();
}

/**
 * 记录当前轮次生成中的实时速度，供详情里的走势图使用。
 *
 * 只在卡片挂载期间采样，不做持久化；样本按 `sessionId:turnId` 保留，轮次结束后仍能画出
 * 这一轮的走势（宿主在结束时会清掉自己的近期样本，插件侧必须自己留一份）。
 *
 * 本次快照的样本直接并入返回值，落盘写在 effect 里；这样不必再为了把新样本刷上屏
 * 触发一次额外渲染（宿主每 250ms 推快照时，组件本来就已重渲）。
 */
export function useSpeedHistory(snapshot: GenerationMetricsSnapshot): readonly SpeedSample[] {
	const key = `${snapshot.sessionId ?? ""}:${snapshot.turn?.turnId ?? ""}`;

	const call = snapshot.call;
	// 只记宿主真给出的瞬时速度；`null` 表示不在生成相位，不打点。0 是真的停顿，照记。
	const value = call?.recentTokensPerSecond ?? null;
	const at = snapshot.sampledAt;
	const stored = samplesByTurn.get(key) ?? [];
	const samples =
		value !== null && stored.at(-1)?.at !== at
			? [...stored, { at, value }].slice(-SPEED_HISTORY_LIMIT)
			: stored;

	useEffect(() => {
		if (value === null) return;
		const current = samplesByTurn.get(key) ?? [];
		if (current.at(-1)?.at === at) return;
		remember(key, [...current, { at, value }].slice(-SPEED_HISTORY_LIMIT));
	}, [key, value, at]);

	return samples;
}
