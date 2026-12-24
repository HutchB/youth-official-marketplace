import { useState } from "react";
import type { MesTool } from "../../../domain/mes-types.js";
import { toolOperations } from "../../../domain/tool-catalog.js";
import type { Translate } from "../../../shared/plugin-deps.js";
import { OperationBadge } from "./operation-badge.js";

/** 工具清单中的单条工具：名称 + 操作标签 + 完整首段说明，长说明可展开。 */
export function ToolRow({ tool, t }: { tool: MesTool; t: Translate }) {
	const [expanded, setExpanded] = useState(false);
	const operations = toolOperations(tool);
	const description = tool.description?.trim() ?? "";
	const [firstParagraph, ...rest] = description.split(/\n\s*\n/);
	const hasMore = rest.length > 0 && rest.join("\n\n").trim().length > 0;

	return (
		<div className="border-t border-border px-4 py-2.5 transition-colors hover:bg-muted">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<span className="font-mono text-[12px] font-semibold text-foreground">{tool.name}</span>
				<span className="flex flex-wrap items-center gap-1">
					{operations.map((operation) => (
						<OperationBadge key={operation} operation={operation} t={t} />
					))}
				</span>
				{hasMore ? (
					<button
						type="button"
						className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-primary"
						onClick={() => setExpanded((value) => !value)}
					>
						{expanded ? t("tools.collapse") : t("tools.expand")}
						<span
							className={`icon-[solar--alt-arrow-down-linear] text-[12px] transition-transform ${expanded ? "rotate-180" : ""}`}
						/>
					</button>
				) : null}
			</div>
			<p className="mt-1 break-words text-[12px] leading-[18px] text-muted-foreground">
				{firstParagraph || tool.name}
			</p>
			{hasMore && expanded ? (
				<pre className="mes-scroll mt-1.5 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2.5 font-mono text-[11px] leading-5 text-foreground">
					{rest.join("\n\n")}
				</pre>
			) : null}
		</div>
	);
}
