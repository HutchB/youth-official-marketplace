import { useActiveConversation } from "@vetta-org/plugin-sdk";
import { useEffect, useState } from "react";
import type { GenerationMetricsSnapshot } from "@vetta-org/plugin-sdk";
import { isSnapshotStale } from "../../../domain/speed-readout";

/**
 * 快照是否已停更（含时间维度的判定）。
 *
 * `isSnapshotStale` 只看快照本身，时间判定要有「现在」；宿主停推时不会再有任何渲染触发，
 * 所以这里在有进行中的读数时挂一个 1 秒的时钟。没有进行中的读数时完全不跑定时器。
 */
export function useSnapshotStaleness(snapshot: GenerationMetricsSnapshot): boolean {
	const { isStreaming } = useActiveConversation();
	const [now, setNow] = useState(() => Date.now());
	const ticking = snapshot.supported && (snapshot.turn?.status === "running" || snapshot.call?.status === "streaming");

	useEffect(() => {
		if (!ticking) return;
		const id = setInterval(() => setNow(Date.now()), 1_000);
		return () => clearInterval(id);
	}, [ticking]);

	return isSnapshotStale(snapshot, now, isStreaming);
}
