import type { MesApprovalCount } from "../../../domain/mes-types.js";
import type { Translate } from "../../../shared/plugin-deps.js";
import { OverviewPanel } from "./overview-panel.js";

const KNOWN_TYPES = new Set([
	"itemrecpt",
	"miscrecpt",
	"issue",
	"rtissue",
	"recpt",
	"productsales",
	"rtsales",
	"miscissue",
	"rtvendor",
	"outsourceissue",
	"outsourcerecpt",
]);

/** 审批待办：来自审批中心 pending_counts（MCP 1.7+ 仍保留，替代已下线的 home_summary 待办）。 */
export function ApprovalsPanel({
	counts,
	t,
	onOpen,
}: {
	counts: Record<string, MesApprovalCount> | null;
	t: Translate;
	onOpen: (path?: string) => Promise<void>;
}) {
	const rows = counts
		? Object.entries(counts)
				.map(([key, value]) => ({ key, pending: value.pending, exec: value.exec }))
				.filter((row) => row.pending + row.exec > 0)
				.sort((left, right) => right.pending + right.exec - (left.pending + left.exec))
		: [];
	const total = rows.reduce((sum, row) => sum + row.pending + row.exec, 0);
	const shown = rows.slice(0, 6);
	const more = rows.length - shown.length;
	const labelOf = (key: string): string => (KNOWN_TYPES.has(key) ? t(`approvalTypes.${key}`) : key);

	return (
		<OverviewPanel
			title={t("dashboard.approvals")}
			badge={
				total > 0 ? (
					<span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold tabular-nums text-accent-foreground">
						{t("dashboard.approvalsBadge", { count: total })}
					</span>
				) : null
			}
			caption={t("dashboard.approvalsSub")}
		>
			{rows.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 pb-8 pt-4 text-center">
					<span className="icon-[solar--checklist-linear] text-xl text-muted-foreground opacity-50" />
					<p className="text-[12px] text-muted-foreground">
						{t(counts ? "dashboard.approvalsEmpty" : "dashboard.approvalsUnavailable")}
					</p>
				</div>
			) : (
				<div className="grid grid-cols-1 gap-0.5 px-2 pb-2 pt-1.5 md:grid-cols-2">
					{shown.map((row) => (
						<button
							key={row.key}
							type="button"
							onClick={() => void onOpen("/mes/wm/docaudit")}
							className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted"
						>
							<span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-foreground">{labelOf(row.key)}</span>
							{row.pending > 0 ? (
								<span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-accent-foreground">
									{t("dashboard.approvalPendingCount", { count: row.pending })}
								</span>
							) : null}
							{row.exec > 0 ? (
								<span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
									{t("dashboard.approvalExecCount", { count: row.exec })}
								</span>
							) : null}
						</button>
					))}
					{more > 0 ? (
						<div className="px-2.5 py-2 text-[11px] text-muted-foreground">
							{t("dashboard.approvalsMore", { count: more })}
						</div>
					) : null}
				</div>
			)}
		</OverviewPanel>
	);
}
