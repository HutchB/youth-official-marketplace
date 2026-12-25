import { useEffect, useMemo, type JSX } from "react";
import type { PluginToolCallSlotProps } from "@vetta-org/plugin-sdk";
import type { CanvasLedgerStore } from "../../../domain/canvas-action-ledger.ts";
import { buildWorkReport } from "../../../domain/canvas-work-report.ts";
import { CanvasWorkReportCard, type CanvasWorkReportActions } from "./canvas-work-report-card.tsx";
import { CanvasActionRow } from "./canvas-action-row.tsx";
import { useCanvasLedgerState } from "../use-canvas-work-report.ts";

/**
 * 会话回复行里的画布调用渲染器。
 *
 * 一张卡有两种形态，按「它是不是本轮最后一次画布调用」切换：
 *   · 锚点卡——整块工作汇报仪表板，落在回复末尾；
 *   · 其余——单行动作行。
 * 宿主逐卡挂载、不给轮次 id，所以「锚点」只能由账本算：`anchorToolCallId` 就是本轮
 * 最后一条画布条目的 toolCallId，卡片拿自己的 id 去比对。
 *
 * 卡片不许自己建条目：历史会话重放时旧卡会重新挂载，允许建条目就会把往轮的动作
 * 灌进当前轮。它只补 `result`（enrich），账本里没有这条 id 时是 no-op。
 */
export interface CanvasToolCallCardProps extends PluginToolCallSlotProps {
	ledger: CanvasLedgerStore;
	actions: CanvasWorkReportActions;
}

export function CanvasToolCallCard({
	toolCall,
	ledger,
	actions,
}: CanvasToolCallCardProps): JSX.Element {
	const state = useCanvasLedgerState(ledger);
	const report = useMemo(() => buildWorkReport(state), [state]);
	const entry = state.entries.find((candidate) => candidate.toolCallId === toolCall.toolCallId);

	// 在 effect 里补回执：渲染期间写 store 会触发 React 的「渲染中更新外部状态」警告，
	// 而这里补的是结果字段，晚一帧没有副作用。
	useEffect(() => {
		ledger.enrich(toolCall.toolCallId, toolCall.result, toolCall.status);
	}, [ledger, toolCall.toolCallId, toolCall.result, toolCall.status]);

	const isAnchor = report.hasActivity && report.anchorToolCallId === toolCall.toolCallId;
	if (isAnchor) {
		return <CanvasWorkReportCard report={report} actions={actions} />;
	}
	return <CanvasActionRow toolCall={toolCall} entry={entry} onOpenCanvas={actions.openCanvas} />;
}
