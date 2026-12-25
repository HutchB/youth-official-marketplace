import type { WorkReport } from "../../domain/canvas-work-report.ts";

/**
 * 汇报的纯文本版（「复制汇报」按钮的内容）。
 *
 * 只组合调用方给的标签，不内置任何语言：卡片把 `t()` 的结果传进来。
 * 结构跟卡片一致——先读数，再逐步列出工作流，这样贴进聊天也看得出顺序。
 */
export interface WorkReportLabels {
	title: string;
	metrics: string;
	steps: string;
	canvasId(canvasId: string): string;
}

export function formatWorkReportMarkdown(report: WorkReport, labels: WorkReportLabels): string {
	const lines: string[] = [];
	lines.push(`## ${labels.title}`);
	lines.push("");
	lines.push(labels.metrics);

	if (report.steps.length > 0) {
		lines.push(`### ${labels.steps}`);
		for (const step of report.steps) {
			const target = step.title ?? step.nodeId ?? "";
			const state = step.status === "error" ? ` ✗ ${step.error ?? ""}`.trimEnd() : "";
			lines.push(`${step.index}. ${step.tool}${target ? ` · ${target}` : ""}${state}`);
		}
	}

	const canvases = report.canvases.filter((canvas) => canvas.actions > 0);
	if (canvases.length > 0) {
		lines.push("");
		for (const canvas of canvases) {
			lines.push(`- ${labels.canvasId(canvas.canvasId)} · ${canvas.nodes} · ${canvas.actions}`);
		}
	}
	return lines.join("\n").trimEnd();
}
