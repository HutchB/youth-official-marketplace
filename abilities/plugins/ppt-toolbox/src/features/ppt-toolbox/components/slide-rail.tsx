import type { DeckEntry, PageDraft } from "../../../domain/page-draft";
import { deckEntryKey } from "../../../domain/page-draft";
import { Button } from "../../../shared/components/button";
import { DRAFT_STATUS_ICON, padSlideNumber, type Translate } from "../types";

interface SlideRailProps {
	entries: DeckEntry[];
	slideImages: Record<string, string>;
	activeKey: string;
	activePageCount: number;
	t: Translate;
	onSelectPage: (index: number) => void;
	onSelectDraft: (draft: PageDraft) => void;
	onAddPage: () => void;
}

export function SlideRail({
	entries,
	slideImages,
	activeKey,
	activePageCount,
	t,
	onSelectPage,
	onSelectDraft,
	onAddPage,
}: SlideRailProps) {
	const pageCount = entries.filter((entry) => entry.type === "page").length;
	let pageNumber = 0;

	return (
		<aside className="flex h-full w-[168px] shrink-0 flex-col bg-rail">
			<div className="flex items-center justify-between gap-2 px-3 pb-2 pt-4">
				<h2 className="text-[12px] font-semibold text-foreground">{t("slides.title")}</h2>
				<span className="font-mono text-[11px] text-faint">{pageCount}</span>
			</div>
			<div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-3">
				{entries.map((entry) => {
					const key = deckEntryKey(entry);
					const active = key === activeKey;
					if (entry.type === "page") {
						const index = pageNumber;
						pageNumber += 1;
						const thumb = slideImages[entry.slide.name];
						return (
							<Button
								key={key}
								variant="ghost"
								size="sm"
								aria-current={active ? "true" : undefined}
								onClick={() => onSelectPage(index)}
								title={entry.slide.title}
								className="group !h-auto !w-full !items-start !justify-start !gap-2 !rounded-none !px-0 !py-0 !text-left"
							>
								<span
									className={`w-[16px] shrink-0 pt-0.5 text-right font-mono text-[11px] tabular-nums ${
										active ? "font-semibold text-primary" : "text-faint"
									}`}
								>
									{padSlideNumber(entry.slide.number, activePageCount)}
								</span>
								<span
									className={`relative aspect-video w-[118px] shrink-0 overflow-hidden rounded bg-desk transition-colors ${
										active ? "ring-2 ring-primary" : "ring-1 ring-raised group-hover:ring-primary/40"
									}`}
								>
									{thumb ? (
										<img src={thumb} alt="" className="size-full object-cover" draggable={false} />
									) : (
										<span className="flex size-full items-center justify-center text-faint">
											<span className="icon-[lucide--image] text-[16px]" aria-hidden="true" />
										</span>
									)}
								</span>
							</Button>
						);
					}
					const draft = entry.draft;
					const statusIcon = DRAFT_STATUS_ICON[draft.status];
					return (
						<Button
							key={key}
							variant="ghost"
							size="sm"
							aria-current={active ? "true" : undefined}
							aria-label={t("rail.planned", { brief: draft.brief })}
							onClick={() => onSelectDraft(draft)}
							title={draft.brief}
							className="group !h-auto !w-full !items-start !justify-start !gap-2 !rounded-none !px-0 !py-0 !text-left"
						>
							<span
								className={`flex w-[16px] shrink-0 justify-end pt-1 ${
									draft.status === "failed" ? "text-danger" : active ? "text-primary" : "text-faint"
								}`}
							>
								<span className={`${statusIcon} text-[12px]`} aria-hidden="true" />
							</span>
							<span
								className={`relative aspect-video w-[118px] shrink-0 overflow-hidden rounded bg-well p-2 transition-colors ${
									active ? "ring-2 ring-primary" : "ring-1 ring-primary/25 group-hover:ring-primary/50"
								}`}
							>
								<span className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wide text-primary/80">
									<span className="icon-[lucide--file-plus] text-[11px]" aria-hidden="true" />
									{t("ai.new")}
								</span>
								<span className="mt-1 line-clamp-2 text-[11px] leading-[1.35] text-muted">{draft.brief}</span>
							</span>
						</Button>
					);
				})}
				{entries.length === 0 ? (
					<p className="px-1 pt-3 text-[11.5px] leading-relaxed text-faint">{t("slides.empty.title")}</p>
				) : null}
			</div>
			<div className="shrink-0 px-3 pb-3">
				<Button
					variant="secondary"
					size="md"
					onClick={onAddPage}
					aria-label={t("rail.addPage")}
					title={t("rail.addPage")}
					className="w-full gap-1.5 text-[11.5px] font-medium text-muted"
				>
					<span className="icon-[lucide--file-plus] text-[14px] text-primary" aria-hidden="true" />
					{t("rail.addPage")}
				</Button>
			</div>
		</aside>
	);
}
