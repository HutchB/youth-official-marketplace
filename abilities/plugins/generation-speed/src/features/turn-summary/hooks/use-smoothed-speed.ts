import { useEffect, useRef, useState } from "react";
import { SPEED_SMOOTH_INTERVAL_MS, smoothSpeedStep } from "../../../domain/speed-smoothing";

/**
 * 把每 250ms 到达的实时速度压成每 500ms 才变一次的平滑读数。
 *
 * 进入 live 时立即显示当前值（不先闪一个空值），之后由 500ms 定时器拿最新目标做
 * 一次平滑步进；离开 live（结算、等待、工具执行、停更）立刻回到宿主给出的精确值。
 */
export function useSmoothedSpeed(target: number | null, active: boolean): number | null {
	const [smoothed, setSmoothed] = useState<number | null>(target);
	const targetRef = useRef(target);
	targetRef.current = target;
	const smoothedRef = useRef(smoothed);
	smoothedRef.current = smoothed;
	const wasActiveRef = useRef(false);

	useEffect(() => {
		if (!active) {
			wasActiveRef.current = false;
			return;
		}
		if (!wasActiveRef.current || (smoothedRef.current === null && target !== null)) {
			wasActiveRef.current = true;
			smoothedRef.current = target;
			setSmoothed(target);
		}
	}, [active, target]);

	useEffect(() => {
		if (!active) return;
		const id = setInterval(() => {
			const nextTarget = targetRef.current;
			if (nextTarget === null) {
				setSmoothed(null);
				return;
			}
			setSmoothed((previous) => smoothSpeedStep(previous, nextTarget));
		}, SPEED_SMOOTH_INTERVAL_MS);
		return () => clearInterval(id);
	}, [active]);

	return active && wasActiveRef.current ? smoothed : target;
}