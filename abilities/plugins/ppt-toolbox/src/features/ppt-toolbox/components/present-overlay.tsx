import { useEffect } from "react";
import type { PptSlideEntry } from "../../../domain/project";
import { padSlideNumber, slideAspectRatio, type Translate } from "../types";

interface PresentOverlayProps {
	title: string;
	slides: PptSlideEntry[];
	slideImages: Record<string, string>;
	notes: Record<string, string>;
	index: number;
	t: Translate;
	onIndex: (index: number) => void;
	onExit: () => void;
}

export function PresentOverlay({ title, slides, slideImages, notes, index, t, onIndex, onExit }: PresentOverlayProps) {
	const total = slides.length;
	const slide = slides[index];
	const image = slide ? slideImages[slide.name] : undefined;
	const ratio = slideAspectRatio(slide?.aspectRatio);

	useEffect(() => {
		const onKey = (event: KeyboardEvent): void => {
			if (event.key === "Escape") onExit();
			else if (event.key === "ArrowLeft") onIndex(Math.max(0, index - 1));
			else if (event.key === "ArrowRight") onIndex(Math.min(total - 1, index + 1));
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [index, total, onIndex, onExit]);

	if (!slide) return null;

	return (
		<div className="absolute inset-0 z-10 flex flex-col overflow-hidden bg-surface text-foreground" role="dialog" aria-modal="true" aria-label={t("top.present")}>
			<div className="pointer-events-none absolute left-1/2 top-[43%] size-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-[140px]" aria-hidden="true" />
			<div className="pointer-events-none absolute left-1/2 top-[52%] size-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-[110px]" aria-hidden="true" />

			<div className="relative flex shrink-0 items-center justify-between px-6 py-4">
				<span className="flex items-center gap-2 font-mono text-[11px] text-faint">
					<span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
					{title}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11.5px] text-muted transition-colors hover:bg-well hover:text-foreground"
				>
					<span className="icon-[lucide--x] text-[13px]" aria-hidden="true" />
					{t("present.exit")}
				</button>
			</div>

			<div className="relative flex min-h-0 flex-1 items-center justify-center px-6">
				<div
					className="relative w-[1180px] max-w-full overflow-hidden rounded-[4px] bg-black shadow-[0_34px_80px_-18px_rgba(0,0,0,0.9),0_0_90px_-10px_rgba(255,83,71,0.14)] ring-1 ring-white/10"
					style={{ aspectRatio: String(ratio) }}
				>
					{image ? (
						<img src={image} alt={slide.title} className="size-full object-contain" draggable={false} />
					) : (
						<div className="flex size-full items-center justify-center font-mono text-[12px] text-faint">{slide.name}</div>
					)}
				</div>
			</div>

			<div className="relative flex shrink-0 flex-col items-center gap-3 px-6 pb-5 pt-4">
				<div className="flex w-[720px] max-w-full items-start gap-2.5 rounded-card bg-panel px-3.5 py-2.5 text-[12px] leading-relaxed text-muted">
					<span className="icon-[lucide--notebook-pen] mt-0.5 shrink-0 text-[13px] text-primary" aria-hidden="true" />
					<span className="min-w-0 line-clamp-2">{notes[slide.name] || t("slides.notesEmpty")}</span>
				</div>
				<div className="flex items-center gap-1 rounded-full bg-panel p-1 shadow-[0_12px_30px_rgba(0,0,0,0.55)]">
					<button
						type="button"
						onClick={() => onIndex(Math.max(0, index - 1))}
						disabled={index <= 0}
						aria-label={t("slides.prev")}
						className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-foreground disabled:opacity-30"
					>
						<span className="icon-[lucide--chevron-left] text-[15px]" aria-hidden="true" />
					</button>
					<span className="px-1 font-mono text-[11px] tabular-nums text-muted">
						{padSlideNumber(slide.number, total)} / {padSlideNumber(total, total)}
					</span>
					<button
						type="button"
						onClick={() => onIndex(Math.min(total - 1, index + 1))}
						disabled={index >= total - 1}
						aria-label={t("slides.next")}
						className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-foreground disabled:opacity-30"
					>
						<span className="icon-[lucide--chevron-right] text-[15px]" aria-hidden="true" />
					</button>
					<span className="ml-2 mr-2.5 font-mono text-[10.5px] text-faint">{t("present.hint")}</span>
				</div>
			</div>
		</div>
	);
}
