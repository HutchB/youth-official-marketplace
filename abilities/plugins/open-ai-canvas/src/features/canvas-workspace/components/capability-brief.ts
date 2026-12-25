import type { ToolSummary } from "../../../runtime.ts";

/**
 * 给智能体看的工具简报：一行一条「工具名 + 一句话说明」。
 *
 * 抽成独立文件是因为两个面板都要用（能力页显示、诊断页导出），原本各自内联一份，
 * 改文案时容易只改一处。
 */
export function briefText(items: ToolSummary[] | undefined, header: string, describe: (tool: ToolSummary) => string): string {
	const lines = [header];
	for (const item of items ?? []) lines.push(`- ${item.name}: ${describe(item)}`);
	return lines.join("\n");
}

/** 优先用目录里的说明；没有就退回工具名本身，不编造能力。 */
export function describeTool(tool: ToolSummary, translate: (key: string) => string): string {
	const fromCatalog = tool.description?.trim();
	if (fromCatalog) return fromCatalog;
	const translated = translate(`tools.desc.${tool.name}`);
	return translated === `tools.desc.${tool.name}` ? tool.name : translated;
}
