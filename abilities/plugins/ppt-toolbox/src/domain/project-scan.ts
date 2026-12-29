/**
 * Filesystem seam for PPT Master projects.
 *
 * Both the Agent tools and the workspace view call these helpers so discovery,
 * stage inference and service detection never drift apart.
 */
import type { PluginFsApi, PluginFsEntry } from "@vetta-org/plugin-sdk";
import { directoryOf, fileNameOf, fileStem, joinPath, naturalCompare, relativeTo, resolveInside } from "./files";
import {
	CONFIRM_LOCK_FILE,
	CONFIRM_DIR,
	DESIGN_SPEC_FILES,
	EXPORTS_DIR,
	NOTES_DIR,
	SLIDE_DIRS,
	SPEC_LOCK_FILE,
	SVG_EDITOR_LOCK_FILES,
	confirmStageFileName,
	deriveProjectStage,
	parseConfirmState,
	parseDesignSpecFacts,
	parseJsonObject,
	parseServiceLock,
	parseSpecLockFacts,
	type PptConfirmState,
	type PptExportEntry,
	type PptProjectDetail,
	type PptProjectInfo,
	type PptServiceInfo,
	type PptSlideEntry,
} from "./project";
import {
	lastMaterializePath,
	materializeJournalPath,
	materializeLockPath,
	parseLastMaterialize,
	readPageDraftStore,
	type LastMaterialize,
	type PageDraft,
} from "./page-draft";
import {
	inlineSvgAssets,
	slideTitleFromSvg,
	svgAspectRatio,
	svgToDataUrl,
	type AssetResolver,
} from "./svg-slide";

const IGNORED_SCAN_DIRS = [
	"node_modules",
	".git",
	"dist",
	"build",
	"release",
	".next",
	"vendor",
	"templates",
	"schemas",
];

function isIgnoredProjectPath(normalizedPath: string): boolean {
	const segments = normalizedPath.toLowerCase().split("/");
	if (segments.includes("templates") || segments.includes("schemas")) return true;
	// Bundled skill assets (icons, examples, scaffolds) are not user projects.
	const joined = segments.join("/");
	return joined.includes("/agent/skills/");
}

async function readTextIfExists(fs: PluginFsApi, path: string): Promise<string | undefined> {
	try {
		const result = await fs.readFile(path);
		// The host serves SVG through its binary-extension path, so fs.readFile
		// returns base64 for .svg even though the payload is plain XML text.
		if (result.encoding === "base64") {
			const binary = atob(result.content);
			const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
			return new TextDecoder().decode(bytes);
		}
		return result.content;
	} catch {
		return undefined;
	}
}

async function statIfExists(
	fs: PluginFsApi,
	path: string,
): Promise<{ isFile: boolean; modifiedAt: number; size: number } | null> {
	try {
		const stat = await fs.stat(path);
		return stat ? { isFile: true, modifiedAt: stat.modifiedAt, size: stat.size } : null;
	} catch {
		return null;
	}
}

async function readDirSafe(fs: PluginFsApi, path: string): Promise<PluginFsEntry[]> {
	try {
		return await fs.readDir(path);
	} catch {
		return [];
	}
}

async function listFiles(fs: PluginFsApi, dirPath: string): Promise<PluginFsEntry[]> {
	return (await readDirSafe(fs, dirPath)).filter((entry) => !entry.isDirectory);
}

function hasProjectMarkers(entries: PluginFsEntry[]): boolean {
	const names = new Set(entries.map((entry) => entry.name));
	if (DESIGN_SPEC_FILES.some((file) => names.has(file))) return true;
	if (names.has(SPEC_LOCK_FILE)) return true;
	if (SLIDE_DIRS.some((dir) => names.has(dir))) return true;
	if (names.has(EXPORTS_DIR) || names.has(CONFIRM_DIR)) return true;
	if (names.has(CONFIRM_LOCK_FILE)) return true;
	if (entries.some((entry) => !entry.isDirectory && entry.name.toLowerCase().endsWith(".pptx"))) return true;
	return false;
}

