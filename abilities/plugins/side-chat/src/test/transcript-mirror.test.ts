import { describe, expect, it } from "vitest";
import { createTranscriptMirror } from "../domain/main-transcript-mirror";

const open = (id = "c1") => ({ type: "conversation-changed", conversation: { id } });

describe("transcript mirror", () => {
	it("keeps streamed text before the reply is finished", () => {
		const mirror = createTranscriptMirror();
		mirror.apply(open());
		mirror.applyPrompt("t1", "用大白话解释一下它刚才的方案");
		// Deltas arrive while no assistant message exists yet — the old code dropped them here.
		mirror.apply({ type: "message-updated", delta: "先说结论：" });
		mirror.apply({ type: "message-updated", delta: "它打算把这层拆掉。" });
		const messages = mirror.messages();
		expect(messages.map((message) => message.role)).toEqual(["user", "assistant"]);
		expect(messages[1]?.text).toBe("先说结论：它打算把这层拆掉。");
	});

	it("replaces the streamed text with the authoritative message instead of doubling it", () => {
		const mirror = createTranscriptMirror();
		mirror.apply(open());
		mirror.applyPrompt("t1", "q");
		mirror.apply({ type: "message-updated", delta: "半句" });
		mirror.apply({ type: "message-added", message: { id: "m1", role: "assistant", text: "完整答复" } });
		const messages = mirror.messages();
		expect(messages).toHaveLength(2);
		expect(messages[1]?.text).toBe("完整答复");
	});

	it("does not repeat a prompt when the hook fires twice for the same turn", () => {
		const mirror = createTranscriptMirror();
		mirror.apply(open());
		mirror.applyPrompt("t1", "q");
		mirror.applyPrompt("t1", "q");
		expect(mirror.messages()).toHaveLength(1);
	});

	it("drops the live buffer when a turn starts, so abort remnants are not attributed", () => {
		const mirror = createTranscriptMirror();
		mirror.apply(open());
		mirror.apply({ type: "message-updated", delta: "上一轮没写完的" });
		mirror.apply({ type: "turn-start" });
		expect(mirror.messages()).toHaveLength(0);
	});

	it("clears everything when the session changes", () => {
		const mirror = createTranscriptMirror();
		mirror.apply(open("c1"));
		mirror.applyPrompt("t1", "q");
		mirror.apply(open("c2"));
		expect(mirror.messages()).toHaveLength(0);
	});
});
