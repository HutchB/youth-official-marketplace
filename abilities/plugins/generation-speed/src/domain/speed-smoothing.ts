/**
 * 顶栏实时速度的平滑参数。
 *
 * 宿主每 250ms 推一次最近 2 秒窗口速度，直接上屏会让读数在相邻采样间来回跳，
 * 旁边文字跟着左右抖。这里改成最多每 500ms 追一次最新目标，并按比例平滑逼近；
 * 目标与当前显示相差不到 2 tok/s 时保持不动，避免末位来回改。
 */
export const SPEED_SMOOTH_INTERVAL_MS = 500;
export const SPEED_SMOOTH_FACTOR = 0.4;
export const SPEED_SMOOTH_DEADBAND = 2;

/** 一次平滑步进：不越过目标，也不产生负数。 */
export function smoothSpeedStep(previous: number | null, target: number): number {
	if (!Number.isFinite(target)) return previous ?? 0;
	if (previous === null || !Number.isFinite(previous)) return Math.max(0, target);
	// 0 是「停顿」的有效读数，不能被死区吃掉：只有两端都不是 0 时才按死区保持不动。
	if (Math.abs(target - previous) <= SPEED_SMOOTH_DEADBAND && previous !== 0 && target !== 0) return previous;
	const next = Math.max(0, previous + (target - previous) * SPEED_SMOOTH_FACTOR);
	return Math.abs(target - next) < 0.5 ? target : next;
}