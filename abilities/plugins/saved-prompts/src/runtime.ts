import type { PluginComposerDraftApi, PluginI18nApi, PluginStorageApi, PluginUiApi } from "@vetta-org/plugin-sdk";
import { PromptStore } from "./store";

export const LIBRARY_VIEW_ID = "library";

interface Runtime {
	readonly store: PromptStore;
	readonly ui: PluginUiApi;
	readonly i18n: PluginI18nApi;
	/** Composers on screen, the latest last. Their draft is the only way to add text without losing what is typed. */
	readonly composers: PluginComposerDraftApi[];
}

// Module Federation may evaluate this module more than once, so the shared state lives on globalThis.
const KEY = "__vettaSavedPrompts__";

export function setRuntime(ctx: { storage: PluginStorageApi; ui: PluginUiApi; i18n: PluginI18nApi }): PromptStore {
	const store = new PromptStore(ctx.storage, (error) =>
		ctx.ui.notify({ message: ctx.i18n.t("notify.saveFailed"), error }),
	);
	(globalThis as Record<string, unknown>)[KEY] = { store, ui: ctx.ui, i18n: ctx.i18n, composers: [] } satisfies Runtime;
	return store;
}

export function runtime(): Runtime {
	const value = (globalThis as Record<string, unknown>)[KEY];
	if (!value) throw new Error("Saved Prompts is not active");
	return value as Runtime;
}