/** Candidate project roots below the workspace: the root itself, `projects/*`, and marked directories. */
async function discoverProjectRoots(fs: PluginFsApi, cwd: string): Promise<string[]> {
	const roots = new Set<string>([cwd]);

	const projectsDir = joinPath(cwd, "projects");
	const projectsEntries = await readDirSafe(fs, projectsDir);
	for (const entry of projectsEntries) {
		if (!entry.isDirectory) continue;
		const root = joinPath(projectsDir, entry.name);
		const entries = await readDirSafe(fs, root);
		if (hasProjectMarkers(entries)) roots.add(root);
	}

	// Projects may live at any depth in a user's repository. One recursive walk
	// discovers design specs and exports/*.pptx together instead of traversing twice.
	try {
		const allFiles = await fs.listFilesRecursive(cwd, { ignoredDirectories: IGNORED_SCAN_DIRS });
		for (const file of allFiles) {
			const normalized = file.path.replace(/\\/g, "/");
			if (isIgnoredProjectPath(normalized)) continue;
			if ((DESIGN_SPEC_FILES as readonly string[]).includes(file.name) || file.name === SPEC_LOCK_FILE) {
				const parent = directoryOf(file.path);
				if (parent) roots.add(parent);
			}
			if (!/\.pptx$/i.test(normalized)) continue;
			const marker = normalized.lastIndexOf("/" + EXPORTS_DIR + "/");
			if (marker > 0) roots.add(normalized.slice(0, marker));
		}
	} catch {
		// Discovery through projects/ still works on hosts without recursive listing.
	}

	return [...roots];
}

interface RootSnapshot {
	fs: PluginFsApi;
	cwd: string;
	root: string;
	rootEntries: PluginFsEntry[];
	designSpecName?: string;
	designSpec?: string;
	specLock?: string;
	confirm: PptConfirmState;
	confirmLock?: PptServiceInfo;
	previewLock?: PptServiceInfo;
	slideDir: PptProjectInfo["slideDir"];
	slideDirPath: string;
	slideFiles: PluginFsEntry[];
	exportFiles: Array<PluginFsEntry & { dirPath: string }>;
	pageDrafts: PageDraft[];
	draftStoreError?: unknown;
	lastMaterialize?: LastMaterialize;
	materializePending: boolean;
	updatedAt: number;
}

