import type { RemakeShot } from "./types";

/** 一条字幕/台词时间轴（秒），用于逐镜头方案的字幕与音效节拍检查。 */
export interface SubtitleCue {
  index: number;
  start: number;
  end: number;
  text: string;
}

export type CueIssueKind = "overlap" | "too-short" | "too-long" | "fast-reading" | "empty" | "large-gap";

export interface CueIssue {
  cue: number;
  kind: CueIssueKind;
  message: string;
}

export interface CueBudgetOptions {
  /** 单条字幕最短停留秒数（默认 1s）。 */
  minDuration?: number;
  /** 单条字幕最长停留秒数（默认 12s）。 */
  maxDuration?: number;
  /** 中文+英文阅读速度上限（字符/秒，默认 9）。 */
  maxCharsPerSecond?: number;
  /** 相邻镜头之间允许的最大空档秒数（默认 0，不检查空档）。 */
  maxGap?: number;
}

const DEFAULTS: Required<CueBudgetOptions> = { minDuration: 1, maxDuration: 12, maxCharsPerSecond: 9, maxGap: 0 };

function spokenLength(text: string): number {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = (text.replace(/[\u4e00-\u9fff]/g, " ").match(/[A-Za-z0-9']+/g) ?? []).length;
  return cjk + latin * 2;
}

/** 按镜头时长把逐镜头台词/字幕拼成连续时间轴（语速预算与导出/合成同一口径）。 */
export function cuesFromShots(shots: readonly RemakeShot[]): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  let at = 0;
  for (const shot of shots) {
    const duration = Math.max(1, shot.seconds ?? 3);
    const text = (shot.subtitle || shot.dialogue || "").trim();
    if (text) cues.push({ index: cues.length, start: at, end: at + duration, text });
    at += duration;
  }
  return cues;
}

/** 检查字幕时序：重叠、过短、过长、语速过快、空文本、过大空档。 */
export function checkCueTiming(cues: readonly SubtitleCue[], options: CueBudgetOptions = {}): CueIssue[] {
  const limits = { ...DEFAULTS, ...options };
  const issues: CueIssue[] = [];
  let previousEnd: number | null = null;
  for (const cue of cues) {
    const duration = cue.end - cue.start;
    if (duration <= 0) issues.push({ cue: cue.index + 1, kind: "too-short", message: `第 ${cue.index + 1} 条字幕时长为 ${duration.toFixed(2)}s` });
    else if (duration < limits.minDuration) issues.push({ cue: cue.index + 1, kind: "too-short", message: `第 ${cue.index + 1} 条字幕仅 ${duration.toFixed(2)}s（建议 ≥ ${limits.minDuration}s）` });
    if (duration > limits.maxDuration) issues.push({ cue: cue.index + 1, kind: "too-long", message: `第 ${cue.index + 1} 条字幕停留 ${duration.toFixed(2)}s（建议 ≤ ${limits.maxDuration}s）` });
    if (!cue.text.trim()) issues.push({ cue: cue.index + 1, kind: "empty", message: `第 ${cue.index + 1} 条字幕没有文字` });
    else if (duration > 0) {
      const cps = spokenLength(cue.text) / duration;
      if (cps > limits.maxCharsPerSecond) {
        issues.push({ cue: cue.index + 1, kind: "fast-reading", message: `第 ${cue.index + 1} 条字幕语速约 ${cps.toFixed(1)} 字/秒（建议 ≤ ${limits.maxCharsPerSecond}，需加时长或拆句）` });
      }
    }
    if (previousEnd !== null) {
      if (cue.start < previousEnd - 0.001) {
        issues.push({ cue: cue.index + 1, kind: "overlap", message: `第 ${cue.index + 1} 条字幕与上一条重叠 ${(previousEnd - cue.start).toFixed(2)}s` });
      } else if (limits.maxGap > 0 && cue.start - previousEnd > limits.maxGap) {
        issues.push({ cue: cue.index + 1, kind: "large-gap", message: `第 ${cue.index + 1} 条字幕前有 ${(cue.start - previousEnd).toFixed(2)}s 空档` });
      }
    }
    previousEnd = Math.max(previousEnd ?? cue.end, cue.end);
  }
  return issues;
}

/** 按台词长度估算镜头秒数（与自动配时同口径）：约 4 字/秒中文、2.6 词/秒英文，限制 2–20s。 */
export function estimateShotSeconds(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 3;
  return Math.min(20, Math.max(2, Math.ceil(spokenLength(trimmed) / 4 + 0.6)));
}

/** 把一组字幕文本均匀铺到给定总时长内（用于让过快的字幕自动获得更多停留时间）。 */
export function distributeCueDuration(texts: readonly string[], totalSeconds: number): number[] {
  if (!texts.length) return [];
  const weights = texts.map((t) => Math.max(1, spokenLength(t)));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const total = Math.max(totalSeconds, texts.length * DEFAULTS.minDuration);
  return weights.map((w) => Math.max(DEFAULTS.minDuration, Math.round(((w / totalWeight) * total) * 10) / 10));
}
