import { describe, expect, it, vi } from "vitest";
import en from "../locales/en.json";
import zh from "../locales/zh.json";
import { appendToDraft, findPrompts, parsePrompts, titleOf } from "../src/prompts";
import { fileWith, startHost } from "./host";

describe("prompts", () => {
	it("names an unnamed prompt after its first line", () => {
		expect(titleOf({ title: "  ", content: "\n Review this \nthen that" })).toBe("Review this");
		expect(titleOf({ title: "", content: "字".repeat(60) })).toHaveLength(40);
	});

	it("finds prompts by every word, pinned ones first", () => {
		const prompts = parsePrompts(
			fileWith({ title: "Tests", content: "add unit tests" }, { title: "Plan", content: "Unit by unit", pinned: true }),
		);
		expect(findPrompts(prompts, "UNIT").map((prompt) => prompt.title)).toEqual(["Plan", "Tests"]);
		expect(findPrompts(prompts, "unit add").map((prompt) => prompt.title)).toEqual(["Tests"]);
	});

	it("keeps what is typed when adding a prompt", () => {
		expect(appendToDraft("", "Go")).toBe("Go");
		expect(appendToDraft("Fix login\n", "Go")).toBe("Fix login\n\nGo");
	});

	it("skips entries it cannot read and rejects other files", () => {
		expect(parsePrompts('{"prompts":[null,{"id":1},{"id":"a","title":"A","content":"x"}]}')).toHaveLength(1);
		expect(() => parsePrompts("[]")).toThrow();
	});

	it("has the same texts in both languages", () => {
		expect(Object.keys(zh)).toEqual(Object.keys(en));
	});
});

describe("PromptStore", () => {
	it("saves changes in order", async () => {
		const { store, saved } = await startHost();
		const first = store.add({ title: "", content: "one" });
		store.add({ title: "", content: "two" });
		store.setPinned(first.id, true);
		store.edit(first.id, { title: "First", content: "one!" });
		await vi.waitFor(() =>
			expect(saved()).toMatchObject([{ title: "two" }, { title: "First", content: "one!", pinned: true }]),
		);
	});

	it("shows what is on disk again when saving fails", async () => {
		const { host, store } = await startHost({ file: fileWith({ title: "Kept", content: "x" }) });
		host.writeFile.mockRejectedValueOnce(new Error("disk full"));
		store.remove("Kept");
		expect(store.getState().prompts).toHaveLength(0);
		await vi.waitFor(() => expect(store.getState().prompts).toHaveLength(1));
		expect(host.notify).toHaveBeenCalledOnce();
	});

	it("never writes over a file it could not read", async () => {
		const { host, store } = await startHost({ file: "not json" });
		expect(store.getState().status).toBe("failed");
		store.add({ title: "", content: "one" });
		await Promise.resolve();
		expect(host.writeFile).not.toHaveBeenCalled();
	});
});
