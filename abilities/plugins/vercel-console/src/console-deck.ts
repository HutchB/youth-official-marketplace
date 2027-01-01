import type { PluginContext, PluginWorkspaceViewHeader } from "@vetta-org/plugin-sdk";
import { WORKSPACE_VIEW_ID, type WorkspaceTab } from "./constants";
import { FolderBook } from "./domain/folder-book";
import { OperationGate } from "./domain/operation-gate";
import { VercelClient } from "./domain/vercel-client";
import { VercelStore } from "./domain/vercel-store";

export interface WorkspaceParams {
	tab?: WorkspaceTab;
	/** Team id; set when a page is opened from a folder that belongs to another team. */
	team?: string;
	/** Project id. */
	project?: string;
	/** Deployment id. */
	deployment?: string;
	section?: string;
	operation?: string;
}

/**
 * Everything one activation of the plugin owns. Components receive it as a prop, so a reload never
 * leaves a page holding the previous activation's state.
 */
export class ConsoleDeck {
	readonly client: VercelClient;
	readonly store: VercelStore;
	readonly folders: FolderBook;
	readonly gate: OperationGate;
	private loading: Promise<void> | null = null;

	constructor(readonly ctx: PluginContext) {
		const onStorageError = (error: unknown): void => this.reportError("error.storage", error);
		this.client = new VercelClient(ctx.command, ctx.cliProviders);
		this.store = new VercelStore(this.client, ctx.storage, onStorageError);
		this.folders = new FolderBook(ctx.fs, ctx.storage, onStorageError);
		this.gate = new OperationGate(this.client, this.folders, ctx.storage, onStorageError, () => this.store.touch());
	}

	/** Saved settings and history. Does not run the CLI. */
	get ready(): Promise<void> {
		this.loading ??= Promise.allSettled([this.store.load(), this.folders.load(), this.gate.load()]).then((results) => {
			for (const result of results) if (result.status === "rejected") this.reportError("error.start", result.reason);
		});
		return this.loading;
	}

	dispose(): void {
		this.gate.dispose();
	}

	t(key: string, params?: Record<string, string | number>): string {
		return this.ctx.i18n.t(key, params);
	}

	/** Go to a page. The address is the state, so back and forward work. */
	open(params: WorkspaceParams): void {
		const entries = Object.entries(params).filter(
			(entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== "",
		);
		this.ctx.ui.openWorkspaceView(WORKSPACE_VIEW_ID, { params: Object.fromEntries(entries) });
	}

	setHeader(header: PluginWorkspaceViewHeader | null): void {
		this.ctx.ui.setWorkspaceViewHeader(WORKSPACE_VIEW_ID, header);
	}

	reportError(key: string, error: unknown): void {
		this.ctx.ui.notify({ message: this.t(key), error });
	}

	openExternal(url: string): void {
		void this.ctx.ui.openExternal(url).catch((error: unknown) => this.reportError("error.openLink", error));
	}

	/**
	 * Start a conversation in the project's folder with this request, so the user watches the agent work.
	 * Asks for the folder when we have not seen it yet.
	 */
	async handToAgent(projectId: string, prompt: string): Promise<void> {
		try {
			let folder = await this.folders.folderOf(projectId);
			if (!folder) {
				const grant = await this.ctx.fs.pickDirectory({ access: "read" });
				if (!grant) return;
				folder = grant.path;
			}
			await this.ctx.conversation.createSession(folder);
			const result = await this.ctx.conversation.sendPrompt(prompt);
			if (result.status === "failed") throw new Error(result.error?.message ?? "sendPrompt failed");
		} catch (error) {
			this.reportError("error.handoff", error);
		}
	}
}
