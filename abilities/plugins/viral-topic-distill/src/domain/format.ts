export const escHtml = (value: unknown): string =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

export function fmt(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "–";
  if (Math.abs(value) >= 1e8) return `${(value / 1e8).toFixed(1)} 亿`;
  if (Math.abs(value) >= 1e4) return `${(value / 1e4).toFixed(value >= 1e5 ? 0 : 1)} 万`;
  return String(Math.round(value));
}

export function mmss(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function list(value: string): string[] {
  return value
    .split(/[,，、\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  if (!sorted.length) return 0;
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export function dedupeBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function parseCount(text: string | undefined | null): number | undefined {
  if (!text) return undefined;
  const raw = String(text).replace(/,/g, "").trim();
  const num = parseFloat(raw.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(num)) return undefined;
  if (/亿/.test(raw)) return Math.round(num * 1e8);
  if (/万/.test(raw)) return Math.round(num * 1e4);
  if (/[kK]/.test(raw)) return Math.round(num * 1000);
  if (/[mM]/.test(raw)) return Math.round(num * 1e6);
  return Math.round(num);
}

export function parseDuration(text: string | undefined | null): number | null {
  if (!text) return null;
  const parts = String(text).split(":").map((part) => Number(part.replace(/\D/g, "")));
  if (!parts.length || parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 2) return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
  if (parts.length === 3) return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
  return null;
}

export function urlIn(text: string): string {
  const m = String(text || "").match(/https?:\/\/[^\s，。！？、"'<>「」【】（）()]+/i);
  return m ? m[0].replace(/[.,;:!?]+$/, "") : "";
}

export const RP_HOST: ReadonlyArray<readonly [RegExp, string]> = [
  [/douyin\.com|iesdouyin/, "抖音"],
  [/xiaohongshu\.com|xhslink\.com/, "小红书"],
  [/tiktok\.com/, "TikTok"],
  [/(^|\.)x\.com|twitter\.com/, "X"],
  [/bilibili\.com|b23\.tv/, "B 站"],
  [/youtube\.com|youtu\.be/, "YouTube"],
  [/weixin\.qq\.com|channels\.weixin/, "视频号"],
  [/instagram\.com/, "Instagram"],
  [/kuaishou\.com/, "快手"],
  [/weibo\.(com|cn)/, "微博"],
  [/reddit\.com/, "Reddit"],
  [/threads\.(net|com)/, "Threads"],
  [/linkedin\.com/, "LinkedIn"],
  [/lemon8-app\.com|lemon8/, "Lemon8"],
];

export function guessPlatform(url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return "原帖";
  }
  return RP_HOST.find(([re]) => re.test(host))?.[1] ?? "原帖";
}
