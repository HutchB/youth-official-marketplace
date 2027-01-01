import { appendToDraft, type SavedPrompt } from "./prompts";
import { LIBRARY_VIEW_ID, runtime } from "./runtime";

export async function copyPrompt(prompt: SavedPrompt, message = "notify.copied"): Promise<void> {
	const { ui, i18n } = runtime();
	try {
		await navigator.clipboard.writeText(prompt.content);
		ui.notify({ message: i18n.t(message), variant: "success", durationMs: 2_000 });
	} catch (error) {
		ui.notify({ message: i18n.t("notify.copyFailed"), error });
	}
}

/** Adds the prompt below what is typed and leaves sending to the user. */
export function insertPrompt(prompt: SavedPrompt): void {
	const draft = runtime().composers.at(-1);
	if (draft) draft.replace(appendToDraft(draft.read(), prompt.content));
	else void copyPrompt(prompt, "notify.copiedNoComposer");
}

export function readDraft(): string {
	return runtime().composers.at(-1)?.read().trim() ?? "";
}

export function saveDraft(content: string): void {
	const { store, ui, i18n } = runtime();
	const existing = store.getState().prompts.find((prompt) => prompt.content === content.trim());
	const { title } = existing ?? store.add({ title: "", content });
	ui.notify({
		message: i18n.t(existing ? "notify.duplicate" : "notify.savedDraft", { title }),
		variant: existing ? "info" : "success",
		durationMs: 3_000,
	});
}

export function openLibrary(params?: { new: "1" } | { edit: string }): void {
	runtime().ui.openWorkspaceView(LIBRARY_VIEW_ID, params ? { params } : undefined);
}
