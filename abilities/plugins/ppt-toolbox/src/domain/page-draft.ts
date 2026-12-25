/**
 * Page drafts: a requested page that has no SVG yet.
 *
 * A draft lives in `<project>/.ppt-toolbox/page-drafts.json` so the workspace
 * view and the conversation AI read the same record. Materializing a draft
 * deletes it and leaves a real slide file behind (see ADR 0002 / 0003).
 */
import type { PluginFsApi } from "@vetta-org/plugin-sdk";
import { joinPath } from "./files";
import type { PptSlideEntry } from "./project";

export const TOOLBOX_DIR = ".ppt-toolbox";
export const PAGE_DRAFT_FILE = "page-drafts.json";
export const MATERIALIZE_JOURNAL_FILE = "materialize-journal.json";
export const MATERIALIZE_LOCK_FILE = "materialize.lock";
export const LAST_MATERIALIZE_FILE = "last-materialize.json";

export interface LastMaterialize {
	draftId: string;
	newName: string;
	renames: Record<string, string>;
	at: number;
}

export const DRAFT_KINDS = ["section", "compare", "steps", "data", "summary"] as const;
export const DRAFT_STATUSES = ["requested", "working", "failed"] as const;

export type PageDraftStatus = (typeof DRAFT_STATUSES)[number];
export type PageDraftKind = (typeof DRAFT_KINDS)[number];

export type PageDraftPlacement =
	| { type: "after-page"; page: string }
	| { type: "after-draft"; draftId: string }
	| { type: "end" };

export interface PageDraft {
	id: string;
	placement: PageDraftPlacement;
	kind: PageDraftKind;
	brief: string;
	status: PageDraftStatus;
	error?: string;
	createdAt: number;
	updatedAt: number;
}

export interface PageDraftStore {
	schemaVersion: 1;
	drafts: PageDraft[];
}

export type DeckEntry =
	| { type: "page"; slide: PptSlideEntry }
	| { type: "draft"; draft: PageDraft };

export function deckEntryKey(entry: DeckEntry): string {
	return entry.type === "page" ? `page:${entry.slide.name}` : `draft:${entry.draft.id}`;
}

export function pageDraftPath(root: string): string {
	return joinPath(root, TOOLBOX_DIR, PAGE_DRAFT_FILE);
}

export function materializeJournalPath(root: string): string {
	return joinPath(root, TOOLBOX_DIR, MATERIALIZE_JOURNAL_FILE);
}

export function materializeLockPath(root: string): string {
	return joinPath(root, TOOLBOX_DIR, MATERIALIZE_LOCK_FILE);
}

export function lastMaterializePath(root: string): string {
	return joinPath(root, TOOLBOX_DIR, LAST_MATERIALIZE_FILE);
}

export function parseLastMaterialize(text: string | undefined): LastMaterialize | undefined {
	if (!text) return undefined;
	try {
		const raw = JSON.parse(text) as Partial<LastMaterialize>;
		if (typeof raw.newName !== "string" || typeof raw.at !== "number") return undefined;
		return {
			draftId: typeof raw.draftId === "string" ? raw.draftId : "",
			newName: raw.newName,
			renames: raw.renames && typeof raw.renames === "object" ? (raw.renames as Record<string, string>) : {},
			at: raw.at,
		};
	} catch {
		return undefined;
	}
}

function parsePlacement(raw: unknown): PageDraftPlacement | null {
	if (!raw || typeof raw !== "object") return null;
	const value = raw as Record<string, unknown>;
	if (value.type === "after-page" && typeof value.page === "string" && value.page) {
		return { type: "after-page", page: value.page };
	}
	if (value.type === "after-draft" && typeof value.draftId === "string" && value.draftId) {
		return { type: "after-draft", draftId: value.draftId };
	}
	if (value.type === "end") return { type: "end" };
	return null;
}

export interface PageDraftStoreRead {
	drafts: PageDraft[];
	/** Original failure when the file exists but cannot be read or parsed. */
	error?: unknown;
}

