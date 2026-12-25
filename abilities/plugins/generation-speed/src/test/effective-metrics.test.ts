import { describe, expect, it } from "vitest";
import { makeCall, makeSnapshot, makeTurn } from "./metrics-fixtures";
import { withRememberedCall, clearRememberedCalls } from "../features/turn-summary/hooks/use-effective-metrics";

/** 宿主在轮次收尾时给出的空壳调用：只有开始时间戳，其余全是 null。 */
const stubCall = () =>
	makeCall({
		status: "aborted",
		requestedAt: 9_000,
		firstTokenAt: null,
		lastTokenAt: null,
		endedAt: 9_100,
		timeToFirstTokenMs: null,
		outputTokens: 0,
		tokensPerSecond: null,
		recentTokensPerSecond: null,
		estimated: true,
		usage: null,
		model: null,
	});

describe("withRememberedCall", () => {
	it("fills an empty trailing call from the same turn once the turn has ended", () => {
		clearRememberedCalls();
		const good = makeCall({ status: "done", firstTokenAt: 1_400, usage: { input: 10, output: 121, cacheRead: 0, cacheWrite: 0 } });
		// 生成中：正常调用被记住。
		withRememberedCall(makeSnapshot({ turn: makeTurn({ status: "running", endedAt: null }), call: good }));
		// 轮次结束：宿主把 call 换成空壳。
		const patched = withRememberedCall(
			makeSnapshot({ turn: makeTurn({ endedAt: 9_100, status: "completed" }), call: stubCall() }),
		);

		expect(patched.call?.timeToFirstTokenMs).toBe(400);
		expect(patched.call?.usage?.output).toBe(121);
		expect(patched.call?.model?.id).toBe("claude-opus-5-5");
	});

	it("keeps the live empty call while the turn is still running", () => {
		clearRememberedCalls();
		withRememberedCall(makeSnapshot({ call: makeCall({ status: "done" }) }));
		const running = makeSnapshot({
			turn: makeTurn({ status: "running", endedAt: null }),
			phase: "waiting",
			call: stubCall(),
		});
		// 生成中的空壳正是「等待首字」，不能被上一次调用顶替。
		expect(withRememberedCall(running).call?.firstTokenAt).toBeNull();
	});

	it("does not invent a call when the turn never produced one", () => {
		clearRememberedCalls();
		const snapshot = makeSnapshot({ turn: makeTurn({ endedAt: 9_100 }), call: stubCall() });
		expect(withRememberedCall(snapshot).call).toBe(snapshot.call);
	});
});
