/**
 * Runtime bridge captured at plugin activation.
 *
 * Workspace views and React components do not receive the plugin context, so
 * the things they need (filesystem, notify, workspace view controls) live here.
 */
import type { PluginFsApi, PluginNotifyOptions } from "@vetta-org/plugin-sdk";
import type { Translate } from "./features/ppt-toolbox/types";

export const PPT_TOOLBOX_VIEW_ID = "deckboard";

export interface PptToolboxRuntime {
	readonly fs: PluginFsApi;
	readonly locale: string;
	t: Translate;
	notify(options: PluginNotifyOptions): void;
	openWorkspaceView(): void;
	previewFile(path: string): void;
	/** Optional: send a revision prompt into the host conversation so the PPT can be edited again. */
	sendPrompt?(text: string, cwd?: string): Promise<{ ok: boolean; error?: string }>;
}

let activeRuntime: PptToolboxRuntime | undefined;

export function setPptToolboxRuntime(runtime: PptToolboxRuntime): void {
	activeRuntime = runtime;
}

export function getPptToolboxRuntime(): PptToolboxRuntime | undefined {
	return activeRuntime;
}

/** Clear only when the runtime being disposed is still the active one. */
export function clearPptToolboxRuntime(runtime: PptToolboxRuntime): void {
	if (activeRuntime === runtime) activeRuntime = undefined;
}
