/** `3 min ago` / `2026-11-30` — short enough for a list row. */
export function relativeTime(iso: string | null | undefined, locale: string): string {
    if (!iso) return "";
    const then = Date.parse(iso);
    if (!Number.isFinite(then)) return "";
    const diff = Date.now() - then;
    const minutes = Math.round(diff / 60_000);
    const formatter = new Intl.RelativeTimeFormat(locale === "zh" ? "zh-CN" : locale, { numeric: "auto" });
    if (Math.abs(minutes) < 60) return formatter.format(-minutes, "minute");
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return formatter.format(-hours, "hour");
    const days = Math.round(hours / 24);
    if (Math.abs(days) < 30) return formatter.format(-days, "day");
    return new Date(then).toLocaleDateString(locale === "zh" ? "zh-CN" : locale, { year: "numeric", month: "short", day: "numeric" });
}

/** Milliseconds → `1 m 20 s`, for job durations. */
export function formatDuration(ms: number | null | undefined): string {
    if (!ms || !Number.isFinite(ms) || ms <= 0) return "";
    const total = Math.round(ms / 1000);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes ? `${minutes} m ${seconds} s` : `${seconds} s`;
}
