import { cn } from "@vetta-org/ui";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from "react";

const TIP_WIDTH = 320;
const TIP_GAP = 8;

/**
 * 详情提示：卡片行内的圆形感叹号按钮，悬停/聚焦时从 portal 弹出一块毛玻璃卡片。
 *
 * 为什么不直接用 `title` 属性或行内说明文字：
 * - 原生 `title` 的显示时机、字体、语言都不由我们控制（截图里中文界面弹的是英文系统提示）；
 * - 行内说明把行高撑得不一致，两行截断又会吞掉后半句；
 * - 装在 `overflow-hidden` 的圆角卡片里会被裁掉，所以提示必须 portal 到 body 并 fixed 定位。
 */
export function InfoTip({ text, label }: { text: ReactNode; label?: string }): JSX.Element {
	const [open, setOpen] = useState(false);
	const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
	const buttonRef = useRef<HTMLButtonElement | null>(null);
	const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	const clearClose = useCallback(() => {
		if (closeTimer.current) clearTimeout(closeTimer.current);
		closeTimer.current = undefined;
	}, []);

	const place = useCallback(() => {
		const button = buttonRef.current;
		if (!button || typeof window === "undefined") return;
		const rect = button.getBoundingClientRect();
		const width = Math.min(TIP_WIDTH, window.innerWidth - 24);
		const left = Math.min(
			Math.max(12, rect.left + rect.width / 2 - width / 2),
			Math.max(12, window.innerWidth - width - 12),
		);
		const estimatedHeight = 120;
		const below = rect.bottom + TIP_GAP + estimatedHeight <= window.innerHeight;
		const top = below ? rect.bottom + TIP_GAP : Math.max(12, rect.top - TIP_GAP - estimatedHeight);
		setPos({ left, top, width });
	}, []);

	const show = useCallback(() => {
		clearClose();
		place();
		setOpen(true);
	}, [clearClose, place]);

	const scheduleHide = useCallback(() => {
		clearClose();
		closeTimer.current = setTimeout(() => setOpen(false), 140);
	}, [clearClose]);

	useEffect(() => () => clearClose(), [clearClose]);

	useEffect(() => {
		if (!open) return undefined;
		const onKey = (event: KeyboardEvent): void => {
			if (event.key === "Escape") setOpen(false);
		};
		const onScroll = (): void => setOpen(false);
		window.addEventListener("keydown", onKey);
		window.addEventListener("scroll", onScroll, true);
		window.addEventListener("resize", place);
		return () => {
			window.removeEventListener("keydown", onKey);
			window.removeEventListener("scroll", onScroll, true);
			window.removeEventListener("resize", place);
		};
	}, [open, place]);

	useLayoutEffect(() => {
		if (open) place();
	}, [open, place]);

	if (!text) return <></>;

	// 不 portal 到 body：插件 Tailwind 规则被宿主作用域包住，body 上拿不到样式。
	// 固定定位在 overflow-hidden 的圆角卡片里不会被裁剪（fixed 的包含块是视口）。
	const tooltip =
		open && pos ? (
			<div
				role="tooltip"
				onMouseEnter={clearClose}
				onMouseLeave={scheduleHide}
				style={{ left: pos.left, top: pos.top, width: pos.width, zIndex: 2147482000 }}
				className={cn(
					"fixed rounded-xl border border-border/50 px-3.5 py-2.5 text-[12px] leading-[1.6] text-foreground",
					"bg-background/70 shadow-[0_12px_34px_rgba(0,0,0,0.18)] backdrop-blur-xl",
					"whitespace-normal break-words",
				)}
			>
				{text}
			</div>
		) : null;

	return (
		<span
			className="inline-flex items-center"
			onMouseEnter={show}
			onMouseLeave={scheduleHide}
		>
			<button
				ref={buttonRef}
				type="button"
				aria-label={label ?? "详情"}
				onFocus={show}
				onBlur={scheduleHide}
				onClick={(event) => {
					event.preventDefault();
					event.stopPropagation();
					if (open) setOpen(false);
					else show();
				}}
				className={cn(
					"canvas-glass-circle inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-border/40",
					"text-[10px] leading-none font-semibold text-muted-foreground transition-colors",
					"hover:border-primary/50 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
				)}
			>
				i
			</button>
			{tooltip}
		</span>
	);
}

/**
 * 分区标题：标题 + 详情按钮，右侧只留极短的状态词。说明统一收进 InfoTip。
 */
export function SectionHeading({
	title,
	hint,
	status,
}: {
	title: string;
	hint?: ReactNode;
	/** 极短状态词（桥在线 / 还没登记到宿主），右对齐单行。 */
	status?: ReactNode;
}): JSX.Element {
	return (
		<div className="mb-2 flex min-w-0 items-center gap-2 px-0.5">
			<div className="flex min-w-0 flex-1 items-center gap-1.5">
				<h2 className="m-0 truncate text-[13px] font-semibold text-foreground">{title}</h2>
				{hint ? <InfoTip text={hint} label={`${title} 详情`} /> : null}
			</div>
			{status ? <span className="shrink-0 text-[11.5px] text-muted-foreground">{status}</span> : null}
		</div>
	);
}

/**
 * 一行设置 / 读数：左标题（+ 详情按钮），右动作或读数。
 * 描述文字不再撑在行内，统一收进标题旁的圆形详情按钮，悬停/聚焦查看完整内容。
 */
export function SettingRow({
	title,
	description,
	children,
	className,
}: {
	title: ReactNode;
	description?: ReactNode;
	children?: ReactNode;
	className?: string;
}): JSX.Element {
	return (
		<div className={cn("relative flex items-center justify-between gap-4 px-3.5 py-2.5", className)}>
			<div className="flex min-w-0 flex-1 items-center gap-1.5">
				<div className="min-w-0 truncate text-[13px] font-medium leading-[1.45] text-foreground">{title}</div>
				{description ? <InfoTip text={description} label="详情" /> : null}
			</div>
			{children ? (
				<div className="flex shrink-0 items-center gap-1.5">{children}</div>
			) : null}
		</div>
	);
}

/**
 * 数值胶囊：等宽数字 + 弱化单位。
 */
export function MetricPill({ value, unit, tone = "default" }: { value: ReactNode; unit?: string; tone?: "default" | "success" | "warning" | "danger" | "muted" }): JSX.Element {
	const TONE = {
		default: "bg-secondary text-foreground",
		success: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
		warning: "bg-amber-500/14 text-amber-700 dark:text-amber-400",
		danger: "bg-destructive/12 text-destructive",
		muted: "bg-secondary text-muted-foreground",
	} as const;
	return (
		<span className={cn("inline-flex h-[22px] items-baseline gap-1 rounded-md px-2", TONE[tone])}>
			<b className="font-mono text-[12.5px] font-semibold tabular-nums">{value}</b>
			{unit ? <i className="text-[10.5px] font-normal not-italic text-muted-foreground">{unit}</i> : null}
		</span>
	);
}
