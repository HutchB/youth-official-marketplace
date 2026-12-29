import { PPT_TOOL_SCOPE_USE, findProjectForTool, listProjectsForTool, requirePptToolCwd } from "./tool-context";

export interface PptProjectStatusInput {
	/** Project name, folder, relative path or absolute path. Omit for the most recently updated project. */
	project?: string;
	/** Include every project in the workspace instead of a single detail view. */
	all?: boolean;
}

export function createPptProjectStatusTool() {
	return {
		id: "ppt_project_status",
		name: "ppt_project_status",
		label: "PPT project status",
		description:
			"Inspect PPT Master projects in the current workspace: stage (brief/confirming/designing/authoring/exported), design/confirmation summary, running browser service URLs, slide list, pending page drafts, unexported-change and unfinished-renumber flags, and exported PPTX files. Call after creating or changing a PPT project, or before starting the opt-in confirm/preview browser service, so you know exactly what exists.",
		scope_use: PPT_TOOL_SCOPE_USE,
		parameters: {
			type: "object",
			properties: {
				project: {
					type: "string",
					description: "Project name, folder, relative path or absolute path. Defaults to the most recently updated project.",
				},
				all: {
					type: "boolean",
					description: "Return the list of all projects with their stage and service URLs.",
				},
			},
			additionalProperties: false,
		},
		handler: async ({ session, trigger }: { session: { cwd?: string | null }; trigger: { input: PptProjectStatusInput } }) => {
			const cwd = requirePptToolCwd(session);
			const projects = await listProjectsForTool(cwd);
			if (trigger.input?.all) {
				return {
					ok: true as const,
					cwd,
					projects: projects.map((project) => ({
						project: project.name,
						root: project.root,
						relPath: project.relPath,
						title: project.title,
						stage: project.stage,
						confirm: project.confirm,
						services: project.services,
						slideCount: project.slides.length,
						draftCount: project.drafts.length,
						exportStale: project.exportStale,
						materializePending: project.materializePending,
						exportCount: project.exports.length,
					})),
				};
			}
			const query = trigger.input?.project?.trim();
			const project = query ? findProjectForTool(projects, query) : projects[0];
			if (!project) {
				return {
					ok: false as const,
					error: query
						? `No PPT Master project matches "${query}" in the current workspace.`
						: "No PPT Master project found in the current workspace. Create one first.",
					projects: projects.map((item) => ({ project: item.name, relPath: item.relPath, stage: item.stage })),
				};
			}
			return {
				ok: true as const,
				cwd,
				project: {
					name: project.name,
					title: project.title,
					root: project.root,
					relPath: project.relPath,
					stage: project.stage,
					confirm: project.confirm,
					services: project.services,
					canvas: project.canvas,
					visualStyle: project.visualStyle,
					mode: project.mode,
					hasDesignSpec: project.hasDesignSpec,
					hasSpecLock: project.hasSpecLock,
					slideDir: project.slideDir,
					slides: project.slides,
					drafts: project.drafts,
					exportStale: project.exportStale,
					materializePending: project.materializePending,
					exports: project.exports,
					updatedAt: project.updatedAt,
				},
				otherProjects: projects
					.filter((item) => item.root !== project.root)
					.map((item) => ({ project: item.name, relPath: item.relPath, stage: item.stage })),
			};
		},
	};
}
