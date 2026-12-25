import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { PptProjectInfo, PptSlideEntry } from "../../../domain/project";
import {
	padSlideNumber,
	selectionPixels,
	slideAspectRatio,
	slidePixelBox,
	ZOOM_MAX,
	ZOOM_MIN,
	ZOOM_STEP,
	ZOOM_FIT,
	type AiMode,
	type SlideSelection,
	type Translate,
} from "../types";

interface SlideStageProps {
	project: PptProjectInfo;
	slide?: PptSlideEntry;
	index: number;
	total: number;
	image?: string;
	imageLoading: boolean;
	mode: AiMode;
	selection: SlideSelection | null;
	zoom: number;
	t: Translate;
	onSelect: (index: number) => void;
	onSelectionChange: (selection: SlideSelection | null) => void;
	onZoom: (zoom: number) => void;
}

const HANDLE_POSITIONS = [
	"-left-[5px] -top-[5px]",
	"-right-[5px] -top-[5px]",
	"-left-[5px] -bottom-[5px]",
	"-right-[5px] -bottom-[5px]",
];

export function SlideStage({
	project,
	slide,
	index,
	total,
	image,
	imageLoading,
	mode,
	selection,
	zoom,
	t,
	onSelect,
	onSelectionChange,
	onZoom,
}: SlideStageProps) {
	const [imageFailed, setImageFailed] = useState(false);
	const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
	const frameRef = useRef<HTMLDivElement | null>(null);
	const ratio = slideAspectRatio(slide?.aspectRatio);
	const box = slidePixelBox(slide?.aspectRatio);

	useEffect(() => {
		setImageFailed(false);
		setDragStart(null);
	}, [image, slide?.name]);

	const selectable = mode === "selection" && Boolean(image) && !imageFailed;

	const pointOf = (event: ReactPointerEvent<HTMLElement>): { x: number; y: number } | null => {
		const rect = frameRef.current?.getBoundingClientRect();
		if (!rect || rect.width <= 0 || rect.height <= 0) return null;
		const clamp = (value: number) => Math.max(0, Math.min(1, value));
		return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
	};

	const startSelection = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (!selectable) return;
		const point = pointOf(event);
		if (!point) return;
		event.preventDefault();
		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			/* jsdom / unsupported pointer capture */
		}
		setDragStart(point);
		onSelectionChange(null);
	};

	const moveSelection = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (!dragStart) return;
		const point = pointOf(event);
		if (!point) return;
		onSelectionChange({
			x: Math.min(dragStart.x, point.x),
			y: Math.min(dragStart.y, point.y),
			w: Math.abs(point.x - dragStart.x),
			h: Math.abs(point.y - dragStart.y),
		});
	};

	const finishSelection = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (!dragStart) return;
		const point = pointOf(event) ?? dragStart;
		const next = {
			x: Math.min(dragStart.x, point.x),
			y: Math.min(dragStart.y, point.y),
			w: Math.abs(point.x - dragStart.x),
			h: Math.abs(point.y - dragStart.y),
		};
		setDragStart(null);
		// A tiny drag is a click: clear the selection instead of keeping a useless box.
		onSelectionChange(next.w >= 0.02 && next.h >= 0.02 ? next : null);
	};

	const prev = (): void => onSelect(Math.max(0, index - 1));
	const next = (): void => onSelect(Math.min(total - 1, index + 1));
	const stepZoom = (delta: number): void => onZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom + delta)));
	const pixelSelection = selection ? selectionPixels(selection, slide?.aspectRatio) : null;
	const hasSlide = Boolean(slide);

	return (
		<section className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-desk">
			<div className="pointer-events-none absolute left-1/2 top-[46%] size-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-[110px]" aria-hidden="true" />
			<div className="pointer-events-none absolute left-1/2 top-[58%] size-[260px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-[90px]" aria-hidden="true" />

			<div className="relative flex shrink-0 items-start justify-between gap-4 px-5 pt-3.5">
				<div className="flex min-w-0 items-baseline gap-2.5">
					<span className="font-mono text-[13px] font-semibold tabular-nums text-primary">
						{hasSlide ? padSlideNumber(slide!.number, total) : "--"}
					</span>
					<span className="truncate text-[12.5px] text-muted">{slide?.title ?? t("slides.empty.title")}</span>
				</div>
				<div className="flex shrink-0 items-center gap-4 font-mono text-[10.5px] text-faint">
					{project.canvas ? (
						<span className="flex items-center gap-1.5">
							<span className="icon-[lucide--monitor] text-[12px]" aria-hidden="true" />
							{project.canvas}
						</span>
					) : null}
					{project.visualStyle ? (
						<span className="flex items-center gap-1.5">
							<span className="icon-[lucide--palette] text-[12px]" aria-hidden="true" />
							{project.visualStyle}
						</span>
					) : null}
				</div>
			</div>

			<div className="relative flex min-h-0 flex-1 items-center justify-center px-6 py-4">
				{hasSlide ? (
					<div className="relative" style={{ width: `${716 * (zoom / 100)}px`, maxWidth: "100%" }}>
						<div
							className="pointer-events-none absolute inset-x-2 -bottom-6 top-4 rounded-[50%] bg-primary/10 blur-[60px]"
							aria-hidden="true"
						/>
						<div
							ref={frameRef}
							className="relative w-full"
							style={{ aspectRatio: String(ratio) }}
						>
							<div className="absolute inset-0 overflow-hidden rounded-[6px] bg-black shadow-[0_34px_80px_-18px_rgba(0,0,0,0.9),0_0_90px_-10px_rgba(255,83,71,0.14)] ring-1 ring-white/10">
								{image && !imageFailed ? (
									<img
										src={image}
										alt={slide!.title}
										onError={() => setImageFailed(true)}
										className="block size-full object-contain"
										draggable={false}
									/>
								) : imageLoading ? (
									<div className="size-full animate-pulse bg-raised" />
								) : (
									<div className="flex size-full flex-col items-center justify-center gap-2 px-4 text-center text-faint">
										<span className="icon-[lucide--image-off] text-[22px]" aria-hidden="true" />
										<span className="font-mono text-[11px] text-muted">{slide!.name}</span>
										{imageFailed ? (
											<>
												<span className="max-w-[360px] text-[11.5px] leading-relaxed">{t("slides.renderFailed")}</span>
												<button
													type="button"
													onClick={() => setImageFailed(false)}
													className="mt-1 h-7 rounded-lg bg-well px-3 text-[11.5px] text-foreground hover:bg-raised"
												>
													{t("view.retry")}
												</button>
											</>
										) : null}
									</div>
								)}
							</div>

							{selectable ? (
								<div
									role="presentation"
									aria-label={t("slides.selectArea")}
									data-slide-select="true"
									className="absolute inset-0 cursor-crosshair touch-none select-none"
									onPointerDown={startSelection}
									onPointerMove={moveSelection}
									onPointerUp={finishSelection}
									onPointerCancel={() => setDragStart(null)}
								>
									{selection ? (
										<div
											className="pointer-events-none absolute rounded-[5px] bg-primary/[0.08]"
											style={{
												left: `${selection.x * 100}%`,
												top: `${selection.y * 100}%`,
												width: `${selection.w * 100}%`,
												height: `${selection.h * 100}%`,
												boxShadow: "inset 0 0 0 1.5px rgba(255,83,71,0.9)",
											}}
										>
											{HANDLE_POSITIONS.map((position) => (
												<span
													key={position}
													className={`absolute size-[9px] rounded-[2px] border-[1.5px] border-primary bg-surface ${position}`}
													aria-hidden="true"
												/>
											))}
											{pixelSelection ? (
												<>
													<span className="absolute left-0 top-0 -translate-y-[calc(100%+8px)] rounded-md bg-primary px-2 py-[5px] text-[11px] font-semibold leading-none text-primary-foreground shadow-sm">
														{t("ai.selectionBadge", { w: pixelSelection.w, h: pixelSelection.h })}
													</span>
													<span className="absolute bottom-0 right-0 translate-y-[calc(100%+8px)] rounded-md bg-panel px-2 py-1 font-mono text-[10.5px] leading-none text-muted shadow-sm">
														{t("ai.selectionPixels", { x: pixelSelection.x, y: pixelSelection.y })}
													</span>
												</>
											) : null}
										</div>
									) : null}
								</div>
							) : null}

							{mode === "page" ? (
								<div className="pointer-events-none absolute inset-0 rounded-[6px]" aria-hidden="true">
									<div className="absolute inset-0 rounded-[6px] ring-2 ring-inset ring-primary/85" />
									{[
										"-left-[2px] -top-[2px] border-l-2 border-t-2",
										"-right-[2px] -top-[2px] border-r-2 border-t-2",
										"-left-[2px] -bottom-[2px] border-b-2 border-l-2",
										"-right-[2px] -bottom-[2px] border-b-2 border-r-2",
									].map((position) => (
										<span key={position} className={`absolute size-[14px] border-primary ${position}`} />
									))}
									<span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md bg-primary px-2 py-[5px] text-[11px] font-semibold leading-none text-primary-foreground shadow-sm">
										{t("ai.pageLabel", { number: slide!.number, w: box.w, h: box.h })}
									</span>
								</div>
							) : null}
						</div>
					</div>
				) : (
					<div className="flex max-w-[360px] flex-col items-center gap-2 text-center">
						<span className="icon-[lucide--layout-template] text-[28px] text-faint" aria-hidden="true" />
						<p className="text-[13px] font-semibold text-foreground">{t("slides.empty.title")}</p>
						<p className="text-[12px] leading-relaxed text-faint">{t("slides.empty.hint")}</p>
					</div>
				)}
			</div>

			{hasSlide ? (
				<div className="relative flex shrink-0 justify-center pb-4">
					<div className="flex items-center gap-0.5 rounded-full bg-panel p-1 shadow-[0_12px_30px_rgba(0,0,0,0.55)]">
						<button
							type="button"
							onClick={prev}
							disabled={index <= 0}
							aria-label={t("slides.prev")}
							title={t("slides.prev")}
							className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
						>
							<span className="icon-[lucide--chevron-left] text-[15px]" aria-hidden="true" />
						</button>
						<button
							type="button"
							onClick={next}
							disabled={index >= total - 1}
							aria-label={t("slides.next")}
							title={t("slides.next")}
							className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
						>
							<span className="icon-[lucide--chevron-right] text-[15px]" aria-hidden="true" />
						</button>
						<span className="mx-1 font-mono text-[11.5px] tabular-nums text-muted">
							{padSlideNumber(slide!.number, total)} / {padSlideNumber(total, total)}
						</span>
						<button
							type="button"
							onClick={() => stepZoom(-ZOOM_STEP)}
							disabled={zoom <= ZOOM_MIN}
							aria-label={t("stage.zoomOut")}
							title={t("stage.zoomOut")}
							className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-foreground disabled:opacity-30"
						>
							<span className="icon-[lucide--minus] text-[14px]" aria-hidden="true" />
						</button>
						<span className="w-9 text-center font-mono text-[11px] tabular-nums text-muted">{zoom}%</span>
						<button
							type="button"
							onClick={() => stepZoom(ZOOM_STEP)}
							disabled={zoom >= ZOOM_MAX}
							aria-label={t("stage.zoomIn")}
							title={t("stage.zoomIn")}
							className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-foreground disabled:opacity-30"
						>
							<span className="icon-[lucide--plus] text-[14px]" aria-hidden="true" />
						</button>
						<button
							type="button"
							onClick={() => onZoom(ZOOM_FIT)}
							className="h-7 rounded-full px-2.5 text-[11.5px] text-muted transition-colors hover:bg-raised hover:text-foreground"
						>
							{t("stage.dock.fit")}
						</button>
					</div>
				</div>
			) : null}
		</section>
	);
}
