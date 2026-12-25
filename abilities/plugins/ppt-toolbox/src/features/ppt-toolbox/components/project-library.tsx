import { useMemo, useState } from "react";
import type { PptProjectInfo } from "../../../domain/project";
import { formatClock } from "../format";
import type { Translate } from "../types";

interface ProjectLibraryProps {
	projects: PptProjectInfo[];
	selectedRoot: string | null;
	activeThumb?: string;
	locale: string;
	loading: boolean;
	t: Translate;
	onSelect: (root: string) => void;
	onRefresh: () => void;
}

function stageTone(stage: PptProjectInfo["stage"]): string {
	return stage === "exported" ? "text-success" : "text-warning";
}

export function ProjectLibrary({ projects, selectedRoot, activeThumb, locale, loading, t, onSelect, onRefresh }: ProjectLibraryProps) {
	const [searching, setSearching] = useState(false);
	const [query, setQuery] = useState("");
	const visible = useMemo(() => {
		const keyword = query.trim().toLowerCase();
		if (!keyword) return projects;
		return projects.filter((project) => `${project.title} ${project.name} ${project.relPath}`.toLowerCase().includes(keyword));
	}, [projects, query]);

	return (
		<aside className="flex h-full w-[208px] shrink-0 flex-col bg-panel">
			<div className="flex items-center justify-between gap-2 px-4 pb-1 pt-4">
				<div className="flex items-baseline gap-1.5">
					<h2 className="text-[12.5px] font-semibold text-foreground">{t("top.library")}</h2>
					<span className="font-mono text-[11px] text-faint">{projects.length}</span>
				</div>
				<div className="flex items-center gap-0.5">
					<button
						type="button"
						aria-label={t("library.search")}
						title={t("library.search")}
						onClick={() => setSearching((value) => !value)}
						className="flex size-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-well hover:text-muted"
					>
						<span className="icon-[lucide--search] text-[14px]" aria-hidden="true" />
					</button>
					<button
						type="button"
						aria-label={t("view.refresh")}
						title={t("view.refresh")}
						onClick={onRefresh}
						className="flex size-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-well hover:text-muted"
					>
						<span className={`icon-[lucide--refresh-cw] text-[13px] ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
					</button>
				</div>
			</div>

			{searching ? (
				<div className="px-3 pb-1 pt-1.5">
					<input
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						placeholder={t("library.search")}
						aria-label={t("library.search")}
						className="h-8 w-full rounded-lg bg-well px-2.5 text-[12px] text-foreground outline-none placeholder:text-faint focus:ring-1 focus:ring-primary/45"
					/>
				</div>
			) : null}

			<div className="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-2">
				{visible.map((project) => {
					const active = project.root === selectedRoot;
					const thumb = active ? activeThumb : undefined;
					return (
						<button
							key={project.root}
							type="button"
							aria-current={active ? "true" : undefined}
							onClick={() => onSelect(project.root)}
							title={project.title || project.name}
							className={`group w-full rounded-card p-2 text-left transition-colors ${active ? "bg-raised" : "hover:bg-well"}`}
						>
							<div className="relative aspect-video w-full overflow-hidden rounded-[6px] bg-desk ring-1 ring-black/50">
								{thumb ? (
									<img src={thumb} alt="" className="size-full object-cover" draggable={false} />
								) : (
									<span className="flex size-full items-center justify-center text-faint">
										<span className="icon-[lucide--presentation] text-[20px]" aria-hidden="true" />
									</span>
								)}
							</div>
							<div className="mt-2 flex items-center gap-1.5">
								<span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">{project.title || project.name}</span>
								{active ? <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" /> : null}
							</div>
							<div className="mt-1 flex items-center justify-between gap-1 font-mono text-[10.5px] text-faint">
								<span className={`flex items-center gap-1 ${stageTone(project.stage)}`}>
									{project.stage === "exported" ? (
										<span className="icon-[lucide--check-circle] text-[11px]" aria-hidden="true" />
									) : (
										<span className="icon-[lucide--pencil-line] text-[11px]" aria-hidden="true" />
									)}
									<span className="truncate">{t(`stage.${project.stage}`)}</span>
								</span>
								<span className="flex shrink-0 items-center gap-1">
									<span className="icon-[lucide--clock] text-[10px]" aria-hidden="true" />
									{formatClock(project.updatedAt, locale)}
								</span>
							</div>
						</button>
					);
				})}
				{!loading && projects.length === 0 ? (
					<p className="px-1 pt-2 text-[11.5px] leading-relaxed text-faint">{t("view.empty.title")}</p>
				) : null}
				{loading && projects.length === 0 ? (
					<div className="flex flex-col gap-2 pt-1">
						{[0, 1].map((item) => (
							<div key={item} className="h-[118px] animate-pulse rounded-card bg-well" />
						))}
					</div>
				) : null}
			</div>

			<div className="flex items-center gap-1.5 px-4 pb-4 pt-2 text-[11px] text-faint">
				<span className="icon-[lucide--folder] text-[12px]" aria-hidden="true" />
				<span className="min-w-0 truncate" title={projects.find((project) => project.root === selectedRoot)?.root}>
					{projects.find((project) => project.root === selectedRoot)?.relPath ?? "—"}
				</span>
			</div>
		</aside>
	);
}
