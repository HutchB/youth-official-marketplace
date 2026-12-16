import type { ToolOperation } from "../../../domain/tool-catalog.js";
import { OPERATION_STYLE } from "../../../shared/styles/operation-style.js";
import { TONES } from "../../../shared/styles/palette.js";
import type { Translate } from "../../../shared/plugin-deps.js";

/** 单个操作标签：查 / 增 / 改 / 删；改与删带风险图标与暖色/红色强调。 */
export function OperationBadge({ operation, t }: { operation: ToolOperation; t: Translate }) {
	const style = OPERATION_STYLE[operation];
	const tone = TONES[style.tone];
	return (
		<span
			title={t(style.descKey)}
			className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
			style={{
				background: tone.background,
				color: tone.color,
				...(style.risk ? { boxShadow: `inset 0 0 0 1px ${tone.color}33` } : undefined),
			}}
		>
			<span className={style.icon} />
			{t(style.labelKey)}
		</span>
	);
}
