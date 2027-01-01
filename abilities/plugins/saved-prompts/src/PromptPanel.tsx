import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { type ReactElement, useMemo, useState } from "react";
import { insertPrompt, openLibrary } from "./actions";
import { IconButton, LoadFailed, PinMark, SearchField } from "./parts";
import { findPrompts } from "./prompts";
import { usePrompts } from "./store";

/** The side panel: the whole text is readable here, and one click puts it in the composer. */
export function PromptPanel(): ReactElement {
	const { t } = useTranslation();
	const { status, prompts } = usePrompts();
	const [query, setQuery] = useState("");
	const found = useMemo(() => findPrompts(prompts, query), [prompts, query]);

	if (status === "failed") return <LoadFailed />;
	if (status === "ready" && prompts.length === 0) {
		return (
			<div className="flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
				<div className="flex flex-col gap-1">
					<p className="text-[13px] font-medium text-foreground">{t("empty.title")}</p>
					<p className="text-[12px] leading-relaxed text-muted-foreground">{t("empty.hint")}</p>
				</div>
				<Button variant="secondary" size="sm" onClick={() => openLibrary()}>
					{t("starter.title")}
				</Button>
			</div>
		);
	}
	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="flex items-center gap-1 px-3 py-3">
				<SearchField className="min-w-0 flex-1" value={query} onChange={(event) => setQuery(event.target.value)} />
				<IconButton
					label={t("action.new")}
					icon="icon-[solar--add-circle-linear]"
					onClick={() => openLibrary({ new: "1" })}
				/>
			</div>
			<ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-4">
				{found.map((prompt) => (
					<li key={prompt.id} className="group relative">
						<button
							type="button"
							title={t("action.insert")}
							onClick={() => insertPrompt(prompt)}
							className="flex w-full flex-col gap-1 rounded-xl px-3 py-2.5 text-left outline-none transition-colors hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05]"
						>
							<span className="flex min-w-0 items-center gap-1.5 pr-8">
								<span className="truncate text-[13px] font-medium text-foreground">{prompt.title}</span>
								{prompt.pinned ? <PinMark /> : null}
							</span>
							<span className="line-clamp-3 text-[12px] leading-relaxed whitespace-pre-line text-muted-foreground">
								{prompt.content}
							</span>
						</button>
						<div className="absolute top-1.5 right-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
							<IconButton
								label={t("action.edit")}
								icon="icon-[solar--pen-2-linear]"
								onClick={() => openLibrary({ edit: prompt.id })}
							/>
						</div>
					</li>
				))}
				{status === "ready" && found.length === 0 ? (
					<li className="py-10 text-center text-[12px] text-muted-foreground">{t("search.empty")}</li>
				) : null}
			</ul>
		</div>
	);
}
