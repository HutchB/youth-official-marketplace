import { vi } from "vitest";
import { runtime, setRuntime } from "../src/runtime";
import { t } from "./setup";

/** A host with in-memory storage and one open composer. */
export async function startHost({ file = null as string | null, draft = "", composer = true } = {}) {
	const host = {
		file,
		draft,
		notify: vi.fn(),
		openWorkspaceView: vi.fn(),
		writeFile: vi.fn(async (_path: string, text: string) => {
			host.file = text;
		}),
		readFile: vi.fn(async () => host.file),
	};
	const store = setRuntime({
		storage: { readFile: host.readFile, writeFile: host.writeFile, onDidChange: () => ({ dispose() {} }) },
		ui: { notify: host.notify, openWorkspaceView: host.openWorkspaceView },
		i18n: { t },
	} as unknown as Parameters<typeof setRuntime>[0]);
	if (composer) {
		runtime().composers.push({
			read: () => host.draft,
			replace: (text: string) => {
				host.draft = text;
			},
		} as never);
	}
	await store.load();
	return { host, store, saved: () => JSON.parse(host.file ?? "null")?.prompts };
}

export function fileWith(...prompts: { title: string; content: string; pinned?: boolean }[]): string {
	return JSON.stringify({ version: 1, prompts: prompts.map((prompt) => ({ id: prompt.title, ...prompt })) });
}
