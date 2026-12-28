import { describe, expect, it } from "vitest";
import {
	formatCompactTokens,
	formatDuration,
	formatSpeed,
	formatTokens,
} from "../shared/formatters/metric-format";
import {
	isSnapshotStale,
	STALE_BEFORE_FIRST_TOKEN_MS,
	STALE_STREAMING_MS,
	toSpeedReadout,
} from "../domain/speed-readout";
import { makeCall, makeSnapshot, makeTurn } from "./metrics-fixtures";

describe("toSpeedReadout", () => {
	it("hides the readout when there is no active conversation", () => {
		expect(toSpeedReadout(makeSnapshot({ supported: false }))).toBeNull();
	});

	it("uses the recent 2-second speed while text is streaming", () => {
		const snapshot = makeSnapshot({
			phase: "text",
			call: makeCall({ status: "streaming", recentTokensPerSecond: 123, tokensPerSecond: 90, estimated: true }),
		});
		expect(toSpeedReadout(snapshot)).toEqual({ state: "live", tokensPerSecond: 123, approximate: true });
	});

	it("reports live in every generating phase, including the tool phases", () => {
		// 与上游一致：`thinking` / `text` / `tool-args` 都算「正在生成」。
		// 工具相拿实时窗口会短暂得到 0，但那是读数本身，不是 bug——
		// 界面在 0 时会退回平均速度（见下一个用例）。
		for (const phase of ["thinking", "text", "tool-args"] as const) {
			const snapshot = makeSnapshot({ phase, call: makeCall({ status: "streaming", recentTokensPerSecond: 60 }) });
			expect(toSpeedReadout(snapshot)?.state).toBe("live");
		}
	});

	it("uses the live window value as-is while text is streaming", () => {
		// 上游语义：实时读数就是最近 2 秒的窗口值，窗口为 0 就报 0。
		// 不在这里做「退回平均值」的魔法——那会让读数和走势图对不上。
		const snapshot = makeSnapshot({
			phase: "text",
			call: makeCall({ status: "streaming", recentTokensPerSecond: 0, tokensPerSecond: 88, estimated: true }),
		});
		expect(toSpeedReadout(snapshot)).toEqual({ state: "live", tokensPerSecond: 0, approximate: true });
	});

	it("settles on the call average after the call ends", () => {
		expect(toSpeedReadout(makeSnapshot())).toEqual({ state: "settled", tokensPerSecond: 120, approximate: false });
	});

	it("keeps the last call average while tools run between calls", () => {
		expect(toSpeedReadout(makeSnapshot({ phase: "between-calls" }))).toEqual({
			state: "between-calls",
			tokensPerSecond: 120,
			approximate: false,
		});
	});

	it("reports waiting before the first token and empty before any generation", () => {
		expect(toSpeedReadout(makeSnapshot({ phase: "waiting" }))?.state).toBe("waiting");
		expect(toSpeedReadout(makeSnapshot({ call: null }))?.state).toBe("empty");
	});
});


describe("isSnapshotStale", () => {
	const streaming = (firstTokenAt: number | null) =>
		makeSnapshot({
			sampledAt: 10_000,
			phase: firstTokenAt === null ? "waiting" : "text",
			call: makeCall({ status: "streaming", firstTokenAt, endedAt: null }),
		});

	it("stays fresh right after the host pushed a sample", () => {
		expect(isSnapshotStale(streaming(9_500), 10_500)).toBe(false);
	});

	it("flags a stream that stopped receiving samples", () => {
		// 首字之后宿主每 250ms 推一次：4 秒没有新样本就是停推了。
		expect(isSnapshotStale(streaming(9_500), 10_000 + STALE_STREAMING_MS - 1)).toBe(false);
		expect(isSnapshotStale(streaming(9_500), 10_000 + STALE_STREAMING_MS + 1)).toBe(true);
	});

	it("gives the first token a long grace period, matching the host's own stall limit", () => {
		expect(isSnapshotStale(streaming(null), 10_000 + 30_000)).toBe(false);
		expect(isSnapshotStale(streaming(null), 10_000 + STALE_BEFORE_FIRST_TOKEN_MS + 1)).toBe(true);
	});

	it("never flags a finished call, however old the snapshot is", () => {
		expect(isSnapshotStale(makeSnapshot(), Date.now() + 24 * 3600_000)).toBe(false);
	});

	it("trusts the host's streaming flag over a turn that still says it is running", () => {
		// 会话已经结束但漏了 turn.completed：宿主说不在 streaming，快照不能继续说「正在跑」。
		const leaked = makeSnapshot({
			sampledAt: 10_000,
			phase: "between-calls",
			call: makeCall({ status: "done", endedAt: 9_000 }),
			turn: makeTurn({ status: "running", endedAt: null }),
		});
		expect(isSnapshotStale(leaked, 10_000, false)).toBe(true);
		// 还在跑就是不准的：长时间工具执行期间本来就不会有新快照。
		expect(isSnapshotStale(leaked, 10_000, true)).toBe(false);
	});

	it("keeps a turn with a terminal status settled no matter what the flag says", () => {
		const done = makeSnapshot({ phase: "idle", call: makeCall({ status: "streaming" }), turn: makeTurn() });
		expect(isSnapshotStale(done, 24 * 3600_000, false)).toBe(false);
	});
});

describe("formatters", () => {
	it("formats speed with an estimate marker", () => {
		expect(formatSpeed(123.4, true)).toBe("≈123 tok/s");
		expect(formatSpeed(42.25, false)).toBe("42.3 tok/s");
		expect(formatSpeed(null, true)).toBe("—");
	});

	it("formats durations and token counts", () => {
		expect(formatDuration(420)).toBe("420 ms");
		expect(formatDuration(3210)).toBe("3.2 s");
		expect(formatDuration(null)).toBe("—");
		expect(formatTokens(1500)).toBe("1,500");
		expect(formatTokens(12_345, true)).toBe("≈12.3k");
	});

	it("formats compact token counts for the status capsule", () => {
		expect(formatCompactTokens(900, true)).toBe("≈900");
		expect(formatCompactTokens(1384, true)).toBe("≈1.4k");
		expect(formatCompactTokens(9999, false)).toBe("10.0k");
		expect(formatCompactTokens(12_345, true)).toBe("≈12.3k");
		expect(formatCompactTokens(128_000, false)).toBe("128k");
		expect(formatCompactTokens(null, true)).toBe("—");
	});
});
