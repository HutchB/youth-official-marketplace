import type { CanvasState } from "../../runtime.ts";
import type { PillTone } from "../../shared/components/status-pill.tsx";

/** 阶段 → 胶囊色。四处（工具条、诊断、运行卡）共用这一份映射。 */
export const PHASE_TONE: Record<CanvasState["phase"], PillTone> = {
	idle: "muted",
	installing: "warning",
	starting: "warning",
	running: "success",
	stopping: "muted",
	error: "danger",
};

/** 阶段 → 语义色点。胶囊底色之外的地方用它标「活着没有」。 */
export const PHASE_DOT: Record<CanvasState["phase"], string> = {
	idle: "bg-muted-foreground",
	installing: "bg-amber-500",
	starting: "bg-amber-500",
	running: "bg-emerald-500",
	stopping: "bg-muted-foreground",
	error: "bg-destructive",
};

export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
	const units = ["B", "KB", "MB", "GB"];
	let value = bytes;
	let index = 0;
	while (value >= 1024 && index < units.length - 1) {
		value /= 1024;
		index += 1;
	}
	return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function formatEta(seconds: number): string | undefined {
	if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
	if (seconds < 60) return `${Math.round(seconds)}s`;
	return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
}

/**
 * 「已登记媒体模型」的读数。
 *
 * undefined 表示本次会话还没登记过，和「登记了 0 个」是两件事：前者显示 0
 * 会让人以为登记过又清空了，所以这里退回破折号。
 */
export function formatRegisteredMedia(count: number | undefined): string {
	return typeof count === "number" ? String(count) : "—";
}