async function snapshotRoot(
	fs: PluginFsApi,
	cwd: string,
	root: string,
	knownEntries?: PluginFsEntry[],
): Promise<RootSnapshot> {
	const rootEntries = knownEntries ?? (await readDirSafe(fs, root));
	const entryByName = new Map(rootEntries.map((entry) => [entry.name, entry]));

	let designSpecName: string | undefined;
	let designSpec: string | undefined;
	for (const candidate of DESIGN_SPEC_FILES) {
		if (!entryByName.has(candidate)) continue;
		const text = await readTextIfExists(fs, joinPath(root, candidate));
		if (text !== undefined) {
			designSpecName = candidate;
			designSpec = text;
			break;
		}
	}
	const specLock = entryByName.has(SPEC_LOCK_FILE)
		? await readTextIfExists(fs, joinPath(root, SPEC_LOCK_FILE))
		: undefined;

	let slideDir: PptProjectInfo["slideDir"] = null;
	let slideFiles: PluginFsEntry[] = [];
	let slideDirPath = root;
	for (const candidate of SLIDE_DIRS) {
		if (!entryByName.has(candidate)) continue;
		const files = (await listFiles(fs, joinPath(root, candidate))).filter((entry) =>
			entry.name.toLowerCase().endsWith(".svg"),
		);
		if (files.length > 0) {
			slideDir = candidate;
			slideFiles = files.sort((left, right) => naturalCompare(left.name, right.name));
			slideDirPath = joinPath(root, candidate);
			break;
		}
	}
	// Keep an empty slide directory addressable while the pipeline is being planned.
	if (!slideDir) {
		const existing = SLIDE_DIRS.find((dir) => entryByName.get(dir)?.isDirectory);
		if (existing) {
			slideDir = existing;
			slideDirPath = joinPath(root, existing);
		}
	}

	const exportCandidates: Array<PluginFsEntry & { dirPath: string }> = [];
	if (entryByName.has(EXPORTS_DIR)) {
		const exportsDir = joinPath(root, EXPORTS_DIR);
		for (const entry of await listFiles(fs, exportsDir)) {
			if (entry.name.toLowerCase().endsWith(".pptx")) exportCandidates.push({ ...entry, dirPath: exportsDir });
		}
	}
	for (const entry of rootEntries) {
		if (!entry.isDirectory && entry.name.toLowerCase().endsWith(".pptx")) {
			exportCandidates.push({ ...entry, dirPath: root });
		}
	}
	// Catch decks saved into custom output folders (output/, deliverables/, …) while
	// ignoring imported source material and templates.
	try {
		const recursive = await fs.listFilesRecursive(root, {
			ignoredDirectories: [...IGNORED_SCAN_DIRS, "sources", "templates", "assets"],
		});
		for (const file of recursive) {
			const lower = file.name.toLowerCase();
			if (!lower.endsWith(".pptx")) continue;
			const rel = file.relPath.replace(/\\/g, "/");
			const top = rel.split("/")[0]?.toLowerCase() ?? "";
			if (rel.includes("/") && ["sources", "templates", "assets"].includes(top)) continue;
			const dirPath = directoryOf(file.path);
			if (!dirPath || exportCandidates.some((candidate) => candidate.path === file.path)) continue;
			const stat = await statIfExists(fs, file.path);
			if (!stat) continue;
			exportCandidates.push({
				name: file.name,
				path: file.path,
				isDirectory: false,
				size: stat.size ?? 0,
				modifiedAt: stat.modifiedAt,
				dirPath,
			});
			continue;
		}
	} catch {
		// Recursive export discovery is best-effort; direct folders still work.
	}
	const seenExportPaths = new Set<string>();
	const exportFiles = exportCandidates
		.filter((entry) => {
			if (seenExportPaths.has(entry.path)) return false;
			seenExportPaths.add(entry.path);
			return true;
		})
		.sort((left, right) => right.modifiedAt - left.modifiedAt || naturalCompare(left.name, right.name));

	const confirmDir = joinPath(root, CONFIRM_DIR);
	const confirmStageFiles = await Promise.all(
		([1, 2, 3] as const).map(async (stage) => readTextIfExists(fs, joinPath(confirmDir, confirmStageFileName(stage)))),
	);
	const confirm = parseConfirmState({
		resultText: await readTextIfExists(fs, joinPath(confirmDir, "result.json")),
		sessionText: await readTextIfExists(fs, joinPath(confirmDir, "session.json")),
		stage1Text: confirmStageFiles[0],
		stage2Text: confirmStageFiles[1],
		stage3Text: confirmStageFiles[2],
	});

	const confirmLockText = await readTextIfExists(fs, joinPath(root, CONFIRM_LOCK_FILE));
	const confirmLock = parseServiceLock(confirmLockText, "confirm");
	let previewLock: PptServiceInfo | undefined;
	for (const candidate of SVG_EDITOR_LOCK_FILES) {
		previewLock = parseServiceLock(await readTextIfExists(fs, joinPath(root, candidate)), "preview");
		if (previewLock) break;
	}

	const draftStore = await readPageDraftStore(fs, root);
	const pageDrafts = draftStore.drafts;
	const draftStoreError = draftStore.error;
	const lastMaterialize = parseLastMaterialize(await readTextIfExists(fs, lastMaterializePath(root)));
	const materializePending =
		(await readTextIfExists(fs, materializeJournalPath(root))) !== undefined ||
		(await readTextIfExists(fs, materializeLockPath(root))) !== undefined;

	let updatedAt = 0;
	for (const entry of [...rootEntries, ...slideFiles, ...exportFiles]) {
		if (entry.modifiedAt > updatedAt) updatedAt = entry.modifiedAt;
	}
	for (const draft of pageDrafts) {
		if (draft.updatedAt > updatedAt) updatedAt = draft.updatedAt;
	}
	const confirmStatPaths = [
		joinPath(confirmDir, "result.json"),
		joinPath(confirmDir, "session.json"),
		...([1, 2, 3] as const).map((stage) => joinPath(confirmDir, confirmStageFileName(stage))),
	];
	for (const stat of await Promise.all(confirmStatPaths.map((path) => statIfExists(fs, path)))) {
		if (stat && stat.modifiedAt > updatedAt) updatedAt = stat.modifiedAt;
	}

	return {
		fs,
		cwd,
		root,
		rootEntries,
		designSpecName,
		designSpec,
		specLock,
		confirm,
		confirmLock,
		previewLock,
		slideDir,
		slideDirPath,
		slideFiles,
		exportFiles,
		pageDrafts,
		...(draftStoreError ? { draftStoreError } : {}),
		...(lastMaterialize ? { lastMaterialize } : {}),
		materializePending,
		updatedAt,
	};
}

