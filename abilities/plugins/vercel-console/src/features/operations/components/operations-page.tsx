import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import type { ReactElement } from "react";
import type { ConsoleDeck, WorkspaceParams } from "../../../console-deck";
import { isOpen } from "../../../domain/operation-gate";
import { EmptyState } from "../../../shared/components/empty-state";
import { SectionHeading } from "../../../shared/components/section-heading";
import { StatusDot } from "../../../shared/components/status-dot";
import { formatDateTime } from "../../../shared/formatters/local-time";
import { useObservable } from "../../../shared/state/observable";
import { TONE_TEXT } from "../../../shared/state/tone";
import { ApprovalPanel, STATUS_TONE } from "../../approvals/components/approval-panel";

/** Requests waiting for the user, and everything that was changed from Youth before. */
export function OperationsPage({ deck, params }: { deck: ConsoleDeck; params: WorkspaceParams }): ReactElement {
	const { t, locale } = useTranslation();
	const records = useObservable(deck.gate.records);
	const open = records.filter(isOpen);
	const closed = records.filter((record) => !isOpen(record));
	if (!records.length)
		return (
			<EmptyState
				icon="icon-[solar--history-linear]"
				title={t("operations.empty")}
				detail={t("operations.emptyDetail")}
			/>
		);
	return (
		<div className="h-full overflow-y-auto">
			<div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-4">
				{open.length ? (
					<section>
						<SectionHeading title={t("operations.open")} count={open.length} />
						<div className="flex flex-col gap-6 pt-3">
							{open.map((record) => (
								<ApprovalPanel key={record.id} deck={deck} record={record} />
							))}
						</div>
					</section>
				) : null}
				{closed.length ? (
					<section>
						<SectionHeading title={t("operations.history")} count={closed.length}>
							<Button size="xs" variant="ghost" onClick={() => deck.gate.clearHistory()}>
								{t("operations.clear")}
							</Button>
						</SectionHeading>
						<div className="flex flex-col pt-1">
							{closed.map((record) => {
								const tone = STATUS_TONE[record.status];
								return (
									<details key={record.id} open={record.id === params.operation} className="group">
										<summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-lg px-2 py-2 text-[12.5px] outline-none hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring">
											<StatusDot tone={tone} />
											<span className="shrink-0 font-medium text-foreground/90">{t(`operation.${record.kind}`)}</span>
											<span className="min-w-0 flex-1 truncate text-muted-foreground">
												{record.project.name} · {record.target}
											</span>
											<span className={`shrink-0 text-[11px] ${TONE_TEXT[tone]}`}>
												{t(`approval.status.${record.status}`)}
											</span>
											<span className="shrink-0 text-[11px] tabular-nums text-muted-foreground/70">
												{formatDateTime(record.requestedAt, locale)}
											</span>
										</summary>
										<div className="px-6 pb-4 pt-1">
											<ApprovalPanel deck={deck} record={record} />
										</div>
									</details>
								);
							})}
						</div>
					</section>
				) : null}
			</div>
		</div>
	);
}
