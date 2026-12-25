import { DRAFT_KINDS, type PageDraft, type PageDraftKind } from "../../../domain/page-draft";
import type { PptProjectInfo, PptSlideEntry } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import {
	DRAFT_KIND_KEY,
	DRAFT_STATUS_ICON,
	DRAFT_STATUS_TONE,
	padSlideNumber,
	selectionPixels,
	slidePixelBox,
	type SlideSelection,
	type Translate,
} from "../types";

export interface AiHistoryEntry {
	slideName: string;
	time: string;
	text: string;
	scope: "page" | "selection" | "new";
}

interface AiPanelProps {
	mode: "page" | "selection" | "new";
	project: PptProjectInfo;
	slide?: PptSlideEntry;
	index: number;
	total: number;
	selection: SlideSelection | null;
	prompt: string;
	sending: boolean;
	history: AiHistoryEntry[];
	/** new mode: kind, placement label and the draft being edited (absent while composing a fresh one). */
	kind?: PageDraftKind;
	placementText?: string;
	draft?: PageDraft;
	t: Translate;
	onPrompt: (value: string) => void;
	onKind?: (kind: PageDraftKind) => void;
	onSend: () => void;
	onCopy: () => void;
}

const CHIP_KEYS = {
	page: ["ai.chip.tighten", "ai.chip.layout", "ai.chip.example", "ai.chip.oral"],
	selection: ["ai.chip.oral", "ai.chip.shorter", "ai.chip.example", "ai.chip.rewrite"],
};