function placeholders(entry: PluginFsEntry, index: number): PptSlideEntry {
	return { name: entry.name, number: index + 1, title: fileStem(entry.name) };
}

function infoFromSnapshot(snapshot: RootSnapshot): PptProjectInfo {
	const designFacts = parseDesignSpecFacts(snapshot.designSpec);
	const lockFacts = parseSpecLockFacts(snapshot.specLock);
	const firstSlideTitle = snapshot.slideFiles[0] ? fileStem(snapshot.slideFiles[0].name) : undefined;
	const name = fileNameOf(snapshot.root);
	const title = designFacts.title ?? firstSlideTitle ?? name;
	const exports: PptExportEntry[] = snapshot.exportFiles.map((entry) => ({
		name: entry.name,
		path: entry.path,
		modifiedAt: entry.modifiedAt,
		size: entry.size,
	}));
	const stage = deriveProjectStage({
		hasDesignSpec: snapshot.designSpec !== undefined,
		hasSpecLock: snapshot.specLock !== undefined,
		confirmPhase: snapshot.confirm.phase,
		slideCount: snapshot.slideFiles.length,
		exportCount: snapshot.exportFiles.length,
	});
	const latestExportAt = snapshot.exportFiles.reduce((latest, entry) => Math.max(latest, entry.modifiedAt), 0);
	let latestContentAt = 0;
	for (const entry of snapshot.slideFiles) latestContentAt = Math.max(latestContentAt, entry.modifiedAt);
	for (const entry of snapshot.rootEntries) {
		if (entry.name === SPEC_LOCK_FILE || (DESIGN_SPEC_FILES as readonly string[]).includes(entry.name)) {
			latestContentAt = Math.max(latestContentAt, entry.modifiedAt);
		}
	}
	for (const draft of snapshot.pageDrafts) latestContentAt = Math.max(latestContentAt, draft.updatedAt);
	const exportStale = snapshot.exportFiles.length > 0 && latestContentAt > latestExportAt;
	const services: PptProjectInfo["services"] = {
		...(snapshot.confirmLock ? { confirm: snapshot.confirmLock } : {}),
		...(snapshot.previewLock ? { preview: snapshot.previewLock } : {}),
	};
	return {
		root: snapshot.root,
		relPath: relativeTo(snapshot.cwd, snapshot.root) || ".",
		name,
		title,
		stage,
		confirm: snapshot.confirm,
		services,
		...(lockFacts.canvas ?? designFacts.canvas ? { canvas: lockFacts.canvas ?? designFacts.canvas } : {}),
		...(lockFacts.visualStyle ?? designFacts.visualStyle
			? { visualStyle: lockFacts.visualStyle ?? designFacts.visualStyle }
			: {}),
		...(lockFacts.mode ?? designFacts.mode ? { mode: lockFacts.mode ?? designFacts.mode } : {}),
		...(lockFacts.coreMessage ?? designFacts.coreMessage
			? { coreMessage: lockFacts.coreMessage ?? designFacts.coreMessage }
			: {}),
		...(lockFacts.audience ?? designFacts.audience
			? { audience: lockFacts.audience ?? designFacts.audience }
			: {}),
		...(designFacts.pageCount ? { pageCount: designFacts.pageCount } : {}),
		hasDesignSpec: snapshot.designSpec !== undefined,
		hasSpecLock: snapshot.specLock !== undefined,
		slideDir: snapshot.slideDir,
		slides: snapshot.slideFiles.map(placeholders),
		drafts: snapshot.pageDrafts,
		exportStale,
		materializePending: snapshot.materializePending,
		...(snapshot.draftStoreError ? { draftStoreError: snapshot.draftStoreError } : {}),
		...(snapshot.lastMaterialize ? { lastMaterialize: snapshot.lastMaterialize } : {}),
		exports,
		updatedAt: snapshot.updatedAt,
	};
}

