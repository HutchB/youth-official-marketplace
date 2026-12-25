/**
 * Edit requests: one intent shape behind the three AI scopes.
 *
 * The workspace never edits slides itself; it composes a request and hands it
 * to the conversation AI. New pages additionally carry the draft id created
 * before sending, so the AI and the view share the same record (ADR 0002).
 */
import type { SlideSelection } from "../features/ppt-toolbox/types";
import type { PageDraftPlacement } from "./page-draft";

export type EditScope = "region" | "page" | "new-page";

export interface EditRequest {
	scope: EditScope;
	projectTitle: string;
	slide?: { number: number; name: string };
	selection?: SlideSelection;
	brief?: string;
	draftId?: string;
	placementLabel?: string;
}

export interface EditRequestStrings {
	prefix: (request: EditRequest) => string;
	selectionRegion?: (values: { x: number; y: number; w: number; h: number }) => string;
	defaultBrief: (scope: EditScope) => string;
	placement?: (label: string) => string;
}

/** Compose the prompt sent to the conversation AI. Empty string means the request is not ready. */
export function composeEditRequest(request: EditRequest, strings: EditRequestStrings): string {
	if (request.scope === "region" && !request.selection && !request.brief?.trim()) return "";
	if (request.scope === "new-page" && !request.brief?.trim()) return "";
	const parts: string[] = [strings.prefix(request)];
	if (request.scope === "region" && request.selection) {
		parts.push(
			strings.selectionRegion?.({
				x: Math.round(request.selection.x * 100),
				y: Math.round(request.selection.y * 100),
				w: Math.round(request.selection.w * 100),
				h: Math.round(request.selection.h * 100),
			}) ?? "",
		);
	}
	if (request.scope === "new-page" && request.placementLabel && strings.placement) {
		parts.push(strings.placement(request.placementLabel));
	}
	const body = request.brief?.trim() || strings.defaultBrief(request.scope);
	return `${parts.filter(Boolean).join("\n")}\n${body} · ${request.projectTitle}`;
}

/** Readable placement label, e.g. "after 04 · 模型与智能体的区别" or "at the end". */
export function placementLabel(
	placement: PageDraftPlacement,
	slides: Array<{ name: string; number: number; title: string }>,
	drafts: Array<{ id: string; brief: string }>,
	endLabel: string,
): string {
	if (placement.type === "end") return endLabel;
	if (placement.type === "after-draft") {
		const draft = drafts.find((item) => item.id === placement.draftId);
		return draft ? `“${draft.brief.slice(0, 24)}”` : endLabel;
	}
	const slide = slides.find((item) => item.name === placement.page);
	return slide ? `${String(slide.number).padStart(2, "0")} · ${slide.title}` : endLabel;
}
