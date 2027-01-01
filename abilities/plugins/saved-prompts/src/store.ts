import type { Disposable, PluginStorageApi } from "@vetta-org/plugin-sdk";
import { useSyncExternalStore } from "react";
import { createPrompt, type PromptInput, parsePrompts, type SavedPrompt, serializePrompts, titleOf } from "./prompts";
import { runtime } from "./runtime";

const PATH = "prompts.json";

export interface PromptState {
	readonly status: "loading" | "ready" | "failed";
	readonly prompts: readonly SavedPrompt[];
}

/** One list for every surface. Changes show at once and are written in order; a failed write brings back what is on disk. */
export class PromptStore {
	private state: PromptState = { status: "loading", prompts: [] };
	private readonly listeners = new Set<() => void>();
	private writes: Promise<void> = Promise.resolve();
	private pending = 0;

	constructor(
		private readonly storage: PluginStorageApi,
		private readonly onSaveFailed: (error: unknown) => void,
	) {}

	readonly getState = (): PromptState => this.state;

	readonly subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	};

	/** Follows changes made in another window. */
	watch(): Disposable {
		return this.storage.onDidChange(({ changedPaths }) => {
			if (this.pending === 0 && changedPaths.includes(PATH)) void this.load();
		});
	}

	readonly load = async (): Promise<void> => {
		try {
			const text = await this.storage.readFile(PATH, "utf8");
			// A change made while reading is newer than what was read.
			if (this.pending === 0) this.set({ status: "ready", prompts: parsePrompts(text) });
		} catch (error) {
			console.error("[saved-prompts] could not read prompts.json", error);
			this.set({ status: "failed", prompts: [] });
		}
	};

	add(input: PromptInput): SavedPrompt {
		const prompt = createPrompt(input);
		this.change((prompts) => [prompt, ...prompts]);
		return prompt;
	}

	edit(id: string, input: PromptInput): void {
		this.replace(id, (prompt) => ({ ...prompt, title: titleOf(input), content: input.content.trim() }));
	}

	setPinned(id: string, pinned: boolean): void {
		this.replace(id, (prompt) => ({ ...prompt, pinned }));
	}

	remove(id: string): void {
		this.change((prompts) => prompts.filter((prompt) => prompt.id !== id));
	}

	private replace(id: string, update: (prompt: SavedPrompt) => SavedPrompt): void {
		this.change((prompts) => prompts.map((prompt) => (prompt.id === id ? update(prompt) : prompt)));
	}

	private change(update: (prompts: readonly SavedPrompt[]) => readonly SavedPrompt[]): void {
		// Writing over a list that could not be read would lose it.
		if (this.state.status !== "ready") return;
		const prompts = update(this.state.prompts);
		this.set({ status: "ready", prompts });
		this.pending += 1;
		this.writes = this.writes.then(async () => {
			let failed = false;
			try {
				await this.storage.writeFile(PATH, serializePrompts(prompts), "utf8");
			} catch (error) {
				failed = true;
				this.onSaveFailed(error);
			}
			this.pending -= 1;
			if (failed && this.pending === 0) await this.load();
		});
	}

	private set(state: PromptState): void {
		this.state = state;
		for (const listener of this.listeners) listener();
	}
}

export function usePrompts(): PromptState {
	const { store } = runtime();
	return useSyncExternalStore(store.subscribe, store.getState);
}
