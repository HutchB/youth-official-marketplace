/**
 * PPT Master project model.
 *
 * A "project" is the directory scaffold created by ppt-master's project_manager:
 * design_spec.md + spec_lock.md + svg_output/ + exports/ + optional confirm_ui/
 * and live_preview/ runtime folders. The plugin never re-implements the pipeline;
 * it reads these files to explain the current stage and to render the slides.
 */

import type { LastMaterialize, PageDraft } from "./page-draft";

export type PptProjectStage = "draft" | "confirming" | "designing" | "authoring" | "exported";

export type PptServiceKind = "confirm" | "preview";

export interface PptServiceInfo {
	kind: PptServiceKind;
	/** Browser URL users can open. */
	url: string;
	port: number;
	pid?: number;
	/** Which local server wrote the lock file. */
	source: "confirm_ui" | "svg_editor";
}

export type PptConfirmPhase =
	| "none"
	| "awaiting-stage1"
	| "awaiting-stage2"
	| "awaiting-stage3"
	| "awaiting-final"
	| "confirmed";

export interface PptPaletteSwatch {
	role: string;
	hex: string;
}

export interface PptConfirmSummary {
	audience?: string;
	coreMessage?: string;
	pageCount?: string;
	mode?: string;
	visualStyle?: string;
	canvas?: string;
	readingMode?: string;
	imageUsage?: string[];
	typography?: string;
	palette: PptPaletteSwatch[];
}

export interface PptConfirmState {
	phase: PptConfirmPhase;
	/** 1 / 2 / 3 while awaiting that stage; "final" once confirmed. */
	activeStage: 1 | 2 | 3 | "final" | null;
	resultStatus?: string;
	summary?: PptConfirmSummary;
}

export interface PptSlideEntry {
	/** File name including .svg. */
	name: string;
	/** 1-based position in the sorted slide list. */
	number: number;
	title: string;
	/** Intrinsic SVG aspect ratio when the slide has been read. */
	aspectRatio?: number;
}

export interface PptExportEntry {
	name: string;
	path: string;
	modifiedAt: number;
	size: number;
}

export interface PptProjectInfo {
	root: string;
	relPath: string;
	name: string;
	title: string;
	stage: PptProjectStage;
	confirm: PptConfirmState;
	services: {
		confirm?: PptServiceInfo;
		preview?: PptServiceInfo;
	};
	canvas?: string;
	visualStyle?: string;
	mode?: string;
	coreMessage?: string;
	audience?: string;
	pageCount?: string;
	hasDesignSpec: boolean;
	hasSpecLock: boolean;
	slideDir: "svg_output" | "svg_final" | "slides" | null;
	slides: PptSlideEntry[];
	/** Planned pages waiting to become slide files (ADR 0002). */
	drafts: PageDraft[];
	/** Latest export is older than the newest page, design or draft change. */
	exportStale: boolean;
	/** A materialize journal or lock was left behind; renumbering did not finish. */
	materializePending: boolean;
	/** The draft store exists but could not be read; the workspace surfaces this instead of hiding it. */
	draftStoreError?: unknown;
	/** Renames from the latest finished materialization, used to follow pages in the UI (ADR 0003). */
	lastMaterialize?: LastMaterialize;
	exports: PptExportEntry[];
	updatedAt: number;
}

export interface PptProjectDetail extends PptProjectInfo {
	/** Slide SVG text keyed by slide file name, as stored on disk. */
	slideSvgs: Record<string, string>;
	/** Speaker notes keyed by slide file name (or stem). */
	notes: Record<string, string>;
	/** Text of design_spec.md when present. */
	designSpec?: string;
}

export const DESIGN_SPEC_FILES = [
	"design_spec.md",
	"design_specification.md",
	"设计规范与内容大纲.md",
	"设计规范.md",
] as const;

export const SPEC_LOCK_FILE = "spec_lock.md";
export const CONFIRM_LOCK_FILE = ".confirm_ui.lock";
export const SVG_EDITOR_LOCK_FILES = ["live_preview/lock.json", ".live_preview.lock"] as const;
export const CONFIRM_DIR = "confirm_ui";
export const NOTES_DIR = "notes";
export const EXPORTS_DIR = "exports";
export const SLIDE_DIRS = ["svg_output", "svg_final", "slides"] as const;