/** Parse the on-disk store defensively; malformed drafts are dropped, never guessed. */
export function parsePageDraftStore(text: string | undefined): PageDraftStoreRead {
	if (!text) return { drafts: [] };
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch (error) {
		return { drafts: [], error };
	}
	const list = Array.isArray(raw)
		? raw
		: raw && typeof raw === "object" && Array.isArray((raw as { drafts?: unknown }).drafts)
			? (raw as { drafts: unknown[] }).drafts
			: [];
	const drafts: PageDraft[] = [];
	for (const item of list) {
		if (!item || typeof item !== "object") continue;
		const value = item as Record<string, unknown>;
		const placement = parsePlacement(value.placement);
		const id = typeof value.id === "string" ? value.id.trim() : "";
		const brief = typeof value.brief === "string" ? value.brief.trim() : "";
		if (!id || !placement || !brief) continue;
		drafts.push({
			id,
			placement,
			kind: DRAFT_KINDS.includes(value.kind as PageDraftKind) ? (value.kind as PageDraftKind) : "summary",
			brief,
			status: DRAFT_STATUSES.includes(value.status as PageDraftStatus) ? (value.status as PageDraftStatus) : "requested",
			...(typeof value.error === "string" && value.error ? { error: value.error } : {}),
			createdAt: typeof value.createdAt === "number" ? value.createdAt : 0,
			updatedAt: typeof value.updatedAt === "number" ? value.updatedAt : 0,
		});
	}
	return { drafts };
}

export function parsePageDrafts(text: string | undefined): PageDraft[] {
	return parsePageDraftStore(text).drafts;
}

export async function readPageDraftStore(fs: PluginFsApi, root: string): Promise<PageDraftStoreRead> {
	const path = pageDraftPath(root);
	let text: string;
	try {
		text = (await fs.readFile(path)).content;
	} catch (error) {
		const stat = await fs.stat(path).catch(() => null);
		return stat ? { drafts: [], error } : { drafts: [] };
	}
	return parsePageDraftStore(text);
}

export async function readPageDrafts(fs: PluginFsApi, root: string): Promise<PageDraft[]> {
	const result = await readPageDraftStore(fs, root);
	if (result.error) throw new Error("Failed to read the page draft store.", { cause: result.error });
	return result.drafts;
}

export async function writePageDrafts(fs: PluginFsApi, root: string, drafts: PageDraft[]): Promise<void> {
	const dir = joinPath(root, TOOLBOX_DIR);
	try {
		await fs.createDirectory(dir);
	} catch (error) {
		const stat = await fs.stat(dir).catch(() => null);
		if (!stat) throw new Error("Failed to create the .ppt-toolbox directory.", { cause: error });
	}
	const store: PageDraftStore = { schemaVersion: 1, drafts };
	await fs.writeFile(pageDraftPath(root), `${JSON.stringify(store, null, 2)}\n`);
}

function nextDraftId(existing: PageDraft[]): string {
	const base = `pd_${Date.now().toString(36)}`;
	if (!existing.some((draft) => draft.id === base)) return base;
	let suffix = 2;
	while (existing.some((draft) => draft.id === `${base}_${suffix}`)) suffix += 1;
	return `${base}_${suffix}`;
}

export interface NewPageDraftInput {
	placement: PageDraftPlacement;
	kind: PageDraftKind;
	brief: string;
	status?: PageDraftStatus;
}

export async function createPageDraft(fs: PluginFsApi, root: string, input: NewPageDraftInput): Promise<PageDraft> {
	const drafts = await readPageDrafts(fs, root);
	const now = Date.now();
	const draft: PageDraft = {
		id: nextDraftId(drafts),
		placement: input.placement,
		kind: input.kind,
		brief: input.brief.trim(),
		status: input.status ?? "requested",
		createdAt: now,
		updatedAt: now,
	};
	drafts.push(draft);
	await writePageDrafts(fs, root, drafts);
	return draft;
}

