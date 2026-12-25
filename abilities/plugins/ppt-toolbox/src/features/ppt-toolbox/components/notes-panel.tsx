import type { PptSlideEntry } from "../../../domain/project";
import { padSlideNumber, type Translate } from "../types";

interface NotesPanelProps {
	slide?: PptSlideEntry;
	index: number;
	total: number;
	draft: string;
	dirty: boolean;
	saving: boolean;
	t: Translate;
	onDraft: (value: string) => void;
	onSave: () => void;
	onDiscard: () => void;
	onAiPage: () => void;
}

export function NotesPanel({ slide, index, total, draft, dirty, saving, t, onDraft, onSave, onDiscard, onAiPage }: NotesPanelProps) {
	if (!slide) {
		return (
			<div className="mx-3 my-3 flex flex-1 flex-col items-center justify-center gap-2 rounded-card bg-panel p-4 text-center">
				<span className="icon-[lucide--notebook-pen] text-[22px] text-faint" aria-hidden="true" />
				<p className="text-[12.5px] text-faint">{t("slides.empty.title")}</p>
			</div>
		);
	}

	return (
		<div className="mx-3 my-3 flex min-h-0 flex-1 flex-col rounded-card bg-panel p-3.5">
			<div className="flex items-start justify-between gap-3">
				<h2 className="min-w-0 flex-1 font-display text-[18px] font-semibold leading-tight text-foreground">{slide.title}</h2>
				<span className="shrink-0 pt-0.5 font-mono text-[11px] tabular-nums text-faint">
					<span className="text-primary">{padSlideNumber(index + 1, total)}</span> / {padSlideNumber(total, total)}
				</span>
			</div>

			<div className="mt-4 flex min-h-0 flex-1 flex-col">
				<div className="flex items-center justify-between gap-2">
					<span className="flex items-center gap-1.5 text-[12px] font-medium text-foreground">
						<span className="icon-[lucide--notebook-pen] text-[13px] text-faint" aria-hidden="true" />
						{t("slides.notes")}
					</span>
					{dirty ? (
						<span className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
							<span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
							{t("notes.unsaved")}
						</span>
					) : null}
				</div>
				<textarea
					value={draft}
					onChange={(event) => onDraft(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
							event.preventDefault();
							if (dirty && !saving) onSave();
						}
					}}
					aria-label={t("slides.notes")}
					placeholder={t("slides.notesPlaceholder")}
					className="mt-2 min-h-[150px] w-full flex-1 resize-none rounded-lg bg-well p-3 text-[12.5px] leading-[1.75] text-foreground outline-none placeholder:text-faint"
					style={{ boxShadow: dirty ? "0 0 0 1px rgba(255,83,71,0.55), 0 0 0 4px rgba(255,83,71,0.08)" : undefined }}
				/>
				<div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10.5px] text-faint">
					<span className="flex items-center gap-1.5">
						<span className="icon-[lucide--presentation] text-[11px]" aria-hidden="true" />
						{t("notes.presentHint")}
					</span>
					<span>{t("notes.shortcut")}</span>
				</div>
			</div>

			<div className="mt-3 flex items-center gap-2">
				<button
					type="button"
					onClick={onSave}
					disabled={!dirty || saving}
					className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary text-[12.5px] font-semibold text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors hover:bg-primary-hover disabled:opacity-40"
				>
					<span className="icon-[lucide--check] text-[14px]" aria-hidden="true" />
					{saving ? t("slides.notesSaving") : t("slides.notesSave")}
				</button>
				<button
					type="button"
					onClick={onDiscard}
					disabled={!dirty || saving}
					aria-label={t("notes.discard")}
					title={t("notes.discard")}
					className="flex size-9 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
				>
					<span className="icon-[lucide--undo-2] text-[15px]" aria-hidden="true" />
				</button>
			</div>

			<button
				type="button"
				onClick={onAiPage}
				className="mt-auto flex items-center gap-2 rounded-lg bg-well px-3 py-2.5 text-left transition-colors hover:bg-raised"
			>
				<span className="icon-[lucide--layout-template] text-[15px] text-primary" aria-hidden="true" />
				<span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">{t("notes.aiEntry")}</span>
				<span className="icon-[lucide--arrow-right] text-[14px] text-faint" aria-hidden="true" />
			</button>
		</div>
	);
}
