import type { PptProjectInfo, PptServiceInfo } from "../../../domain/project";
import { serviceHost } from "../format";

interface ServiceBannerProps {
	project: PptProjectInfo;
	t: (key: string, values?: Record<string, string | number>) => string;
}

export function ServiceBanner({ project, t }: ServiceBannerProps) {
	const confirmService = project.services.confirm;
	const previewService = project.services.preview;
	const awaitingConfirm = project.confirm.phase.startsWith("awaiting");
	// Prefer the confirmation page while a decision is pending; otherwise show the live preview.
	const active: PptServiceInfo | undefined =
		awaitingConfirm && confirmService ? confirmService : (previewService ?? confirmService);

	if (!active) {
		return (
			<section className="ppt-card flex items-start gap-3 px-4 py-3.5">
				<span className="ppt-inset flex size-9 shrink-0 items-center justify-center rounded-[6px] text-[var(--ppt-ink-faint)]" aria-hidden="true">
					<span className="icon-[solar--monitor-bold] text-[16px]" />
				</span>
				<div className="min-w-0">
					<p className="text-[13px] font-semibold text-[var(--ppt-ink)]">{t("service.none.title")}</p>
					<p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--ppt-ink-faint)]">{t("service.none.hint")}</p>
				</div>
			</section>
		);
	}

	const isConfirm = active.kind === "confirm";
	const stageNumber = typeof project.confirm.activeStage === "number" ? project.confirm.activeStage : null;
	return (
		<section
			aria-label={isConfirm ? t("service.title.confirming") : t("service.title.preview")}
			className="ppt-card p-4 sm:p-5"
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex min-w-0 items-start gap-3">
					<span className="ppt-inset flex size-9 shrink-0 items-center justify-center rounded-[6px] text-[var(--ppt-accent)]" aria-hidden="true">
						<span className="icon-[solar--monitor-bold] text-[16px]" />
					</span>
					<div className="min-w-0">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-[13px] font-bold tracking-tight text-[var(--ppt-ink)]">
								{isConfirm ? t("service.title.confirming") : t("service.title.preview")}
							</h2>
							<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium leading-none text-emerald-600 dark:text-emerald-400">
								<span className="ppt-live-dot size-1.5 rounded-full bg-current" aria-hidden="true" />
								{t("service.live")}
							</span>
							{stageNumber ? (
								<span className="ppt-inset rounded px-2 py-0.5 text-[11px] font-medium leading-none text-[var(--ppt-ink-faint)]">
									{t("service.stage", { stage: stageNumber })}
								</span>
							) : null}
						</div>
						<p className="mt-1 max-w-xl text-[11.5px] leading-relaxed text-[var(--ppt-ink-faint)]">
							{isConfirm ? t("service.confirmHint") : t("service.previewHint")}
						</p>
					</div>
				</div>
				<a
					href={active.url}
					target="_blank"
					rel="noreferrer"
					className="ppt-btn ppt-btn-secondary ppt-btn-sm"
				>
					<span className="icon-[solar--export-bold] text-[14px]" aria-hidden="true" />
					{t("service.open")}
				</a>
			</div>
			<div className="ppt-inset mt-3 flex min-w-0 items-center gap-2 rounded-[6px] px-3 py-2">
				<span className="icon-[solar--link-bold] shrink-0 text-[14px] text-[var(--ppt-ink-faint)]" aria-hidden="true" />
				<code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-[var(--ppt-ink-soft)]" title={active.url}>
					{active.url}
				</code>
				<span className="hidden shrink-0 font-mono text-[11px] text-[var(--ppt-ink-faint)] sm:inline">
					{serviceHost(active.url)}
				</span>
			</div>
		</section>
	);
}
