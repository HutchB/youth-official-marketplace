import type { PluginFsApi } from "@vetta-org/plugin-sdk";
import { z } from "zod";

/** What `vercel link` wrote about a folder. */
export interface ProjectLink {
	projectId: string;
	/** Team id, or the user id for an account without teams. */
	ownerId: string;
	/** Folder that holds `.vercel`; deployments are uploaded from here. */
	directory: string;
}

type LinkFiles = Pick<PluginFsApi, "stat" | "readFile">;

const MAX_LEVELS = 8;
const ID = /^[A-Za-z0-9_-]+$/u;
const projectFile = z.object({ projectId: z.string().regex(ID), orgId: z.string().regex(ID) });
const repositoryFile = z.object({
	orgId: z.string().regex(ID).optional(),
	projects: z.array(
		z.object({ id: z.string().regex(ID), directory: z.string(), orgId: z.string().regex(ID).optional() }),
	),
});

const slashes = (path: string): string => path.replaceAll("\\", "/").replace(/\/+$/u, "");

async function readJson(files: LinkFiles, path: string): Promise<unknown> {
	try {
		if (!(await files.stat(path))) return null;
		const { content, encoding } = await files.readFile(path);
		return encoding === "utf8" ? (JSON.parse(content) as unknown) : null;
	} catch {
		// Folders above the project are outside what Youth lets a plugin read. Not linked, as far as we can tell.
		return null;
	}
}

/** The Vercel project a folder belongs to, looking upwards like the CLI does. */
export async function findProjectLink(files: LinkFiles, folder: string): Promise<ProjectLink | null> {
	// The CLI runs on this computer; it cannot upload a folder that lives on another one.
	if (/^[a-z][a-z0-9+.-]+:\/\//iu.test(folder)) return null;
	const start = slashes(folder);
	let directory = start;
	for (let level = 0; level < MAX_LEVELS && directory; level += 1) {
		const project = projectFile.safeParse(await readJson(files, `${directory}/.vercel/project.json`));
		if (project.success) return { projectId: project.data.projectId, ownerId: project.data.orgId, directory };

		const repository = repositoryFile.safeParse(await readJson(files, `${directory}/.vercel/repo.json`));
		if (repository.success) {
			const inside = start.slice(directory.length + 1);
			const match = repository.data.projects
				.map((entry) => ({ ...entry, directory: slashes(entry.directory).replace(/^\.\/?/u, "") }))
				.filter((entry) => !entry.directory || inside === entry.directory || inside.startsWith(`${entry.directory}/`))
				.sort((a, b) => b.directory.length - a.directory.length)[0];
			const ownerId = match?.orgId ?? repository.data.orgId;
			return match && ownerId ? { projectId: match.id, ownerId, directory } : null;
		}
		const parent = directory.lastIndexOf("/");
		if (parent <= 0) return null;
		directory = directory.slice(0, parent);
	}
	return null;
}
