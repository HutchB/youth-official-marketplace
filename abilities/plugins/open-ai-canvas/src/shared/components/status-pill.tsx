import { cn } from "@vetta-org/ui";
import type { JSX, ReactNode } from "react";

export type PillTone = "primary" | "success" | "warning" | "danger" | "muted";

const TONE: Record<PillTone, string> = {
	primary: "bg-primary/12 text-primary",
	success: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
	warning: "bg-amber-500/14 text-amber-700 dark:text-amber-400",
	danger: "bg-destructive/12 text-destructive",
	muted: "bg-muted text-muted-foreground",
};

/**
 * 状态胶囊：11px、圆角、12% 同色底。
 *
 * 用宿主的语义色而不是自造品牌色，深色下走 `emerald-400` 一档、浅色下走 600
 * 一档，和 gh-workbench 的标签胶囊同一套写法。
 */
export function StatusPill({
	children,
	tone = "muted",
	dot,
	className,
}: {
	children: ReactNode;
	tone?: PillTone;
	dot?: string;
	className?: string;
}): JSX.Element {
	return (
		<span
			className={cn(
				"inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full px-2 text-[11px] whitespace-nowrap",
				TONE[tone],
				className,
			)}
		>
			{dot ? <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dot)} /> : null}
			{children}
		</span>
	);
}