export function confirmStageFileName(stage: 1 | 2 | 3): string {
	return `recommendations.stage${stage}.json`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseJsonObject(text: string | undefined | null): Record<string, unknown> | null {
	if (!text) return null;
	try {
		const parsed: unknown = JSON.parse(text);
		return isRecord(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

function stringValue(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : undefined;
}

/** Accepts the `{ value }` wrapper used by confirm_ui payloads as well as plain strings. */
function wrappedString(value: unknown): string | undefined {
	if (isRecord(value)) return stringValue(value.value);
	return stringValue(value);
}

function portFrom(record: Record<string, unknown>): number | undefined {
	const raw = record.port;
	const numeric = typeof raw === "string" ? Number(raw) : raw;
	return typeof numeric === "number" && Number.isInteger(numeric) && numeric > 0 && numeric < 65536
		? numeric
		: undefined;
}

function pidFrom(record: Record<string, unknown>): number | undefined {
	const raw = record.pid;
	const numeric = typeof raw === "string" ? Number(raw) : raw;
	return typeof numeric === "number" && Number.isInteger(numeric) && numeric > 0 ? numeric : undefined;
}

/** Parse `.confirm_ui.lock` / preview lock files into a clickable loopback URL. */
export function parseServiceLock(text: string | undefined, kind: PptServiceKind): PptServiceInfo | undefined {
	const record = parseJsonObject(text);
	if (!record) return undefined;
	const port = portFrom(record);
	if (port === undefined) return undefined;
	const source: PptServiceInfo["source"] = kind === "confirm" ? "confirm_ui" : "svg_editor";
	let url = `http://127.0.0.1:${port}`;
	const explicitUrl = stringValue(record.url);
	if (explicitUrl) {
		try {
			const parsed = new URL(explicitUrl);
			const loopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
			const http = parsed.protocol === "http:" || parsed.protocol === "https:";
			if (http && loopback && !parsed.username && !parsed.password && Number(parsed.port) === port) {
				url = parsed.origin;
			}
		} catch {
			// Ignore malformed URLs and fall back to the validated loopback port.
		}
	}
	const pid = pidFrom(record);
	return { kind, url, port, ...(pid !== undefined ? { pid } : {}), source };
}

function paletteFrom(result: Record<string, unknown>): PptPaletteSwatch[] {
	const color = result.color;
	if (!isRecord(color)) return [];
	const palette = isRecord(color.palette) ? color.palette : color;
	const roles: Array<[string, string]> = [
		["background", "background"],
		["secondary_bg", "secondary_bg"],
		["primary", "primary"],
		["accent", "accent"],
		["secondary_accent", "secondary_accent"],
		["body_text", "body_text"],
	];
	const swatches: PptPaletteSwatch[] = [];
	for (const [key, role] of roles) {
		const hex = stringValue(palette[key]);
		if (hex && /^#?[0-9a-fA-F]{6}$/.test(hex)) {
			swatches.push({ role, hex: hex.startsWith("#") ? hex : `#${hex}` });
		}
	}
	return swatches;
}

function typographyFrom(result: Record<string, unknown>): string | undefined {
	const typography = result.typography;
	if (!isRecord(typography)) return undefined;
	const name = stringValue(typography.name);
	const heading = isRecord(typography.heading)
		? (stringValue(typography.heading.cjk) ?? stringValue(typography.heading.latin))
		: undefined;
	const body = isRecord(typography.body)
		? (stringValue(typography.body.cjk) ?? stringValue(typography.body.latin))
		: undefined;
	const size = typeof typography.body_size === "number" ? `${typography.body_size}px` : undefined;
	const parts = [name, heading && body && heading === body ? heading : [heading, body].filter(Boolean).join(" / "), size];
	const joined = parts.filter(Boolean).join(" · ");
	return joined.length > 0 ? joined : undefined;
}

function imageUsageFrom(result: Record<string, unknown>): string[] | undefined {
	const usage = result.image_usage;
	if (Array.isArray(usage)) {
		const values = usage.filter((item): item is string => typeof item === "string");
		return values.length > 0 ? values : undefined;
	}
	if (typeof usage === "string" && usage.trim()) return [usage.trim()];
	return undefined;
}

function summaryFromResult(result: Record<string, unknown>): PptConfirmSummary {
	const summary: PptConfirmSummary = {
		audience: wrappedString(result.audience),
		coreMessage: wrappedString(result.core_message),
		pageCount: wrappedString(result.page_count),
		mode: stringValue(result.mode),
		visualStyle: stringValue(result.visual_style),
		canvas: stringValue(result.canvas),
		readingMode: stringValue(result.delivery_purpose),
		imageUsage: imageUsageFrom(result),
		typography: typographyFrom(result),
		palette: paletteFrom(result),
	};
	return summary;
}

export interface ConfirmFilesInput {
	resultText?: string;
	sessionText?: string;
	stage1Text?: string;
	stage2Text?: string;
	stage3Text?: string;
}

/** Derive the confirm_ui phase from disk artifacts (mirrors confirm_ui/server.py). */
export function parseConfirmState(files: ConfirmFilesInput): PptConfirmState {
	const result = parseJsonObject(files.resultText);
	const session = parseJsonObject(files.sessionText);
	const resultStage = result ? stringValue(result.stage) : undefined;
	const resultStatus = result ? stringValue(result.status) : undefined;
	const hasStages: Record<1 | 2 | 3, boolean> = {
		1: parseJsonObject(files.stage1Text) !== null,
		2: parseJsonObject(files.stage2Text) !== null,
		3: parseJsonObject(files.stage3Text) !== null,
	};
	const sessionStageNumber = (() => {
		const raw = session?.current_stage;
		const match = typeof raw === "string" ? /^stage(\d)$/.exec(raw) : null;
		return match ? (Number(match[1]) as 1 | 2 | 3) : undefined;
	})();

	if (resultStage === "final" || (result && resultStatus === "confirmed")) {
		return {
			phase: "confirmed",
			activeStage: "final",
			resultStatus,
			summary: summaryFromResult(result ?? {}),
		};
	}
	if (resultStage === "stage3") {
		return {
			phase: "awaiting-final",
			activeStage: 3,
			resultStatus,
			summary: summaryFromResult(result ?? {}),
		};
	}
	if (resultStage === "stage2") {
		return {
			phase: "awaiting-stage3",
			activeStage: 3,
			resultStatus,
			summary: summaryFromResult(result ?? {}),
		};
	}
	if (resultStage === "stage1") {
		return {
			phase: "awaiting-stage2",
			activeStage: 2,
			resultStatus,
			summary: summaryFromResult(result ?? {}),
		};
	}
	const expectedRaw = session?.expected_stage_number;
	const expectedStage =
		typeof expectedRaw === "number" && (expectedRaw === 1 || expectedRaw === 2 || expectedRaw === 3)
			? (expectedRaw as 1 | 2 | 3)
			: undefined;
	const stageFromFiles: 1 | 2 | 3 | undefined = hasStages[3] ? 3 : hasStages[2] ? 2 : hasStages[1] ? 1 : undefined;
	const activeStage = expectedStage ?? stageFromFiles;
	if (activeStage !== undefined && (hasStages[activeStage] || sessionStageNumber !== undefined)) {
		if (activeStage === 3) return { phase: "awaiting-stage3", activeStage: 3, resultStatus };
		if (activeStage === 2) return { phase: "awaiting-stage2", activeStage: 2, resultStatus };
		return { phase: "awaiting-stage1", activeStage: 1, resultStatus };
	}
	if (stageFromFiles === 3) return { phase: "awaiting-stage3", activeStage: 3, resultStatus };
	if (stageFromFiles === 2) return { phase: "awaiting-stage2", activeStage: 2, resultStatus };
	if (stageFromFiles === 1) return { phase: "awaiting-stage1", activeStage: 1, resultStatus };
	return { phase: "none", activeStage: null, resultStatus };
}

function markdownTableValue(markdown: string, key: string): string | undefined {
	const pattern = new RegExp(`^\\|\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\|\\s*(.+?)\\s*\\|\\s*$`, "im");
	const match = pattern.exec(markdown);
	return match ? stringValue(match[1]) : undefined;
}

function fieldValue(markdown: string, label: string): string | undefined {
	const pattern = new RegExp(`^[-*]\\s*\\*\\*${label}\\*\\*\\s*:\\s*(.+?)\\s*$`, "im");
	const match = pattern.exec(markdown);
	return match ? stringValue(match[1]) : undefined;
}

export interface DesignFacts {
	title?: string;
	canvas?: string;
	visualStyle?: string;
	mode?: string;
	coreMessage?: string;
	audience?: string;
	pageCount?: string;
}

/** Read the few fields the workspace view needs from design_spec.md. */
export function parseDesignSpecFacts(markdown: string | undefined): DesignFacts {
	if (!markdown) return {};
	const heading = /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim();
	const title =
		markdownTableValue(markdown, "Project Name") ??
		(heading ? heading.replace(/\s*-\s*Design Spec\s*$/i, "").trim() : undefined);
	return {
		title: title || undefined,
		canvas: markdownTableValue(markdown, "Canvas Format"),
		visualStyle: fieldValue(markdown, "Visual style") ?? fieldValue(markdown, "Visual Style"),
		mode: fieldValue(markdown, "Mode"),
		coreMessage: markdownTableValue(markdown, "Core Message / Ask / Action"),
		audience: markdownTableValue(markdown, "Target Audience"),
		pageCount: markdownTableValue(markdown, "Page Count"),
	};
}

export interface SpecLockFacts {
	canvas?: string;
	mode?: string;
	visualStyle?: string;
	coreMessage?: string;
	audience?: string;
	typography?: string;
}

/** Parse the simple `## section` / `- key: value` grammar of spec_lock.md. */
export function parseSpecLockFacts(markdown: string | undefined): SpecLockFacts {
	if (!markdown) return {};
	const sections = new Map<string, Map<string, string>>();
	let current = "";
	for (const rawLine of markdown.split(/\r?\n/)) {
		const line = rawLine.trim();
		const heading = /^##\s+(.+)$/.exec(line);
		if (heading) {
			current = heading[1]!.trim().toLowerCase();
			if (!sections.has(current)) sections.set(current, new Map());
			continue;
		}
		const pair = /^-\s+([^:]+):\s*(.+)$/.exec(line);
		if (pair && current) {
			sections.get(current)?.set(pair[1]!.trim().toLowerCase(), pair[2]!.trim());
		}
	}
	const get = (section: string, key: string): string | undefined => sections.get(section)?.get(key);
	return {
		canvas: get("canvas", "format"),
		mode: get("mode", "mode"),
		visualStyle: get("visual_style", "visual_style"),
		coreMessage: get("communication", "core_message"),
		audience: get("communication", "audience"),
		typography: get("typography", "font_family"),
	};
}

export interface StageInput {
	hasDesignSpec: boolean;
	hasSpecLock: boolean;
	confirmPhase: PptConfirmPhase;
	slideCount: number;
	exportCount: number;
}

export function deriveProjectStage(input: StageInput): PptProjectStage {
	if (input.exportCount > 0) return "exported";
	if (input.slideCount > 0) return "authoring";
	if (input.confirmPhase.startsWith("awaiting")) return "confirming";
	if (input.hasDesignSpec || input.hasSpecLock || input.confirmPhase === "confirmed") return "designing";
	return "draft";
}

export const PROJECT_STAGE_LABEL_KEYS: Record<PptProjectStage, string> = {
	draft: "stage.draft",
	confirming: "stage.confirming",
	designing: "stage.designing",
	authoring: "stage.authoring",
	exported: "stage.exported",
};

export const CONFIRM_PHASE_LABEL_KEYS: Record<PptConfirmPhase, string> = {
	none: "confirm.none",
	"awaiting-stage1": "confirm.stage1",
	"awaiting-stage2": "confirm.stage2",
	"awaiting-stage3": "confirm.stage3",
	"awaiting-final": "confirm.final",
	confirmed: "confirm.confirmed",
};
