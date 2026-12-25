import { useTranslation } from "@vetta-org/plugin-sdk";
import type { JSX } from "react";
import type { CanvasState } from "../../../runtime.ts";
import { StatusPill } from "../../../shared/components/status-pill.tsx";
import { PHASE_DOT, PHASE_TONE } from "../../../shared/formatters/canvas-format.ts";

/**
 * 宿主页头只留状态。
 *
 * 上一版这里还有一个「在浏览器中打开」。同一个动作在屏幕上出现两次——页头一颗、
 * 概览的运行时行一颗，页头那颗还离正文很远。动作归页内，页头只回答「现在是什么状态」。
 */
export type CanvasHeaderState = Pick<CanvasState, "phase">;

export function CanvasHeaderLeft({ state }: { state: CanvasHeaderState }): JSX.Element {
	const { t } = useTranslation();
	return (
		<div className="flex min-w-0 items-center gap-2">
			<StatusPill tone={PHASE_TONE[state.phase]} dot={PHASE_DOT[state.phase]}>
				{t(`status.${state.phase}`)}
			</StatusPill>
		</div>
	);
}
