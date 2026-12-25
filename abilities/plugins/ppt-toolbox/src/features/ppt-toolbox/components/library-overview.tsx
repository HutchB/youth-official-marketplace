import iconUrl from "../../../../assets/icon.png";
import { Button } from "../../../shared/components/button";
import type { PptProjectInfo } from "../../../domain/project";
import { formatBytes, formatClock } from "../format";
import type { Translate } from "../types";

interface LibraryOverviewProps {
	projects: PptProjectInfo[];
	locale: string;
	t: Translate;
	onOpen: (root: string) => void;
	onRefresh: () => void;
}

export function LibraryOverview({ projects, locale, t, onOpen, onRefresh }: LibraryOverviewProps) {
	return (
		<div className="ppt-root flex h-full min-h-0 w-full flex-col bg-surface text-foreground">
			<header className="flex h-12 shrink-0 items-center gap-3 px-4">
				<img src={iconUrl} alt="" className="size-5 shrink-0 rounded" aria-hidden="true" />
				<span className="text-[13px] font-semibold text-foreground">{t("plugin.name")}</span>
				<span className="ml-auto flex items-center gap-1">
					<Button
						variant="ghost"
						size="icon"
						onClick={onRefresh}
						aria-label={t("library.refresh")}
						title={t("library.refresh")}
						className="!text-muted hover:!text-foreground"
					>
						<span className="icon-[lucide--refresh-cw] text-[15px]" aria-hidden="true" />
					</Button>
				</span>
			</header>

			<div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8 pt-2">
				<div className="mx-auto flex max-w-[1040px] flex-col gap-5">
					<div className="flex items-baseline gap-2.5">
						<h1 className="font-display text-[26px] font-semibold tracking-tight text-foreground">{t("library.title")}</h1>
						<span className="font-mono text-[12px] text-faint">{projects.length}</span>
					</div>

					{projects.length > 0 ? (
						<div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
							{projects.map((project) => {
								const exported = project.stage === "exported";
								const latest = [...project.exports].sort((a, b) => b.modifiedAt - a.modifiedAt)[0];
								return (
									<Button
										key={project.root}
										variant="ghost"
										size="sm"
										onClick={() => onOpen(project.root)}
										className="!h-auto !w-full !flex-col !items-stretch !justify-start !gap-0 !rounded-card !bg-panel !p-4 !text-left !text-foreground hover:!bg-raised"
									>
										<span className="flex items-center gap-2">
											<span className={`icon-[lucide--${exported ? "check-circle" : "pencil-line"}] text-[13px] ${exported ? "text-success" : "text-warning"}`} aria-hidden="true" />
											<span className="min-w-0 flex-1 truncate text-[11.5px] text-muted">
												{exported ? t("library.exported") : t("library.inProgress")}
											</span>
										</span>
										<span className="mt-3 truncate font-display text-[19px] font-semibold text-foreground">{project.title || project.name}</span>
										<span className="mt-1 truncate font-mono text-[11px] text-faint">{project.relPath}</span>
										{latest ? (
											<span className="mt-3 flex items-center gap-2 rounded-lg bg-well px-2.5 py-2">
												<span className="icon-[lucide--file-text] shrink-0 text-[15px] text-primary" aria-hidden="true" />
												<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">{latest.name}</span>
												<span className="shrink-0 font-mono text-[11px] text-faint">{formatBytes(latest.size)}</span>
											</span>
										) : null}
										<span className="mt-3 flex items-center gap-4 font-mono text-[11px] text-faint">
											<span
												className="flex items-center gap-1.5"
												title={t("library.pages", { count: project.slides.length })}
											>
												<span className="icon-[lucide--files] text-[12px]" aria-hidden="true" />
												{project.slides.length}
											</span>
											{project.drafts.length > 0 ? (
												<span className="flex items-center gap-1.5 text-warning">
													<span className="icon-[lucide--file-plus] text-[12px]" aria-hidden="true" />
													{t("library.drafts", { count: project.drafts.length })}
												</span>
											) : null}
											<span className="flex items-center gap-1.5">
												<span className="icon-[lucide--clock] text-[12px]" aria-hidden="true" />
												{formatClock(project.updatedAt, locale)}
											</span>
											<span className="ml-auto flex items-center gap-1.5 text-primary">
												{t("library.open")}
												<span className="icon-[lucide--arrow-right] text-[12px]" aria-hidden="true" />
											</span>
										</span>
									</Button>
								);
							})}
						</div>
					) : (
						<div className="flex flex-col items-center gap-2 rounded-card bg-panel px-6 py-16 text-center">
							<span className="icon-[lucide--presentation] text-[26px] text-faint" aria-hidden="true" />
							<p className="text-[13px] font-medium text-foreground">{t("view.empty.title")}</p>
							<p className="max-w-[380px] text-[12px] leading-relaxed text-faint">{t("view.empty.hint")}</p>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
