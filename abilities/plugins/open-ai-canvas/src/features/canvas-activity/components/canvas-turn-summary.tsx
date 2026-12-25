import type { JSX } from "react";
import { useActiveConversation } from "@vetta-org/plugin-sdk";
import type { CanvasLedgerStore } from "../../../domain/canvas-action-ledger.ts";
import { CanvasWorkReportCard, type CanvasWorkReportActions } from "./canvas-work-report-card.tsx";
import { useCanvasLedgerState, useCanvasWorkReport } from "../use-canvas-work-report.ts";

/**
 * 会话页底部的兜底汇报。
 *
 * 正常路径下汇报画在锚点卡上，这里什么都不显示——两处都画就是 0.1.59 那份重复。
 * 只有当宿主没有给出轮次事件（旧宿主、插件在轮次中途激活）时，锚点无法判定，
 * 才退回到这里渲染同一份仪表板，并在卡片里标明「统计不完整」。
 *
 * 另外两道闸（0.1.61 补）：账本必须属于**当前**会话，且本轮真的有画布动作。
 * 0.1.59 的教训是卡片在无关项目的会话里也冒出来——那是全局时间窗的锅；现在数据
 * 按会话隔离，这里再把「会话对不上」显式挡掉，宿主订阅回放还没到时也不会串台。
 */
export function CanvasTurnSummary({
	ledger,
	actions,
}: {
	ledger: CanvasLedgerStore;
	actions: CanvasWorkReportActions;
}): JSX.Element | null {
	const active = useActiveConversation();
	const state = useCanvasLedgerState(ledger);
	const report = useCanvasWorkReport(ledger);

	if (!report.hasActivity) return null;
	// 账本属于别的会话：绝不把别人项目里的动作画到这段对话下面。
	if (state.session && active?.id && active.id !== state.session) return null;
	// 有锚点卡可挂时不再重复一份。
	if (report.turnEventsSeen) return null;
	return <CanvasWorkReportCard report={report} actions={actions} />;
}
