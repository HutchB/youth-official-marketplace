import {
	CONFIRM_PHASE_LABEL_KEYS,
	PROJECT_STAGE_LABEL_KEYS,
	type PptProjectInfo,
	type PptProjectStage,
} from "../../../domain/project";
import { formatBytes, formatTimestamp } from "../format";
import type { Translate } from "../types";

interface SummaryPanelProps {
	project: PptProjectInfo;
	locale: string;
	t: Translate;
	onOpenExport: (path: string) => void;
}

const STAGE_ORDER: PptProjectStage[] = ["draft", "confirming", "designing", "authoring", "exported"];

export function SummaryPanel({ project, locale, t, onOpenExport }: SummaryPanelProps) {
	const summary = project.confirm.summary;
	const awaitingReview = project.confirm.phase.startsWith("awaiting");
	const pending = awaitingReview;
	const stages =
		project.confirm.phase === "none" ? STAGE_ORDER.filter((stage) => stage !== "confirming") : STAGE_ORDER;
	const stageIndex = Math.max(0, stages.indexOf(project.stage));
	const autoSelected =
		project.confirm.phase === "none" &&
		(project.hasDesignSpec || project.hasSpecLock || project.slides.length > 0 || project.exports.length > 0);
	const exports = [...project.exports].sort((a, b) => b.modifiedAt - a.modifiedAt);
	const service = project.services.confirm ?? project.services.preview;

	const specs: Array<{ icon: string; labelKey: string; value?: string }> = [
		{ icon: "monitor", labelKey: "confirm.canvas", value: summary?.canvas ?? project.canvas },
		{ icon: "files", labelKey: "confirm.pageCount", value: summary?.pageCount ?? project.pageCount },
		{ icon: "layout-template", labelKey: "confirm.mode", value: summary?.mode ?? project.mode },
		{ icon: "palette", labelKey: "confirm.visualStyle", value: summary?.visualStyle ?? project.visualStyle },
		{ icon: "book-open", labelKey: "confirm.readingMode", value: summary?.readingMode },
		{ icon: "users", labelKey: "confirm.audience", value: summary?.audience ?? project.audience },
		{ icon: "type", labelKey: "confirm.typography", value: summary?.typography },
		{ icon: "image", labelKey: "confirm.imageUsage", value: summary?.imageUsage?.join(" · ") },
	].filter((row) => Boolean(row.value));
	const palette = summary?.palette ?? [];
	const coreMessage = summary?.coreMessage ?? project.coreMessage;

	const phaseLabel =
		project.confirm.phase === "confirmed"
			? t("confirm.confirmed")
			: autoSelected
				? t("confirm.auto")
				: t(CONFIRM_PHASE_LABEL_KEYS[project.confirm.phase]);
	const settled = project.confirm.phase === "confirmed" || autoSelected;

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
				<section className="rounded-card bg-panel p-3.5">
					<div className="flex items-center gap-2">
						<span className="icon-[lucide--bookmark-check] text-[15px] text-success" aria-hidden="true" />
						<h3 className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">{t("confirm.title")}</h3>
						<span className={`shrink-0 font-mono text-[10.5px] ${settled ? "text-success" : "text-warning"}`}>
							{phaseLabel}
						</span>
					</div>

					{coreMessage ? (
						<div className="mt-3">
							<p className="flex items-center gap-1.5 text-[10.5px] text-faint">
								<span className="icon-[lucide--target] text-[12px]" aria-hidden="true" />
								{t("confirm.coreMessage")}
							</p>
							<p className="mt-1 text-[13px] font-medium leading-snug text-foreground">{coreMessage}</p>
						</div>
					) : null}

					{specs.length > 0 ? (
						<dl className="mt-3 flex flex-col gap-2">
							{specs.map((row) => (
								<div key={row.labelKey} className="flex items-start justify-between gap-3">
									<dt className="flex shrink-0 items-center gap-1.5 text-[11px] text-faint">
										<span className={`icon-[lucide--${row.icon}] text-[12px]`} aria-hidden="true" />
										{t(row.labelKey)}
									</dt>
									<dd className="min-w-0 text-right text-[11.5px] leading-snug text-foreground">{row.value}</dd>
								</div>
							))}
						</dl>
					) : null}

					{!summary && !coreMessage && specs.length === 0 ? (
						<p className="mt-3 text-[11.5px] leading-relaxed text-faint">
							{pending ? t("confirm.pending") : t("confirm.empty")}
						</p>
					) : null}
				</section>

				{palette.length > 0 ? (
					<section className="rounded-card bg-panel p-3.5">
						<div className="flex items-center gap-2">
							<span className="icon-[lucide--palette] text-[15px] text-faint" aria-hidden="true" />
							<h3 className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">{t("confirm.palette")}</h3>
							<span className="shrink-0 font-mono text-[10.5px] text-faint">
								{palette.length}
								{project.visualStyle ? ` · ${project.visualStyle}` : ""}
							</span>
						</div>
						<div className="mt-3 grid grid-cols-4 gap-2.5">
							{palette.map((swatch) => (
								<div key={`${swatch.role}-${swatch.hex}`} className="min-w-0">
									<div
										className="h-10 rounded-lg ring-1 ring-white/10"
										style={{ backgroundColor: swatch.hex }}
										aria-hidden="true"
									/>
									<p className="mt-1.5 truncate text-[10.5px] text-muted" title={swatch.role}>
										{t(`palette.${swatch.role}`)}
									</p>
									<p className="truncate font-mono text-[10px] uppercase text-faint">{swatch.hex}</p>
								</div>
							))}
						</div>
					</section>
				) : null}

				<section className="rounded-card bg-panel p-3.5">
					<div className="flex items-center gap-2">
						<span className="icon-[lucide--list-checks] text-[15px] text-faint" aria-hidden="true" />
						<h3 className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">{t("summary.stages")}</h3>
<span className="shrink-0 font-mono text-[10.5px] text-primary">
						{stageIndex + 1} / {stages.length}
					</span>
				</div>
				<ol className="mt-3 flex items-start justify-between gap-1">
					{stages.map((stage, itemIndex) => {
							const done = itemIndex <= stageIndex;
							const current = itemIndex === stageIndex;
							return (
								<li key={stage} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
									<span
										className={`icon-[lucide--${done ? "check-circle" : "circle"}] text-[14px] ${
											current ? "text-primary" : done ? "text-success" : "text-faint"
										}`}
										aria-hidden="true"
									/>
									<span className={`text-[10px] leading-tight ${current ? "text-foreground" : done ? "text-muted" : "text-faint"}`}>
										{t(PROJECT_STAGE_LABEL_KEYS[stage])}
									</span>
								</li>
							);
						})}
					</ol>
				</section>

				<section className="rounded-card bg-panel p-3.5">
					<div className="flex items-center gap-2">
						<span className="icon-[lucide--package] text-[15px] text-faint" aria-hidden="true" />
						<h3 className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">{t("summary.files")}</h3>
						{exports[0] ? (
							<span className="shrink-0 font-mono text-[10.5px] text-faint">{formatTimestamp(exports[0].modifiedAt, locale)}</span>
						) : null}
					</div>
					{exports.length > 0 ? (
						<div className="mt-3 flex flex-col gap-1.5">
							{exports.map((file) => (
								<div key={file.path} className="flex items-center gap-2.5 rounded-lg bg-well p-2.5">
									<span className="icon-[lucide--file-text] shrink-0 text-[20px] text-primary" aria-hidden="true" />
									<div className="min-w-0 flex-1">
										<p className="truncate text-[12px] font-medium text-foreground" title={file.name}>
											{file.name}
										</p>
										<p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-faint">
											<span className="icon-[lucide--hard-drive] text-[10px]" aria-hidden="true" />
											{formatBytes(file.size)}
											{project.slides.length > 0 ? (
												<>
													<span aria-hidden="true">·</span>
													<span className="icon-[lucide--files] text-[10px]" aria-hidden="true" />
													{project.slides.length}
												</>
											) : null}
										</p>
									</div>
									<button
										type="button"
										onClick={() => onOpenExport(file.path)}
										aria-label={`${t("exports.open")} ${file.name}`}
										title={t("exports.open")}
										className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-panel text-muted transition-colors hover:bg-raised hover:text-foreground"
									>
										<span className="icon-[lucide--folder-open] text-[14px]" aria-hidden="true" />
									</button>
								</div>
							))}
						</div>
					) : (
						<div className="mt-3 rounded-lg bg-well p-3">
							<p className="text-[11.5px] font-medium text-muted">{t("exports.empty")}</p>
							<p className="mt-1 text-[11px] leading-relaxed text-faint">{t("exports.emptyHint")}</p>
						</div>
					)}
				</section>
			</div>

			{service ? (
				<a
					href={service.url}
					target="_blank"
					rel="noreferrer"
					aria-label={`${t("service.open")} ${service.url}`}
					title={service.url}
					className="mx-3 mb-3 flex h-11 shrink-0 items-center gap-2 rounded-card bg-panel px-3.5 transition-colors hover:bg-raised"
				>
					<span className="ppt-live-dot size-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
					<span className="icon-[lucide--globe] shrink-0 text-[14px] text-faint" aria-hidden="true" />
					<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">{service.url}</span>
					<span className="icon-[lucide--external-link] shrink-0 text-[13px] text-faint" aria-hidden="true" />
				</a>
			) : (
				<div className="mx-3 mb-3 flex h-11 shrink-0 items-center gap-2 rounded-card bg-panel px-3.5 text-[11px] text-faint">
					<span className="icon-[lucide--globe] text-[13px]" aria-hidden="true" />
					<span className="truncate">{t("service.none.title")}</span>
				</div>
			)}
		</div>
	);
}
