import type { ConversationScenario } from "@vetta-org/plugin-sdk";
import { getPptToolboxRuntime } from "../runtime";
import { listPptProjects } from "../domain/project-scan";
import type { PptProjectInfo } from "../domain/project";

/** Conversations where the PPT Master workflow makes sense. */
export const PPT_TOOL_SCOPE_USE: readonly ConversationScenario[] = ["conversation", "project", "cli"];

export function requirePptToolCwd(session: { cwd?: string | null }): string {
	const cwd = session.cwd?.trim();
	if (!cwd) throw new Error("The current conversation has no working directory.");
	return cwd;
}

export function failPptTool(message: string, cause?: unknown): never {
	const runtime = getPptToolboxRuntime();
	runtime?.notify({
		message,
		variant: "error",
		...(cause !== undefined ? { error: cause } : {}),
	});
	throw new Error(message);
}

/** Match a project by absolute path, relative path, directory name, or title. */
export function findProjectForTool(projects: PptProjectInfo[], query: string | undefined): PptProjectInfo | undefined {
	const needle = query?.trim().replace(/\\/g, "/").replace(/\/+$/, "") ?? "";
	if (!needle) return undefined;
	return projects.find(
		(project) =>
			project.root === needle ||
			project.root.endsWith(`/${needle}`) ||
			project.relPath === needle ||
			project.relPath.endsWith(`/${needle}`) ||
			project.name === needle ||
			project.title === needle,
	);
}

export async function listProjectsForTool(cwd: string): Promise<PptProjectInfo[]> {
	const runtime = getPptToolboxRuntime();
	if (!runtime) failPptTool("PPT Toolkit runtime is not ready.");
	return listPptProjects(runtime.fs, cwd);
}

/**
 * Resolve the project a tool call refers to. Without a query, the most recently
 * updated project wins; a query that matches nothing is a hard error.
 */
export async function resolveProjectForTool(cwd: string, query?: string): Promise<PptProjectInfo> {
	const projects = await listProjectsForTool(cwd);
	const trimmed = query?.trim();
	if (trimmed) {
		const match = findProjectForTool(projects, trimmed);
		if (!match) failPptTool(`No PPT Master project matches "${trimmed}" in the current workspace.`);
		return match;
	}
	if (projects.length === 0) {
		failPptTool("No PPT Master project found in the current workspace. Create one first.");
	}
	return projects[0]!;
}
