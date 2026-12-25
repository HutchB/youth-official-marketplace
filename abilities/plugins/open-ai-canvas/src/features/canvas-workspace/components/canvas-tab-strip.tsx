import { useTranslation } from "@vetta-org/plugin-sdk";
import { cn } from "@vetta-org/ui";
import type { JSX } from "react";

export const CANVAS_TABS = ["overview", "models", "tools", "diagnostics"] as const;
export type CanvasTab = (typeof CANVAS_TABS)[number];

/**
 * 分段控件，只交出控件本体，位置由页头那一行决定。
 *
 * 上一版它自己占一条通栏：`px-4 pt-3` 贴窗口左边缘，而正文是居中的窄列，
 * 于是分区条与内容永远差着一段左边距。现在它和标题同处一行、靠右对齐。
 */
export function CanvasTabStrip({
	active,
	onChange,
}: {
	active: CanvasTab;
	onChange: (tab: CanvasTab) => void;
}): JSX.Element {
	const { t } = useTranslation();
	return (
		<div role="tablist" aria-label={t("view.label")} className="inline-flex shrink-0 gap-0.5 rounded-lg bg-secondary p-1">
			{CANVAS_TABS.map((tab) => {
				const on = tab === active;
				return (
					<button
						key={tab}
						type="button"
						role="tab"
						aria-selected={on}
						onClick={() => onChange(tab)}
						className={cn(
							"inline-flex h-8 items-center rounded-md px-3.5 text-[12.5px] transition-colors",
							on ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
						)}
					>
						{t(`tab.${tab}`)}
					</button>
				);
			})}
		</div>
	);
}
