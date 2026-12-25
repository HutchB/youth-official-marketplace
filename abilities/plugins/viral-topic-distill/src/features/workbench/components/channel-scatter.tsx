import type { ReactElement } from "react";
import type { VideoItem } from "../../../domain/types";
import { fmt, mmss } from "../../../domain/format";

/** 频道蒸馏散点图：横轴时长（分钟），纵轴播放量（对数），对齐参考工作台的可视化。 */
export function ChannelScatter({ items }: { items: readonly VideoItem[] }): ReactElement {
  const points = items.filter((v) => (v.dur ?? 0) > 0 && (v.views ?? 0) > 0);
  if (!points.length) return <div className="rounded-xl bg-[var(--vt-inset)] px-3 py-8 text-center text-[12px] text-muted-foreground">暂无可绘制的视频时长 / 播放数据</div>;
  const W = 640;
  const H = 230;
  const pad = { l: 48, r: 16, t: 16, b: 30 };
  const maxDur = Math.max(...points.map((v) => v.dur ?? 0), 60);
  const logs = points.map((v) => Math.log10(v.views ?? 1));
  const minLog = Math.max(0, Math.min(...logs) - 0.4);
  const maxLog = Math.max(minLog + 1, Math.max(...logs) + 0.4);
  const x = (dur: number) => pad.l + (dur / maxDur) * (W - pad.l - pad.r);
  const y = (views: number) => H - pad.b - ((Math.log10(Math.max(1, views)) - minLog) / (maxLog - minLog)) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: 4 }, (_, i) => minLog + ((maxLog - minLog) * i) / 3);
  return (
    <div className="overflow-hidden rounded-xl bg-[var(--vt-inset)] p-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="频道视频时长与播放量散点图">
        {ticks.map((tick, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(10 ** tick)} y2={y(10 ** tick)} stroke="currentColor" strokeOpacity="0.12" />
            <text x={pad.l - 6} y={y(10 ** tick) + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.55">{fmt(10 ** tick)}</text>
          </g>
        ))}
        {[0, maxDur * 0.25, maxDur * 0.5, maxDur * 0.75, maxDur].map((tick, i) => (
          <text key={i} x={x(tick)} y={H - 10} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.55">{Math.round(tick / 60)} 分</text>
        ))}
        {points.map((v, i) => {
          const short = (v.dur ?? 0) < 400;
          return (
            <circle key={i} cx={x(v.dur ?? 0)} cy={y(v.views ?? 1)} r={short ? 5 : 4} fill={short ? "var(--primary)" : "var(--muted-foreground)"} fillOpacity={short ? 0.85 : 0.6}>
              <title>{v.title} · {fmt(v.views)} 播放 · {mmss(v.dur)}</title>
            </circle>
          );
        })}
      </svg>
      <div className="flex gap-4 px-2 pb-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><i className="size-2 rounded-full bg-primary" /> 7 分钟以内</span>
        <span className="inline-flex items-center gap-1"><i className="size-2 rounded-full bg-muted-foreground/60" /> 更长视频</span>
      </div>
    </div>
  );
}