/** List every ppt-master project found in the workspace. */
export async function listPptProjects(fs: PluginFsApi, cwd: string): Promise<PptProjectInfo[]> {
	const roots = await discoverProjectRoots(fs, cwd);
	const projects: PptProjectInfo[] = [];
	for (const root of roots) {
		try {
			const entries = await readDirSafe(fs, root);
			if (!hasProjectMarkers(entries)) {
				if (root === cwd) continue;
				const nested = await readDirSafe(fs, joinPath(root, "projects"));
				if (!nested.some((entry) => entry.isDirectory)) continue;
			}
			const snapshot = await snapshotRoot(fs, cwd, root, entries);
			const info = infoFromSnapshot(snapshot);
			// An empty root or a bare projects/ container is not a project, but a
			// project waiting for browser confirmation is still addressable.
			const hasConfirmation =
				info.confirm.phase !== "none" || Boolean(info.services.confirm) || Boolean(info.services.preview);
			if (
				!info.hasDesignSpec &&
				!info.hasSpecLock &&
				info.slides.length === 0 &&
				info.drafts.length === 0 &&
				info.exports.length === 0 &&
				!hasConfirmation
			) {
				continue;
			}
			projects.push(info);
		} catch {
			// One unreadable directory must not hide the rest of the workspace.
		}
	}
	projects.sort((left, right) => right.updatedAt - left.updatedAt || naturalCompare(left.name, right.name));
	return projects;
}

async function readNotes(fs: PluginFsApi, root: string, slides: PptSlideEntry[]): Promise<Record<string, string>> {
	const notes: Record<string, string> = {};
	const notesJson = parseJsonObject(await readTextIfExists(fs, joinPath(root, "notes.json")));
	if (notesJson) {
		for (const slide of slides) {
			const raw =
				notesJson[slide.name] ?? notesJson[fileStem(slide.name)] ?? notesJson[String(slide.number)] ?? notesJson[String(slide.number).padStart(2, "0")];
			if (typeof raw === "string" && raw.trim()) notes[slide.name] = raw.trim();
		}
		if (Object.keys(notes).length > 0) return notes;
	}
	const notesDir = joinPath(root, NOTES_DIR);
	let hasPerSlide = false;
	for (const slide of slides) {
		const perSlide = await readTextIfExists(fs, joinPath(notesDir, `${fileStem(slide.name)}.md`));
		if (perSlide && perSlide.trim()) {
			notes[slide.name] = perSlide.trim();
			hasPerSlide = true;
		}
	}
	if (hasPerSlide) return notes;

	const total = await readTextIfExists(fs, joinPath(notesDir, "total.md"));
	if (total) {
		const sections = new Map<string, string>();
		let key = "";
		let lines: string[] = [];
		const flush = (): void => {
			if (key && lines.length > 0) sections.set(key.trim().toLowerCase(), lines.join("\n").trim());
		};
		for (const line of total.split(/\r?\n/)) {
			const heading = /^#\s+(.+)$/.exec(line);
			if (heading) {
				flush();
				key = heading[1]!.trim();
				lines = [];
			} else if (key) {
				lines.push(line);
			}
		}
		flush();
		for (const slide of slides) {
			const text = sections.get(fileStem(slide.name).toLowerCase()) ?? sections.get(slide.name.toLowerCase());
			if (text) notes[slide.name] = text;
		}
	}
	return notes;
}

