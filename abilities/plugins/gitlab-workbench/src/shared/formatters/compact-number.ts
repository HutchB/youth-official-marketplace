/** `12.3k` for counts that would otherwise push the row. */
export function compactNumber(value: number, locale: string): string {
    if (!Number.isFinite(value)) return "—";
    if (Math.abs(value) < 1000) return String(value);
    return new Intl.NumberFormat(locale === "zh" ? "zh-CN" : locale, { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
