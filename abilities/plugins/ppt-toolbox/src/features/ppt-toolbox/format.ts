export function formatBytes(size: number): string {
	if (!Number.isFinite(size) || size <= 0) return "0 B";
	if (size < 1024) return `${size} B`;
	if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`;
	return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTimestamp(timestamp: number, locale: string): string {
	if (!Number.isFinite(timestamp) || timestamp <= 0) return "";
	try {
		return new Intl.DateTimeFormat(locale || undefined, {
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		}).format(new Date(timestamp));
	} catch {
		return new Date(timestamp).toLocaleString();
	}
}

export function serviceHost(url: string): string {
	try {
		const parsed = new URL(url);
		return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
	} catch {
		return url;
	}
}

export function formatClock(timestamp: number, locale: string): string {
	if (!Number.isFinite(timestamp) || timestamp <= 0) return "";
	try {
		return new Intl.DateTimeFormat(locale || undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(timestamp));
	} catch {
		return new Date(timestamp).toLocaleTimeString();
	}
}
