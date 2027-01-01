export interface SavedPrompt {
	readonly id: string;
	readonly title: string;
	readonly content: string;
	readonly pinned: boolean;
}

export interface PromptInput {
	readonly title: string;
	readonly content: string;
}

const TITLE_MAX = 40;

/** Without a name, the first line that has text serves as one. */
export function titleOf({ title, content }: PromptInput): string {
	const named = title.trim();
	if (named) return named;
	const line = content.trim().split("\n", 1)[0]?.trim() ?? "";
	const characters = [...line];
	return characters.length > TITLE_MAX ? `${characters.slice(0, TITLE_MAX - 1).join("")}…` : line;
}

export function createPrompt(input: PromptInput, id: string = crypto.randomUUID()): SavedPrompt {
	return { id, title: titleOf(input), content: input.content.trim(), pinned: false };
}

/** Entries this version cannot read are dropped; a file that is not a prompt list at all is an error. */
export function parsePrompts(text: string | null): SavedPrompt[] {
	if (text === null) return [];
	const list = (JSON.parse(text) as { prompts?: unknown } | null)?.prompts;
	if (!Array.isArray(list)) throw new Error("prompts.json has no prompt list");
	return list.flatMap((entry: unknown) => {
		if (entry === null || typeof entry !== "object") return [];
		const { id, title, content, pinned } = entry as Record<string, unknown>;
		if (typeof id !== "string" || typeof title !== "string" || typeof content !== "string") return [];
		return [{ id, title, content, pinned: pinned === true }];
	});
}

export function serializePrompts(prompts: readonly SavedPrompt[]): string {
	return `${JSON.stringify({ version: 1, prompts }, null, 2)}\n`;
}

/** Every word has to appear, in the name or the text. Pinned prompts come first, then the newest. */
export function findPrompts(prompts: readonly SavedPrompt[], query: string): SavedPrompt[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const found = prompts.filter((prompt) => {
		const text = `${prompt.title}\n${prompt.content}`.toLowerCase();
		return words.every((word) => text.includes(word));
	});
	return [...found.filter((prompt) => prompt.pinned), ...found.filter((prompt) => !prompt.pinned)];
}

/** What the user already typed stays; the prompt goes below it. */
export function appendToDraft(draft: string, content: string): string {
	const typed = draft.trimEnd();
	return typed ? `${typed}\n\n${content}` : content;
}
