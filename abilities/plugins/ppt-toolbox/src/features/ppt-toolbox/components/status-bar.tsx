import type { PptProjectInfo } from "../../../domain/project";
import { padSlideNumber, type Translate } from "../types";

interface StatusBarProps {
	project?: PptProjectInfo;
	index: number;
	total: number;
	zoom: number;
	savedAt: string;
	dirty: boolean;
	selectionText?: string;
	pendingDrafts?: number;
	stale?: boolean;
	reorderPending?: boolean;
	t: Translate;
}

export function StatusBar({
	project,
	index,
	total,
	zoom,
	savedAt,
	dirty,
	selectionText,
	pendingDrafts = 0,
	stale = false,
	reorderPending = false,
	t,
}: StatusBarProps) {
	const service = project?.services.confirm ?? project?.services.preview;
	const colors = (project?.confirm.summary?.palette ?? []).slice(0, 4);

	return (
		<footer className="flex h-7 shrink-0 select-none items-center gap-5 bg-surface px-4 font-mono text-[11px] text-faint">
			{dirty ? (
				<span className="flex shrink-0 items-center gap-1.5 text-primary">
					<span className="icon-[lucide--circle-dot] text-[12px]" aria-hidden="true" />
					{t("notes.dirty")}
				</span>
			) : (
				<span className="flex shrink-0 items-center gap-1.5">
					<span className="icon-[lucide--check-circle] text-[12px] text-success" aria-hidden="true" />
					{savedAt ? t("notes.savedAt", { time: savedAt }) : t("status.saved")}
				</span>
			)}
			{reorderPending ? (
				<span className="flex shrink-0 items-center gap-1.5 text-warning">
					<span className="icon-[lucide--triangle-alert] text-[12px]" aria-hidden="true" />
					{t("status.reorderPending")}
				</span>
			) : pendingDrafts > 0 ? (
				<span className="flex shrink-0 items-center gap-1.5 text-primary">
					<span className="icon-[lucide--file-plus] text-[12px]" aria-hidden="true" />
					{t("status.pendingDrafts", { count: pendingDrafts })}
				</span>
			) : stale ? (
				<span className="flex shrink-0 items-center gap-1.5 text-warning">
					<span className="icon-[lucide--circle-alert] text-[12px]" aria-hidden="true" />
					{t("status.stale")}
				</span>
			) : null}
			{service ? (
				<span className="flex min-w-0 items-center gap-1.5">
					<span className="ppt-live-dot size-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
					<span className="icon-[lucide--radio] text-[12px] text-success" aria-hidden="true" />
					<span className="truncate">{service.url.replace(/^https?:\/\//, "")}</span>
				</span>
			) : null}
			{selectionText ? (
				<span className="flex shrink-0 items-center gap-1.5 text-primary">
					<span className="icon-[lucide--crop] text-[12px]" aria-hidden="true" />
					{t("status.selection")} · {selectionText}
				</span>
			) : null}
			<span className="ml-auto flex shrink-0 items-center gap-5">
				{total > 0 ? (
					<span className="flex items-center gap-1.5 text-muted">
						<span className="icon-[lucide--files] text-[12px]" aria-hidden="true" />
						{padSlideNumber(index + 1, total)} / {padSlideNumber(total, total)}
					</span>
				) : null}
				{project?.canvas ? (
					<span className="flex items-center gap-1.5">
						<span className="icon-[lucide--monitor] text-[12px]" aria-hidden="true" />
						{project.canvas}
					</span>
				) : null}
				{project?.visualStyle ? (
					<span className="flex items-center gap-1.5">
						<span className="icon-[lucide--palette] text-[12px]" aria-hidden="true" />
						{project.visualStyle}
					</span>
				) : null}
				{colors.length > 0 ? (
					<span className="flex items-center gap-1" aria-hidden="true">
						{colors.map((swatch) => (
							<span
								key={`${swatch.role}-${swatch.hex}`}
								className="size-2.5 rounded-full ring-1 ring-white/15"
								style={{ backgroundColor: swatch.hex }}
							/>
						))}
					</span>
				) : null}
				<span className="flex items-center gap-1.5">
					<span className="icon-[lucide--zoom-in] text-[12px]" aria-hidden="true" />
					{zoom}%
				</span>
			</span>
		</footer>
	);
}
