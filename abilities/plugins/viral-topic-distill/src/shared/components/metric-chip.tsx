import type { ReactElement, ReactNode } from "react";

export type MetricTone = "accent" | "emerald" | "amber" | "sky" | "violet" | "neutral";

const TONE: Record<MetricTone, string> = {
  accent: "bg-primary/12 text-primary dark:bg-primary/15 dark:text-primary",
  emerald: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  sky: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  violet: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
  neutral: "bg-[var(--vt-well)] text-foreground/85",
};

/** 数字指标 chip：计数、名次、时长、互动数据统一高亮成彩色小胶囊。 */
export function MetricChip({ children, tone = "accent", className = "" }: { children: ReactNode; tone?: MetricTone; className?: string }): ReactElement {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none font-bold tabular-nums ${TONE[tone]} ${className}`}>
      {children}
    </span>
  );
}