/**
 * Persist one slide's speaker notes in the project's existing notes format:
 * `notes.json` when present, otherwise `notes/<slide-stem>.md`.
 */
export async function writeSlideNotes(
	fs: PluginFsApi,
	root: string,
	slideName: string,
	content: string,
): Promise<void> {
	const text = content.replace(/\r\n/g, "\n").trimEnd();
	const notesJsonPath = joinPath(root, "notes.json");
	const notesJsonText = await readTextIfExists(fs, notesJsonPath);
	const notesJson = parseJsonObject(notesJsonText);
	if (notesJson) {
		const key =
			slideName in notesJson
				? slideName
				: fileStem(slideName) in notesJson
					? fileStem(slideName)
					: slideName;
		notesJson[key] = text;
		await fs.writeFile(notesJsonPath, `${JSON.stringify(notesJson, null, 2)}\n`);
		return;
	}
	const notesDir = joinPath(root, NOTES_DIR);
	try {
		await fs.readDir(notesDir);
	} catch {
		await fs.createDirectory(notesDir);
	}
	await fs.writeFile(joinPath(notesDir, `${fileStem(slideName)}.md`), text ? `${text}\n` : "");
}

/** Full project detail, including slide SVG sources and speaker notes. */
export async function readPptProjectDetail(fs: PluginFsApi, cwd: string, root: string): Promise<PptProjectDetail> {
	const snapshot = await snapshotRoot(fs, cwd, root);
	const base = infoFromSnapshot(snapshot);
	const slideSvgs: Record<string, string> = {};
	const slides = await Promise.all(
		snapshot.slideFiles.map(async (entry, index): Promise<PptSlideEntry> => {
			const svg = await readTextIfExists(fs, joinPath(snapshot.slideDirPath, entry.name));
			if (svg === undefined) return { name: entry.name, number: index + 1, title: fileStem(entry.name) };
			slideSvgs[entry.name] = svg;
			return {
				name: entry.name,
				number: index + 1,
				title: slideTitleFromSvg(svg, entry.name),
				aspectRatio: svgAspectRatio(svg),
			};
		}),
	);
	const notes = await readNotes(fs, snapshot.root, slides);
	const title =
		parseDesignSpecFacts(snapshot.designSpec).title ?? slides[0]?.title ?? base.name;
	return {
		...base,
		title,
		slides,
		slideSvgs,
		notes,
		...(snapshot.designSpec !== undefined ? { designSpec: snapshot.designSpec } : {}),
	};
}

/** Resolve a project-relative image reference (trying project root, then slide dir). */
export async function readSlideAssetDataUrl(
	fs: PluginFsApi,
	projectRoot: string,
	slideDirPath: string,
	reference: string,
): Promise<string | null> {
	const clean = reference.split("#")[0]!.split("?")[0]!;
	if (!clean) return null;
	const candidates = [
		slideDirPath === projectRoot ? null : resolveInside(slideDirPath, clean),
		resolveInside(projectRoot, clean),
	].filter((value): value is string => value !== null);
	for (const candidate of candidates) {
		try {
			const binary = await fs.readBinaryFile(candidate);
			return `data:${binary.mimeType || "application/octet-stream"};base64,${binary.data}`;
		} catch {
			// Try the next candidate.
		}
	}
	return null;
}

/** Build a self-contained data URL for one slide (relative images inlined). */
export async function renderSlideDataUrl(
	fs: PluginFsApi,
	projectRoot: string,
	slideDir: string | null,
	svg: string,
): Promise<string> {
	const slideDirPath = slideDir ? joinPath(projectRoot, slideDir) : projectRoot;
	const resolver: AssetResolver = {
		resolve: (assetPath) => readSlideAssetDataUrl(fs, projectRoot, slideDirPath, assetPath),
	};
	const inlined = await inlineSvgAssets(svg, resolver);
	return svgToDataUrl(inlined);
}
