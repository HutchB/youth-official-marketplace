import { type PluginHeaderActionPopoverProps, useTranslation } from "@vetta-org/plugin-sdk";
import { Button, cn } from "@vetta-org/ui";
import { type KeyboardEvent, type ReactElement, useEffect, useId, useMemo, useRef, useState } from "react";
import { insertPrompt, openLibrary, readDraft, saveDraft } from "./actions";
import { LoadFailed, PinMark, SearchField } from "./parts";
import { findPrompts, type SavedPrompt } from "./prompts";
import { usePrompts } from "./store";

/** Opened from the composer: type to narrow, Enter to insert. */
export function PromptPicker({ close }: PluginHeaderActionPopoverProps): ReactElement {
	const { t } = useTranslation();
	const { status, prompts } = usePrompts();
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(0);
	const [draft] = useState(readDraft);
	const found = useMemo(() => findPrompts(prompts, query), [prompts, query]);
	const current = Math.min(active, found.length - 1);
	const listId = useId();
	const list = useRef<HTMLDivElement>(null);

	useEffect(() => {
		list.current?.children[current]?.scrollIntoView?.({ block: "nearest" });
	}, [current]);

	const choose = (prompt: SavedPrompt): void => {
		insertPrompt(prompt);
		close();
	};
	const onKeyDown = (event: KeyboardEvent): void => {
		// Enter also confirms a word in an input method.
		if (event.nativeEvent.isComposing || found.length === 0) return;
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			const step = event.key === "ArrowDown" ? 1 : -1;
			setActive((current + step + found.length) % found.length);
		} else if (event.key === "Enter") {
			event.preventDefault();
			const prompt = found[current];
			if (prompt) choose(prompt);
		}
	};

	return (
		<div className="flex min-w-0 flex-col gap-2">
			{status === "failed" ? (
				<LoadFailed />
			) : prompts.length === 0 ? (
				<div className="flex flex-col items-center gap-1 px-4 pt-6 pb-4 text-center">
					<p className="text-[13px] font-medium text-foreground">{t("empty.title")}</p>
					<p className="text-[12px] leading-relaxed text-muted-foreground">{t("empty.hint")}</p>
				</div>
			) : (
				<>
					<SearchField
						autoFocus
						role="combobox"
						aria-expanded
						aria-controls={listId}
						aria-activedescendant={found[current] ? `${listId}-${current}` : undefined}
						value={query}
						onChange={(event) => {
							setQuery(event.target.value);
							setActive(0);
						}}
						onKeyDown={onKeyDown}
					/>
					<div
						ref={list}
						id={listId}
						role="listbox"
						aria-label={t("plugin.name")}
						className="-mx-1 max-h-72 overflow-y-auto"
					>
						{found.map((prompt, index) => (
							// biome-ignore lint/a11y/useKeyWithClickEvents: the search field keeps focus and handles the keys.
							<div
								key={prompt.id}
								id={`${listId}-${index}`}
								role="option"
								aria-selected={index === current}
								tabIndex={-1}
								onPointerMove={() => setActive(index)}
								onClick={() => choose(prompt)}
								className={cn(
									"flex cursor-default flex-col gap-0.5 rounded-lg px-3 py-2",
									index === current && "bg-foreground/[0.06]",
								)}
							>
								<span className="flex min-w-0 items-center gap-1.5">
									<span className="truncate text-[13px] font-medium text-foreground">{prompt.title}</span>
									{prompt.pinned ? <PinMark /> : null}
								</span>
								<span className="truncate text-[12px] text-muted-foreground">{prompt.content}</span>
							</div>
						))}
					</div>
					{found.length === 0 ? (
						<p className="px-2 pt-2 pb-5 text-center text-[12px] text-muted-foreground">{t("search.empty")}</p>
					) : null}
				</>
			)}
			{status === "failed" ? null : (
				<div className="flex items-center justify-between gap-2">
					<Button
						variant="ghost"
						size="sm"
						onClick={() => {
							if (draft) saveDraft(draft);
							else openLibrary({ new: "1" });
							close();
						}}
					>
						<span aria-hidden className="icon-[solar--add-circle-linear] size-3.5" />
						{t(draft ? "action.saveDraft" : "action.new")}
					</Button>
					<Button
						variant="ghost"
						size="sm"
						onClick={() => {
							openLibrary();
							close();
						}}
					>
						{t("action.manage")}
					</Button>
				</div>
			)}
		</div>
	);
}
