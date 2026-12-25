import type { PptServiceInfo } from "../../../domain/project";
import type { AiMode, Translate } from "../types";

interface ToolStripProps {
	mode: AiMode;
	service?: PptServiceInfo;
	t: Translate;
	onMode: (mode: AiMode) => void;
}

export function ToolStrip({ mode, service, t, onMode }: ToolStripProps) {
	const hint =
		mode === "page"
			? t("ai.hint.page")
			: mode === "selection"
				? t("ai.hint.selection")
				: mode === "new"
					? t("ai.hint.new")
					: t("ai.hint.idle");

	return (
		<div className="flex h-10 shrink-0 items-center gap-3 bg-surface px-4">
			<div className="flex shrink-0 items-center gap-0.5 rounded-lg bg-well p-0.5">
				<button
					type="button"
					aria-pressed={mode === "page"}
					onClick={() => onMode("page")}
					className={`flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
						mode === "page" ? "bg-raised text-foreground" : "text-faint hover:text-muted"
					}`}
				>
					<span className={`icon-[lucide--layout-template] text-[13px] ${mode === "page" ? "text-primary" : ""}`} aria-hidden="true" />
					{t("ai.page")}
				</button>
				<button
					type="button"
					aria-pressed={mode === "selection"}
					onClick={() => onMode("selection")}
					className={`flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
						mode === "selection" ? "bg-raised text-foreground" : "text-faint hover:text-muted"
					}`}
				>
					<span className={`icon-[lucide--crop] text-[13px] ${mode === "selection" ? "text-primary" : ""}`} aria-hidden="true" />
					{t("ai.selection")}
				</button>
			</div>
			<span className="min-w-0 flex-1 truncate text-[11.5px] text-faint">{hint}</span>
			{service ? (
				<a
					href={service.url}
					target="_blank"
					rel="noreferrer"
					className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] text-success transition-colors hover:bg-well"
				>
					<span className="ppt-live-dot size-1.5 rounded-full bg-success" aria-hidden="true" />
					{service.kind === "confirm" ? t("service.title.confirming") : t("service.title.preview")}
				</a>
			) : null}
			{mode ? (
				<button
					type="button"
					onClick={() => onMode(null)}
					className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] text-faint transition-colors hover:bg-well hover:text-foreground"
				>
					<span className="icon-[lucide--x] text-[13px]" aria-hidden="true" />
					{t("ai.cancel")}
				</button>
			) : null}
		</div>
	);
}
