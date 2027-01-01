import { type ReactElement, type ReactNode, useEffect, useRef } from "react";
import type { LogLevel } from "../../../domain/vercel-types";

const LEVEL_TEXT: Record<LogLevel, string> = {
	error: "text-red-600 dark:text-red-400",
	warning: "text-amber-600 dark:text-amber-400",
	info: "text-foreground/80",
};

export function LogLine({
	time,
	level,
	children,
}: {
	time: string;
	level: LogLevel;
	children: ReactNode;
}): ReactElement {
	return (
		<div className={`flex gap-3 px-4 hover:bg-foreground/[0.03] ${LEVEL_TEXT[level]}`}>
			<span className="shrink-0 select-none tabular-nums text-muted-foreground/50">{time}</span>
			<span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{children}</span>
		</div>
	);
}

/** Scrolling log area. With `follow`, it stays at the end until the user scrolls up. */
export function LogScroller({
	label,
	follow = false,
	version,
	children,
}: {
	label: string;
	follow?: boolean;
	/** Changes when there is something new to scroll to. */
	version?: number;
	children: ReactNode;
}): ReactElement {
	const element = useRef<HTMLDivElement>(null);
	const atEnd = useRef(true);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `version` is what announces new lines.
	useEffect(() => {
		if (follow && atEnd.current && element.current) element.current.scrollTop = element.current.scrollHeight;
	}, [follow, version]);
	return (
		<div
			ref={element}
			role="log"
			aria-label={label}
			aria-live="off"
			onScroll={({ currentTarget }) => {
				atEnd.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 32;
			}}
			className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4 font-mono text-[11.5px] leading-[1.6]"
		>
			{children}
		</div>
	);
}
