import { type PluginWorkspaceViewProps, useTranslation } from "@vetta-org/plugin-sdk";
import {
	Button,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@vetta-org/ui";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { copyPrompt, openLibrary } from "./actions";
import { DeletePrompt, PromptEditor } from "./PromptEditor";
import { IconButton, LoadFailed, PLUGIN_ROOT, SearchField } from "./parts";
import { findPrompts, type SavedPrompt } from "./prompts";
import { runtime } from "./runtime";
import { usePrompts } from "./store";

const STARTERS = ["plan", "review", "simple", "test", "summary", "cause"] as const;
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] gap-3";
const CARD =
	"relative flex h-32 flex-col gap-1.5 rounded-2xl bg-foreground/[0.035] p-4 text-left transition-colors hover:bg-foreground/[0.06]";

type Open = { readonly kind: "new" } | { readonly kind: "edit" | "delete"; readonly id: string };

function PromptCard({
	prompt,
	onOpen,
}: {
	readonly prompt: SavedPrompt;
	readonly onOpen: (open: Open) => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<li className={`${CARD} group has-[[data-state=open]]:bg-foreground/[0.06]`}>
			{/* Covers the card, so the buttons above it are not nested inside another button. */}
			<button
				type="button"
				aria-label={`${t("action.edit")} ${prompt.title}`}
				onClick={() => onOpen({ kind: "edit", id: prompt.id })}
				className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
			/>
			<h3 className="truncate pr-14 text-[13px] leading-5 font-semibold text-foreground">{prompt.title}</h3>
			<p className="line-clamp-3 text-[12px] leading-relaxed whitespace-pre-line text-muted-foreground">
				{prompt.content}
			</p>
			<div className="absolute top-2.5 right-2.5 flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100">
				<IconButton label={t("action.copy")} icon="icon-[solar--copy-linear]" onClick={() => void copyPrompt(prompt)} />
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="ghost" size="icon-sm" aria-label={t("action.more")}>
							<span aria-hidden className="icon-[solar--menu-dots-bold] size-4" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent {...PLUGIN_ROOT} align="end">
						<DropdownMenuItem onSelect={() => runtime().store.setPinned(prompt.id, !prompt.pinned)}>
							<span aria-hidden className="icon-[solar--pin-linear] size-4" />
							{t(prompt.pinned ? "action.unpin" : "action.pin")}
						</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => onOpen({ kind: "edit", id: prompt.id })}>
							<span aria-hidden className="icon-[solar--pen-2-linear] size-4" />
							{t("action.edit")}
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem className="text-destructive" onSelect={() => onOpen({ kind: "delete", id: prompt.id })}>
							<span aria-hidden className="icon-[solar--trash-bin-minimalistic-linear] size-4" />
							{t("action.delete")}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
		</li>
	);
}

/** Suggestions for an empty library. Those already added are left out. */
function Starters({ prompts }: { readonly prompts: readonly SavedPrompt[] }): ReactElement | null {
	const { t } = useTranslation();
	const starters = STARTERS.map((key) => ({
		key,
		title: t(`starter.${key}.title`),
		content: t(`starter.${key}.content`),
	})).filter((starter) => !prompts.some((prompt) => prompt.content === starter.content));
	if (starters.length === 0) return null;
	return (
		<section className="flex flex-col gap-3">
			<h2 className="text-[13px] font-semibold text-foreground">{t("starter.title")}</h2>
			<ul className={GRID}>
				{starters.map(({ key, ...input }) => (
					<li key={key} className={CARD}>
						<button
							type="button"
							aria-label={`${t("starter.add")} ${input.title}`}
							onClick={() => runtime().store.add(input)}
							className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
						/>
						<h3 className="flex items-center justify-between gap-2 text-[13px] leading-5 font-semibold text-foreground">
							<span className="truncate">{input.title}</span>
							<span aria-hidden className="icon-[solar--add-circle-linear] size-4 shrink-0 text-muted-foreground" />
						</h3>
						<p className="line-clamp-3 text-[12px] leading-relaxed text-muted-foreground">{input.content}</p>
					</li>
				))}
			</ul>
		</section>
	);
}

/** The page behind the sidebar entry, where prompts are written and looked after. */
export function LibraryView({ params = {} }: PluginWorkspaceViewProps): ReactElement {
	const { t } = useTranslation();
	const { status, prompts } = usePrompts();
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState<Open | null>(null);
	const found = useMemo(() => findPrompts(prompts, query), [prompts, query]);

	// Keep the suggestions while the page stays open, so several can be added in a row.
	const [startedEmpty, setStartedEmpty] = useState(false);
	const empty = status === "ready" && prompts.length === 0;
	useEffect(() => {
		if (empty) setStartedEmpty(true);
	}, [empty]);

	// The composer and the side panel open this page to write or edit one prompt.
	const { new: create, edit } = params;
	useEffect(() => {
		if (create) setOpen({ kind: "new" });
		else if (edit) setOpen({ kind: "edit", id: edit });
	}, [create, edit]);
	const close = (): void => {
		setOpen(null);
		if (create || edit) openLibrary();
	};

	const target = open && open.kind !== "new" ? prompts.find((prompt) => prompt.id === open.id) : undefined;
	const groups = [
		{ key: "pinned", items: found.filter((prompt) => prompt.pinned) },
		{ key: "all", items: found.filter((prompt) => !prompt.pinned) },
	].filter((group) => group.items.length > 0);

	return (
		<div className="h-full w-full overflow-y-auto [scrollbar-gutter:stable]">
			<div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-8 pt-2 pb-12">
				<header className="flex flex-wrap items-end justify-between gap-4">
					<div className="flex flex-col gap-1">
						<h1 className="text-[26px] leading-tight font-bold tracking-tight text-foreground">{t("plugin.name")}</h1>
						<p className="text-[13px] text-muted-foreground">{t("view.tagline")}</p>
					</div>
					{status === "ready" ? (
						<div className="flex items-center gap-2">
							{prompts.length > 0 ? (
								<SearchField className="w-52" value={query} onChange={(event) => setQuery(event.target.value)} />
							) : null}
							<Button variant="primary" onClick={() => setOpen({ kind: "new" })}>
								{t("action.new")}
							</Button>
						</div>
					) : null}
				</header>

				{status === "failed" ? <LoadFailed /> : null}
				{groups.map((group) => (
					<section key={group.key} className="flex flex-col gap-3">
						{groups.length > 1 || group.key === "pinned" ? (
							<h2 className="flex items-baseline gap-2 text-[13px] font-semibold text-foreground">
								{t(`group.${group.key}`)}
								<span className="text-[11px] font-normal text-muted-foreground/60 tabular-nums">
									{group.items.length}
								</span>
							</h2>
						) : null}
						<ul className={GRID}>
							{group.items.map((prompt) => (
								<PromptCard key={prompt.id} prompt={prompt} onOpen={setOpen} />
							))}
						</ul>
					</section>
				))}
				{prompts.length > 0 && found.length === 0 ? (
					<p className="py-16 text-center text-[13px] text-muted-foreground">{t("search.empty")}</p>
				) : null}
				{status === "ready" && (empty || startedEmpty) && !query ? <Starters prompts={prompts} /> : null}
			</div>

			{open?.kind === "new" && status === "ready" ? <PromptEditor onClose={close} /> : null}
			{open?.kind === "edit" && target ? <PromptEditor key={target.id} prompt={target} onClose={close} /> : null}
			{open?.kind === "delete" && target ? <DeletePrompt prompt={target} onClose={close} /> : null}
		</div>
	);
}
