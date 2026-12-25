import type { PageDraftKind, PageDraftStatus } from "../../domain/page-draft";

export type Translate = (key: string, values?: Record<string, string | number>) => string;

export interface SlideSelection {
	/** Normalised 0..1 coordinates relative to the rendered slide. */
	x: number;
	y: number;
	w: number;
	h: number;
}

export function slideAspectRatio(aspectRatio?: number): number {
	return aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 16 / 9;
}

/** Pixel box of a slide, normalised to a 1280-wide canvas. */
export function slidePixelBox(aspectRatio?: number): { w: number; h: number } {
	const ratio = slideAspectRatio(aspectRatio);
	return { w: 1280, h: Math.round(1280 / ratio) };
}

export function selectionPixels(selection: SlideSelection, aspectRatio?: number): { x: number; y: number; w: number; h: number } {
	const box = slidePixelBox(aspectRatio);
	return {
		x: Math.round(selection.x * box.w),
		y: Math.round(selection.y * box.h),
		w: Math.round(selection.w * box.w),
		h: Math.round(selection.h * box.h),
	};
}

export function padSlideNumber(value: number, total: number): string {
	const width = Math.max(2, String(total).length);
	return String(value).padStart(width, "0");
}

export type AiMode = "page" | "selection" | "new" | null;

export const ZOOM_MIN = 60;
export const ZOOM_MAX = 140;
export const ZOOM_STEP = 10;
export const ZOOM_FIT = 100;

export const DRAFT_KIND_KEY: Record<PageDraftKind, string> = {
	section: "ai.chipKind.section",
	compare: "ai.chipKind.compare",
	steps: "ai.chipKind.steps",
	data: "ai.chipKind.data",
	summary: "ai.chipKind.summary",
};

export const DRAFT_STATUS_ICON: Record<PageDraftStatus, string> = {
	requested: "icon-[lucide--clock]",
	working: "icon-[lucide--loader-circle] animate-spin",
	failed: "icon-[lucide--triangle-alert]",
};

export const DRAFT_STATUS_TONE: Record<PageDraftStatus, string> = {
	requested: "text-muted",
	working: "text-primary",
	failed: "text-danger",
};
