import type { ReactNode } from "react";

/** 概览面板的统一外壳：标题、计数徽标、口径说明/操作区与内容。 */
export function OverviewPanel({
	title,
	badge,
	caption,
	action,
	className,
	children,
}: {
	title: string;
	badge?: ReactNode;
	caption?: ReactNode;
	action?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<section className={`flex min-w-0 flex-col rounded-xl border border-border bg-card ${className ?? ""}`}>
			<div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-1 pt-3.5">
				<div className="flex min-w-0 items-center gap-2">
					<h2 className="text-[13px] font-semibold text-foreground">{title}</h2>
					{badge}
				</div>
				{action ?? (caption ? <span className="text-[11px] text-muted-foreground">{caption}</span> : null)}
			</div>
			{children}
		</section>
	);
}