export interface PageDraftPatch {
	status?: PageDraftStatus;
	error?: string | null;
	brief?: string;
	kind?: PageDraftKind;
}

export async function updatePageDraft(
	fs: PluginFsApi,
	root: string,
	id: string,
	patch: PageDraftPatch,
): Promise<PageDraft | undefined> {
	const drafts = await readPageDrafts(fs, root);
	const index = drafts.findIndex((draft) => draft.id === id);
	if (index < 0) return undefined;
	const current = drafts[index]!;
	const next: PageDraft = {
		...current,
		...(patch.status ? { status: patch.status } : {}),
		...(patch.kind ? { kind: patch.kind } : {}),
		...(patch.brief !== undefined ? { brief: patch.brief.trim() || current.brief } : {}),
		updatedAt: Date.now(),
	};
	if (patch.error === null) delete next.error;
	else if (patch.error !== undefined) next.error = patch.error;
	drafts[index] = next;
	await writePageDrafts(fs, root, drafts);
	return next;
}

export async function removePageDraft(fs: PluginFsApi, root: string, id: string): Promise<boolean> {
	const drafts = await readPageDrafts(fs, root);
	const remaining = drafts.filter((draft) => draft.id !== id);
	if (remaining.length === drafts.length) return false;
	await writePageDrafts(fs, root, remaining);
	return true;
}

/**
 * Interleave real slides and planned pages into reading order.
 * Numbers stay on real pages only; drafts never consume a page number.
 */
export function mergeDeckEntries(slides: PptSlideEntry[], drafts: PageDraft[]): DeckEntry[] {
	const byPage = new Map<string, PageDraft[]>();
	const byDraft = new Map<string, PageDraft[]>();
	const endDrafts: PageDraft[] = [];
	const knownPages = new Set(slides.map((slide) => slide.name));
	const knownDrafts = new Set(drafts.map((draft) => draft.id));
	const attached = new Set<string>();

	for (const draft of drafts) {
		if (draft.placement.type === "after-page" && knownPages.has(draft.placement.page)) {
			const list = byPage.get(draft.placement.page) ?? [];
			list.push(draft);
			byPage.set(draft.placement.page, list);
			attached.add(draft.id);
		} else if (draft.placement.type === "after-draft" && knownDrafts.has(draft.placement.draftId) && draft.placement.draftId !== draft.id) {
			const list = byDraft.get(draft.placement.draftId) ?? [];
			list.push(draft);
			byDraft.set(draft.placement.draftId, list);
			attached.add(draft.id);
		} else {
			endDrafts.push(draft);
		}
	}

	const entries: DeckEntry[] = [];
	const emitted = new Set<string>();
	const emitDraft = (draft: PageDraft): void => {
		if (emitted.has(draft.id)) return;
		emitted.add(draft.id);
		entries.push({ type: "draft", draft });
		for (const child of byDraft.get(draft.id) ?? []) emitDraft(child);
	};

	for (const slide of slides) {
		entries.push({ type: "page", slide });
		for (const child of byPage.get(slide.name) ?? []) emitDraft(child);
	}
	// Orphans (a target vanished) and explicit end placements keep their stored order.
	for (const draft of [...endDrafts, ...drafts.filter((item) => !attached.has(item.id))]) emitDraft(draft);
	return entries;
}

export function draftPlacementAfter(
	selected: DeckEntry | undefined,
	slides: PptSlideEntry[],
	drafts: PageDraft[],
): PageDraftPlacement {
	if (selected?.type === "page") return { type: "after-page", page: selected.slide.name };
	if (selected?.type === "draft") return { type: "after-draft", draftId: selected.draft.id };
	const lastSlide = slides[slides.length - 1];
	if (lastSlide) return { type: "after-page", page: lastSlide.name };
	const lastDraft = drafts[drafts.length - 1];
	if (lastDraft) return { type: "after-draft", draftId: lastDraft.id };
	return { type: "end" };
}
