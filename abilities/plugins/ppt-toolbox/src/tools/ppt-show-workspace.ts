import {
	announcePptToolboxRefresh,
	focusPptToolboxProject,
} from "../shared/events/ppt-toolbox-refresh";
import { getPptToolboxRuntime } from "../runtime";
import { PPT_TOOL_SCOPE_USE, failPptTool, resolveProjectForTool, requirePptToolCwd } from "./tool-context";

export interface PptShowWorkspaceInput {
	/** Project name, folder, relative path or absolute path. Defaults to the most recently updated project. */
	project?: string;
}

export function createPptShowWorkspaceTool() {
	return {
		id: "ppt_show_workspace",
		name: "ppt_show_workspace",
		label: "Show PPT in workspace view",
		description:
			"Open the PPT Toolkit workspace view and focus a PPT Master project so the user sees its stage, confirmation choices, slides and exports. Call after creating a project, after the browser confirmation completes, and after generating or exporting slides.",
		scope_use: PPT_TOOL_SCOPE_USE,
		parameters: {
			type: "object",
			properties: {
				project: {
					type: "string",
					description: "Project name, folder, relative path or absolute path. Defaults to the most recently updated project.",
				},
			},
			additionalProperties: false,
		},
		handler: async ({ session, trigger }: { session: { cwd?: string | null }; trigger: { input: PptShowWorkspaceInput } }) => {
			const runtime = getPptToolboxRuntime();
			if (!runtime) failPptTool("PPT Toolkit runtime is not ready.");
			const cwd = requirePptToolCwd(session);
			const project = await resolveProjectForTool(cwd, trigger.input?.project);
			runtime.openWorkspaceView();
			focusPptToolboxProject(project.root);
			announcePptToolboxRefresh("focus");
			return {
				ok: true as const,
				project: { name: project.name, relPath: project.relPath, stage: project.stage },
				viewId: "deckboard",
				message: `Opened the PPT Toolkit workspace view on "${project.title || project.name}".`,
			};
		},
	};
}
