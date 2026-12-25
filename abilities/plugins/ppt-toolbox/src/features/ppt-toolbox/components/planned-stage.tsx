import type { PageDraft } from "../../../domain/page-draft";
import type { PptProjectInfo } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import { DRAFT_KIND_KEY, DRAFT_STATUS_ICON, DRAFT_STATUS_TONE, type Translate } from "../types";

interface PlannedStageProps {
	project: PptProjectInfo;
	draft: PageDraft;
	placementText: string;
	t: Translate;
	onEdit: () => void;
	onDelete: () => void;
}

export function PlannedStage({ project, draft, placementText, t, onEdit, onDelete }: PlannedStageProps) {
	return (
		<section className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-desk">
			<div className="relative flex shrink-0 items-start justify-between gap-4 px-5 pt-3.5">
				<div className="flex min-w-0 items-baseline gap-2.5">
					<span className="font-mono text-[13px] font-semibold text-primary">+</span>
					<span className="truncate text-[12.5px] text-muted">{t("ai.newTitle")}</span>
				</div>
				<div className="flex shrink-0 items-center gap-4 font-mono text-[11px] text-faint">
					{project.canvas ? (
						<span className="flex items-center gap-1.5">
							<span className="icon-[lucide--monitor] text-[12px]" aria-hidden="true" />
							{project.canvas}
						</span>
					) : null}
					<span className="flex items-center gap-1.5">
						<span className="icon-[lucide--map-pin] text-[12px]" aria-hidden="true" />
						{placementText}
					</span>
				</div>
			</div>

			<div className="relative flex min-h-0 flex-1 items-center justify-center px-6 py-4">
				<div className="flex w-[560px] max-w-full flex-col rounded-card bg-panel p-6">
					<div className="flex items-center gap-2">
						<span className="icon-[lucide--file-plus] text-[15px] text-primary" aria-hidden="true" />
						<span className="text-[12px] font-semibold text-foreground">
							{t("ai.draftCard", { kind: t(DRAFT_KIND_KEY[draft.kind]) })}
						</span>
						<span className={`ml-auto flex items-center gap-1.5 text-[11px] ${DRAFT_STATUS_TONE[draft.status]}`}>
							<span className={`${DRAFT_STATUS_ICON[draft.status]} text-[12px]`} aria-hidden="true" />
							{t(`ai.draftStatus.${draft.status}`)}
						</span>
					</div>
					<p className="mt-4 text-[16px] font-medium leading-[1.55] text-foreground">{draft.brief}</p>
					{draft.error ? (
						<p className="mt-3 flex items-start gap-1.5 rounded-lg bg-danger/10 px-3 py-2 text-[11.5px] leading-relaxed text-danger">
							<span className="icon-[lucide--triangle-alert] mt-0.5 text-[12px]" aria-hidden="true" />
							<span className="min-w-0 flex-1">{draft.error}</span>
						</p>
					) : null}
					<p className="mt-4 flex items-center gap-1.5 font-mono text-[11px] text-faint">
						<span className="icon-[lucide--map-pin] text-[12px]" aria-hidden="true" />
						{t("ai.draftPlacement", { placement: placementText })}
					</p>
					<p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] leading-relaxed text-faint">
						<span className="icon-[lucide--info] text-[12px]" aria-hidden="true" />
						{t("ai.draftEmpty")}
					</p>
					<div className="mt-5 flex items-center gap-2">
						<Button variant="primary" size="md" onClick={onEdit} className="flex-1 gap-1.5">
							<span className="icon-[lucide--pencil-line] text-[14px]" aria-hidden="true" />
							{t("ai.draftEdit")}
						</Button>
						<Button
							variant="secondary"
							size="md"
							onClick={onDelete}
							aria-label={t("ai.draftDelete")}
							title={t("ai.draftDelete")}
							className="w-9 gap-0 px-0 hover:text-danger"
						>
							<span className="icon-[lucide--trash-2] text-[15px]" aria-hidden="true" />
						</Button>
					</div>
				</div>
			</div>
		</section>
	);
}
