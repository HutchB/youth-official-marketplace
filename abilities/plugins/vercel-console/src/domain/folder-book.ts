import type { PluginFsApi } from "@vetta-org/plugin-sdk";
import { z } from "zod";
import { Observable } from "../shared/state/observable";
import { findProjectLink, type ProjectLink } from "./project-link";
import { SerialFile, type TextStorage } from "./serial-file";

const FRESH_MS = 30_000;

/** Which Vercel project each folder belongs to, and where each project was last seen on this computer. */
export class FolderBook {
	/** Undefined while a folder is still being checked. */
	readonly links = new Observable<ReadonlyMap<string, ProjectLink | null>>(new Map());
	private readonly checkedAt = new Map<string, number>();
	private readonly checks = new Map<string, Promise<ProjectLink | null>>();
	private readonly file: SerialFile;
	private folders: Record<string, string> = {};
	private loading: Promise<void> | null = null;

	constructor(
		private readonly files: Pick<PluginFsApi, "stat" | "readFile">,
		storage: TextStorage,
		onStorageError: (error: unknown) => void,
	) {
		this.file = new SerialFile(storage, "folders.json", onStorageError);
	}

	load(): Promise<void> {
		this.loading ??= this.file.read().then((value) => {
			const parsed = z.record(z.string(), z.string()).safeParse(value ?? {});
			if (parsed.success) this.folders = { ...parsed.data, ...this.folders };
		});
		return this.loading;
	}

	/** Read the link files again unless they were just read. */
	check(folder: string, force = false): Promise<ProjectLink | null> {
		const running = this.checks.get(folder);
		if (running) return running;
		const known = this.links.get().get(folder);
		if (!force && known !== undefined && Date.now() - (this.checkedAt.get(folder) ?? 0) < FRESH_MS)
			return Promise.resolve(known);
		const check = findProjectLink(this.files, folder)
			.then((link) => {
				this.checkedAt.set(folder, Date.now());
				const before = this.links.get().get(folder);
				if (before === undefined || before?.projectId !== link?.projectId || before?.directory !== link?.directory)
					this.links.update((links) => new Map(links).set(folder, link));
				if (link && this.folders[link.projectId] !== link.directory) {
					this.folders = { ...this.folders, [link.projectId]: link.directory };
					void this.load()
						.catch(() => {})
						.then(() => this.file.write(this.folders));
				}
				return link;
			})
			.finally(() => this.checks.delete(folder));
		this.checks.set(folder, check);
		return check;
	}

	/** Where this project's code is, if that folder is still linked to it. */
	async folderOf(projectId: string): Promise<string | null> {
		await this.load().catch(() => {});
		const folder = this.folders[projectId];
		if (!folder) return null;
		return (await this.check(folder, true))?.projectId === projectId ? folder : null;
	}
}
