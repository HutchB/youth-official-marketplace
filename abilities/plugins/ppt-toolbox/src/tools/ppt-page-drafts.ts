import {
	removePageDraft,
	updatePageDraft,
	type PageDraft,
	type PageDraftPlacement,
} from "../domain/page-draft";
import { placementLabel } from "../domain/edit-request";
import { fileNameOf, joinPath } from "../domain/files";
import type { PptProjectInfo } from "../domain/project";
import { getPptToolboxRuntime } from "../runtime";
import { PPT_TOOL_SCOPE_USE, failPptTool, requirePptToolCwd, resolveProjectForTool } from "./tool-context";

export type PptPageDraftsOperation = "list" | "claim" | "complete" | "fail";

export interface PptPageDraftsInput {
	/** Project name, folder, relative path or absolute path. Omit for the most recently updated project. */
	project?: string;
	/** list (default) reads pending drafts; the others advance one draft. */
	operation?: PptPageDraftsOperation;
	/** Draft id, required for claim / complete / fail. */
	id?: string;
	/** complete only: slide file name (or path) the AI wrote for this draft. */
	file?: string;
	/** fail only: short reason shown in the workspace view. */
	error?: string;
}

function describeDraft(draft: PageDraft, project: PptProjectInfo, endLabel: string): Record<string, unknown> {
	const placement = placementLabel(
		draft.placement as PageDraftPlacement,
		project.slides,
		project.drafts,
		endLabel,
	);
	return {
		id: draft.id,
		kind: draft.kind,
		brief: draft.brief,
		status: draft.status,
		...(draft.error ? { error: draft.error } : {}),
		placement: draft.placement,
		placementLabel: placement,
		createdAt: draft.createdAt,
		updatedAt: draft.updatedAt,
	};
}

export function createPptPageDraftsTool() {
	return {
		id: "ppt_page_drafts",
		name: "ppt_page_drafts",
		label: "PPT page drafts",
		description:
			"Read and advance planned pages requested from the PPT workspace view. A draft is a page the user asked for before any SVG exists; it lives in <project>/.ppt-toolbox/page-drafts.json. Call list first, then claim a draft. Write the page SVG to <project>/.ppt-toolbox/incoming/<id>.svg, the outline body to <project>/.ppt-toolbox/incoming/<id>.outline.md and optional notes to <project>/.ppt-toolbox/incoming/<id>.notes.md, then run ppt-master's apply_page_draft.py once with --draft-id, --file, --type, --title, --outline-file and --notes-file: that script atomically inserts the design_spec §IX block and notes section, renumbers pages, updates Page Count, migrates notes, and removes the draft. Call complete with the final slide file name only if the draft still exists. Use fail with a short reason when the page cannot be produced; the user sees it and can retry or abandon it.",
		scope_use: PPT_TOOL_SCOPE_USE,
		parameters: {
			type: "object",
			properties: {
				project: {
					type: "string",
					description: "Project name, folder, relative path or absolute path. Defaults to the most recently updated project.",
				},
				operation: {
					type: "string",
					enum: ["list", "claim", "complete", "fail"],
					description: "list (default) shows pending drafts; claim marks one working; complete/fail update its status.",
				},
				id: { type: "string", description: "Draft id, required unless operation is list." },
				file: {
					type: "string",
					description: "complete only: the slide file the draft became (name or project-relative path). Must exist in the slide directory.",
				},
				error: { type: "string", description: "fail only: short reason shown in the workspace view." },
			},
			additionalProperties: false,
		},
		handler: async ({
			session,
			trigger,
		}: {
			session: { cwd?: string | null };
			trigger: { input: PptPageDraftsInput };
		}) => {
			const cwd = requirePptToolCwd(session);
			const project = await resolveProjectForTool(cwd, trigger.input?.project);
			const operation: PptPageDraftsOperation = trigger.input?.operation ?? "list";
			const runtime = getPptToolboxRuntime();
			if (!runtime) failPptTool("PPT Toolkit runtime is not ready.");
			const fs = runtime.fs;
			const endLabel = runtime.t("placement.end");

			if (operation === "list") {
				return {
					ok: true as const,
					project: { name: project.name, title: project.title, root: project.root },
					slideDir: project.slideDir,
					slideCount: project.slides.length,
					slides: project.slides.map((slide) => ({ number: slide.number, name: slide.name, title: slide.title })),
					drafts: project.drafts.map((draft) => describeDraft(draft, project, endLabel)),
					materializePending: project.materializePending,
					exportStale: project.exportStale,
				};
			}

			const id = trigger.input?.id?.trim();
			if (!id) failPptTool("A draft id is required for claim / complete / fail.");
			const current = project.drafts.find((draft) => draft.id === id);
			if (!current) failPptTool(`No pending page draft "${id}" in project "${project.name}".`);

			if (operation === "claim") {
				const updated = await updatePageDraft(fs, project.root, id, { status: "working", error: null });
				return { ok: true as const, draft: updated ? describeDraft(updated, project, endLabel) : null };
			}
			if (operation === "fail") {
				const reason = trigger.input?.error?.trim() || "The page could not be produced.";
				const updated = await updatePageDraft(fs, project.root, id, { status: "failed", error: reason });
				return { ok: true as const, draft: updated ? describeDraft(updated, project, endLabel) : null };
			}

			const file = trigger.input?.file?.trim();
			if (!file) failPptTool("complete requires the slide file name the draft became.");
			const slideDir = project.slideDir ?? "svg_output";
			const name = fileNameOf(file);
			const slidePath = joinPath(project.root, slideDir, name);
			try {
				await fs.stat(slidePath);
			} catch {
				failPptTool(`Slide file "${slideDir}/${name}" does not exist. Write the SVG and renumber it before completing the draft.`);
			}
			await removePageDraft(fs, project.root, id);
			return { ok: true as const, completed: id, file: `${slideDir}/${name}` };
		},
	};
}
