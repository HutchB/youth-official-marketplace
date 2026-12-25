import { useEffect, useState, type ReactElement } from "react";
import { Button } from "../../../shared/components/button";

/** 流光进度卡片：用于封面 / 分镜图 / 视频 / 配图的生成中与失败重试状态。 */
export function FlowProgress({
  label,
  phase,
  progress,
  startedAt,
  error,
  compact = false,
  onRetry,
  onCancel,
  onMinimize,
}: {
  label: string;
  phase?: string;
  progress: number;
  startedAt?: number;
  error?: string | null;
  compact?: boolean;
  onRetry?: () => void;
  onCancel?: () => void;
  onMinimize?: () => void;
}): ReactElement {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
  const pct = error ? 0 : Math.round(Math.max(0.02, Math.min(1, progress)) * 100);
  if (error) {
    return (
      <div className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-600 dark:text-red-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 break-words"><b>{label}失败：</b>{error}</span>
          {onRetry ? (
            <Button size="sm" variant="secondary" onClick={onRetry}>重试</Button>
          ) : null}
        </div>
      </div>
    );
  }
  return (
    <div className={`vt-flow-card rounded-xl px-3 py-2.5 ${compact ? "" : "sm:px-4"}`} role="status" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <span className="vt-flow-dot inline-flex size-2 rounded-full bg-primary" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-bold text-foreground">{label}</span>
        <span className="shrink-0 font-mono text-[12px] text-primary">{pct}%</span>
        {startedAt ? <span className="shrink-0 font-mono text-[11px] text-muted-foreground">已用时 {elapsed}s</span> : null}
        {onMinimize ? (
          <Button size="sm" variant="ghost" title="最小化到顶部按钮（后台继续生成）" aria-label="最小化生成进度" onClick={onMinimize}>最小化</Button>
        ) : null}
        {onCancel ? (
          <Button size="sm" variant="ghost" onClick={onCancel}>取消</Button>
        ) : null}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--vt-well)]">
        <div className="vt-flow-bar h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="min-w-0 truncate">{phase || "模型生成中…"}</span>
        <span className="shrink-0">进度实时更新，可离开页面稍后查看结果</span>
      </div>
    </div>
  );
}