export function AiPanel({
	mode,
	project,
	slide,
	index,
	total,
	selection,
	prompt,
	sending,
	history,
	kind = "summary",
	placementText = "",
	draft,
	t,
	onPrompt,
	onKind,
	onSend,
	onCopy,
}: AiPanelProps) {
	const box = slidePixelBox(slide?.aspectRatio);
	const pixels = selection ? selectionPixels(selection, slide?.aspectRatio) : null;
	const historyKey = mode === "new" ? (draft?.id ?? "") : (slide?.name ?? "");
	const slideHistory = history.filter((entry) => entry.slideName === historyKey);
	const chips = mode === "new" ? [] : CHIP_KEYS[mode];
	const sendDisabled = sending || (mode === "selection" && !selection) || (mode === "new" && !prompt.trim());
	const historyScope = (scope: AiHistoryEntry["scope"]): string =>
		scope === "page" ? t("ai.pageTitle") : scope === "new" ? t("ai.history.new") : t("ai.selectionTitle");

	const appendChip = (chip: string): void => {
		const current = prompt.trim();
		onPrompt(current ? `${current} · ${chip}` : chip);
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
			<div className="rounded-card bg-panel p-3.5">
				<div className="flex items-center gap-2">
					<span
						className={`icon-[lucide--${mode === "new" ? "file-plus" : "square-dashed"}] text-[15px] text-primary`}
						aria-hidden="true"
					/>
					<span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">
						{mode === "page"
							? t("ai.pageCard", { number: padSlideNumber(slide?.number ?? index + 1, total), title: slide?.title ?? "—" })
							: mode === "new"
								? t("ai.newCard", { placement: placementText })
								: t("ai.selectionCard")}
					</span>
					{mode !== "new" ? (
						<span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">
							{padSlideNumber(index + 1, total)} / {padSlideNumber(total, total)}
						</span>
					) : null}
				</div>
				{mode === "page" ? (
					<p className="mt-1.5 font-mono text-[11px] text-faint">{t("ai.pageDims", { w: box.w, h: box.h })}</p>
				) : mode === "new" ? (
					<p className="mt-1.5 font-mono text-[11px] text-faint">{t("ai.newDims")}</p>
				) : pixels ? (
					<p className="mt-1.5 font-mono text-[11px] text-faint">{t("ai.selectionDims", pixels)}</p>
				) : (
					<p className="mt-1.5 text-[11.5px] leading-relaxed text-faint">{t("ai.selectionEmpty")}</p>
				)}
				{mode === "new" && draft ? (
					<div className="mt-2.5 flex items-center gap-1.5 text-[11px]">
						<span className={`flex items-center gap-1.5 ${DRAFT_STATUS_TONE[draft.status]}`}>
							<span className={`${DRAFT_STATUS_ICON[draft.status]} text-[12px]`} aria-hidden="true" />
							{t(`ai.draftStatus.${draft.status}`)}
						</span>
						<span className="font-mono text-[11px] text-faint">· {draft.id}</span>
						{draft.error ? <span className="min-w-0 flex-1 truncate text-danger">{draft.error}</span> : null}
					</div>
				) : null}
			</div>

			<div className="rounded-card bg-panel p-3.5">
				{mode === "new" ? (
					<div className="mb-2.5 flex flex-wrap gap-1.5">
						{DRAFT_KINDS.map((item) => (
							<Button
								key={item}
								variant="ghost"
								size="sm"
								aria-pressed={kind === item}
								onClick={() => onKind?.(item)}
								className={`!h-7 !rounded-full !px-2.5 !py-0 !text-[11px] ${
									kind === item ? "!bg-raised !text-foreground" : "!bg-well !text-muted hover:!bg-raised hover:!text-foreground"
								}`}
							>
								{t(DRAFT_KIND_KEY[item])}
							</Button>
						))}
					</div>
				) : null}
				<div className="flex items-center justify-between gap-2">
					<label htmlFor="ppt-ai-prompt" className="text-[12px] font-medium text-foreground">
						{mode === "page"
							? t("ai.promptLabel.page")
							: mode === "new"
								? t("ai.promptLabel.new")
								: t("ai.promptLabel.selection")}
					</label>
					<Button
						variant="ghost"
						size="icon"
						onClick={onCopy}
						disabled={mode === "selection" && !selection}
						aria-label={t("ai.copy")}
						title={t("ai.copy")}
					>
						<span className="icon-[lucide--copy] text-[13px]" aria-hidden="true" />
					</Button>
				</div>
				<textarea
					id="ppt-ai-prompt"
					value={prompt}
					onChange={(event) => onPrompt(event.target.value)}
					aria-label={mode === "new" ? t("ai.promptPlaceholderNew") : t("ai.promptPlaceholder")}
					placeholder={mode === "new" ? t("ai.promptPlaceholderNew") : t("ai.promptPlaceholder")}
					rows={4}
					className="mt-2 w-full resize-none rounded-lg bg-well p-3 text-[12.5px] leading-[1.7] text-foreground outline-none placeholder:text-faint focus:ring-1 focus:ring-primary/45"
				/>
				{chips.length > 0 ? (
					<div className="mt-2.5 flex flex-wrap gap-1.5">
						{chips.map((key) => (
							<Button
								key={key}
								variant="ghost"
								size="sm"
								onClick={() => appendChip(t(key))}
								className="!h-7 !rounded-full !px-2.5 !py-0 !text-[11px] !text-muted hover:!bg-raised hover:!text-foreground"
							>
								{t(key)}
							</Button>
						))}
					</div>
				) : null}
				<Button
					variant="primary"
					size="md"
					onClick={onSend}
					disabled={sendDisabled}
					className="mt-3 w-full gap-1.5 text-[12.5px] font-semibold"
				>
					<span
						className={`icon-[lucide--${mode === "page" ? "layout-template" : mode === "new" ? "file-plus" : "send"}] text-[14px]`}
						aria-hidden="true"
					/>
					{sending
						? t("ai.sending")
						: mode === "page"
							? t("ai.generate")
							: mode === "new"
								? t("ai.sendNew")
								: t("ai.send")}
				</Button>
				<p className="mt-2 flex items-center gap-1.5 font-mono text-[11px] text-success">
					<span className="icon-[lucide--shield-check] text-[12px]" aria-hidden="true" />
					{mode === "page"
						? t("ai.shield.page", { count: Math.max(0, total - 1) })
						: mode === "new"
							? t("ai.newShield")
							: t("ai.shield.selection")}
				</p>
			</div>

			<div className="rounded-card bg-panel p-3.5">
				<div className="flex items-center justify-between gap-2">
					<span className="text-[12px] font-medium text-foreground">{t("ai.history")}</span>
					<span className="font-mono text-[11px] text-faint">{slideHistory.length}</span>
				</div>
				{slideHistory.length > 0 ? (
					<ul className="mt-3 flex flex-col gap-2.5">
						{slideHistory.slice(0, 4).map((entry, entryIndex) => (
							<li key={`${entry.time}-${entryIndex}`} className="flex items-start gap-2">
								<span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
									<span className="icon-[lucide--check] text-[11px]" aria-hidden="true" />
								</span>
								<div className="min-w-0">
									<p className="font-mono text-[11px] text-faint">
										{entry.time} · {historyScope(entry.scope)}
									</p>
									<p className="mt-0.5 truncate text-[11.5px] text-muted">{entry.text || t("ai.historySent")}</p>
								</div>
							</li>
						))}
					</ul>
				) : (
					<p className="mt-2 text-[11.5px] text-faint">{t("ai.historyEmpty")}</p>
				)}
				<p className="mt-3 text-[11px] leading-relaxed text-faint">{project.title || project.name}</p>
			</div>
		</div>
	);
}
