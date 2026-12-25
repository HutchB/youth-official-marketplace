import iconUrl from "../../../../assets/icon.png";
import type { PptProjectInfo } from "../../../domain/project";
import type { Translate } from "../types";

interface WorkspaceTopBarProps {
	project: PptProjectInfo;
	t: Translate;
	onLibrary: () => void;
	onPresent: () => void;
	onExport: () => void;
	onContinue: () => void;
}

export function WorkspaceTopBar({ project, t, onLibrary, onPresent, onExport, onContinue }: WorkspaceTopBarProps) {
	const exported = project.stage === "exported";

	return (
		<header className="flex h-12 shrink-0 items-center gap-2 bg-surface px-4">
			<img src={iconUrl} alt="" className="size-[22px] shrink-0 rounded-[6px]" draggable={false} />
			<span className="shrink-0 text-[14.5px] font-semibold text-foreground">{t("plugin.name")}</span>
			<span className="mx-1 shrink-0 text-[12px] text-faint" aria-hidden="true">
				/
			</span>
			<button
				type="button"
				onClick={onLibrary}
				className="shrink-0 rounded-md px-1.5 py-1 text-[12.5px] text-faint transition-colors hover:bg-well hover:text-muted"
			>
				{t("top.library")}
			</button>
			<span className="shrink-0 text-[12px] text-faint" aria-hidden="true">
				›
			</span>
			<span className="min-w-0 truncate text-[12.5px] font-medium text-foreground" title={project.title || project.name}>
				{project.title || project.name}
			</span>
			<span className={`ml-1.5 flex shrink-0 items-center gap-1.5 text-[11px] ${exported ? "text-success" : "text-warning"}`}>
				<span className={`size-1.5 rounded-full ${exported ? "bg-success" : "bg-warning"}`} aria-hidden="true" />
				{t(`stage.${project.stage}`)}
			</span>

			<div className="ml-auto flex shrink-0 items-center gap-1">
				<button
					type="button"
					onClick={onPresent}
					disabled={project.slides.length === 0}
					className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] text-muted transition-colors hover:bg-well hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
				>
					<span className="icon-[lucide--play] text-[14px]" aria-hidden="true" />
					{t("top.present")}
				</button>
				<button
					type="button"
					onClick={onExport}
					disabled={project.exports.length === 0}
					className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] text-muted transition-colors hover:bg-well hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
				>
					<span className="icon-[lucide--download] text-[14px]" aria-hidden="true" />
					{t("top.exportPptx")}
				</button>
				<button
					type="button"
					onClick={onContinue}
					className="ml-1.5 flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-[12.5px] font-semibold text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_16px_rgba(255,83,71,0.2)] transition-colors hover:bg-primary-hover"
				>
					<span className="icon-[lucide--square-pen] text-[14px]" aria-hidden="true" />
					{t("view.edit")}
				</button>
			</div>
		</header>
	);
}
