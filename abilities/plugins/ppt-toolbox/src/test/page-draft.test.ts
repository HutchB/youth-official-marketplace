import { describe, expect, it } from "vitest";
import type { PluginFsApi } from "@vetta-org/plugin-sdk";
import {
	createPageDraft,
	deckEntryKey,
	draftPlacementAfter,
	mergeDeckEntries,
	parsePageDraftStore,
	readPageDraftStore,
	readPageDrafts,
	removePageDraft,
	updatePageDraft,
	type PageDraft,
} from "../domain/page-draft";
import { composeEditRequest, placementLabel, type EditRequest } from "../domain/edit-request";
import type { PptSlideEntry } from "../domain/project";

function memoryFs(files: Record<string, string> = {}): PluginFsApi {
	const map = new Map(Object.entries(files));
	return {
		readDir: async () => [],
		readFile: async (path: string) => {
			const content = map.get(path);
			if (content === undefined) throw new Error(`missing ${path}`);
			return { content, encoding: "utf8" };
		},
		readBinaryFile: async () => ({ data: "", mimeType: "image/png", size: 0 }),
		stat: async (path: string) => (map.has(path) ? { size: 0, modifiedAt: 1000, createdAt: 1000 } : null),
		listFilesRecursive: async () => [],
		writeFile: async (path: string, content: string) => {
			map.set(path, content);
		},
		createDirectory: async () => undefined,
	} as unknown as PluginFsApi;
}

const slide = (number: number, name: string): PptSlideEntry => ({ number, name, title: name });

function draft(overrides: Partial<PageDraft> & Pick<PageDraft, "id" | "placement" | "kind" | "brief">): PageDraft {
	const now = 1766376000000;
	return { status: "requested", createdAt: now, updatedAt: now, ...overrides };
}

describe("page drafts", () => {
	it("merges drafts after pages and resolves after-draft chains without numbering them", () => {
		const slides = [slide(1, "01_cover.svg"), slide(2, "02_body.svg"), slide(3, "03_end.svg")];
		const drafts = [
			draft({ id: "d1", placement: { type: "after-draft", draftId: "d2" }, kind: "steps", brief: "after d2" }),
			draft({ id: "d2", placement: { type: "after-page", page: "01_cover.svg" }, kind: "compare", brief: "after cover" }),
			draft({ id: "d3", placement: { type: "end" }, kind: "summary", brief: "at end" }),
		];
		const entries = mergeDeckEntries(slides, drafts);
		expect(entries.map((entry) => (entry.type === "page" ? deckEntryKey(entry) : `draft:${entry.draft.id}`))).toEqual([
			"page:01_cover.svg",
			"draft:d2",
			"draft:d1",
			"page:02_body.svg",
			"page:03_end.svg",
			"draft:d3",
		]);
		expect(entries.filter((entry) => entry.type === "page").map((entry) => (entry as { slide: PptSlideEntry }).slide.number)).toEqual([1, 2, 3]);
	});

	it("places a new draft after a selected planned page", () => {
		const slides = [slide(1, "01_cover.svg")];
		const drafts = [draft({ id: "d1", placement: { type: "end" }, kind: "summary", brief: "x" })];
		const entries = mergeDeckEntries(slides, drafts);
		const selected = entries.find((entry) => entry.type === "draft");
		expect(draftPlacementAfter(selected, slides, drafts)).toEqual({ type: "after-draft", draftId: "d1" });
		expect(draftPlacementAfter(undefined, slides, drafts)).toEqual({ type: "after-page", page: "01_cover.svg" });
	});

	it("persists, updates, and removes a draft in .ppt-toolbox/page-drafts.json", async () => {
		const fs = memoryFs();
		const created = await createPageDraft(fs, "/project", {
			placement: { type: "after-page", page: "02_body.svg" },
			kind: "compare",
			brief: "Compare A and B",
		});
		expect(created.id).toMatch(/^pd_/);
		expect(created.status).toBe("requested");
		let stored = await readPageDrafts(fs, "/project");
		expect(stored).toHaveLength(1);
		expect(stored[0]!.brief).toBe("Compare A and B");

		const updated = await updatePageDraft(fs, "/project", created.id, { status: "failed", error: "boom", kind: "data" });
		expect(updated?.status).toBe("failed");
		expect(updated?.error).toBe("boom");
		expect(updated?.kind).toBe("data");
		stored = await readPageDrafts(fs, "/project");
		expect(stored[0]!.error).toBe("boom");
		expect(stored[0]!.kind).toBe("data");

		await removePageDraft(fs, "/project", created.id);
		expect(await readPageDrafts(fs, "/project")).toHaveLength(0);
	});

	it("composes edit requests for page, region and new page scopes", () => {
		const strings = {
			prefix: (request: EditRequest) => `Edit ${request.slide?.name ?? "page"}`,
			selectionRegion: (values: { x: number; y: number; w: number; h: number }) =>
				`Local selection: left ${values.x}%, top ${values.y}%, width ${values.w}%, height ${values.h}%`,
			defaultBrief: () => "Tighten this page",
			placement: (label: string) => `Position: ${label}`,
		};
		const page = composeEditRequest({ scope: "page", projectTitle: "Deck", slide: { number: 2, name: "02_body.svg" }, brief: "Make it clearer" }, strings);
		expect(page).toContain("Edit 02_body.svg");
		expect(page).toContain("02_body.svg");
		expect(page).toContain("Make it clearer · Deck");

		const region = composeEditRequest(
			{ scope: "region", projectTitle: "Deck", slide: { number: 2, name: "02_body.svg" }, selection: { x: 0.1, y: 0.2, w: 0.5, h: 0.5 }, brief: "Bigger" },
			strings,
		);
		expect(region).toContain("Local selection: left 10%, top 20%, width 50%, height 50%");
		expect(composeEditRequest({ scope: "region", projectTitle: "Deck", slide: { number: 2, name: "02_body.svg" } }, strings)).toBe("");

		const newPage = composeEditRequest(
			{ scope: "new-page", projectTitle: "Deck", brief: "Add a summary", draftId: "pd_1", placementLabel: "after 01_cover.svg" },
			strings,
		);
		expect(newPage).toContain("Position: after 01_cover.svg");
		expect(newPage).toContain("Add a summary · Deck");
		expect(composeEditRequest({ scope: "new-page", projectTitle: "Deck", brief: "  ", draftId: "pd_1" }, strings)).toBe("");

		const label = placementLabel({ type: "after-draft", draftId: "pd_1" }, [slide(1, "01_cover.svg")], [{ id: "pd_1", brief: "b" }], "end");
		expect(label).toContain("b");
		expect(placementLabel({ type: "after-page", page: "01_cover.svg" }, [slide(1, "01_cover.svg")], [], "end")).toContain("01");
	});

	it("keeps the store error instead of silently dropping malformed JSON", async () => {
		const fs = memoryFs({ "/project/.ppt-toolbox/page-drafts.json": "{bad" });
		const parsed = parsePageDraftStore("{bad");
		expect(parsed.drafts).toEqual([]);
		expect(parsed.error).toBeInstanceOf(Error);
		const read = await readPageDraftStore(fs, "/project");
		expect(read.drafts).toEqual([]);
		expect(read.error).toBeInstanceOf(Error);
		await expect(readPageDrafts(fs, "/project")).rejects.toThrow("Failed to read the page draft store.");
	});
});
