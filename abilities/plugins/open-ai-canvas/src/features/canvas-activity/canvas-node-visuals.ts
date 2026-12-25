/**
 * 节点类型的识别色。
 *
 * 只用于画布节点类型的圆点，别处不要复用：它不是品牌色，也不是状态色（状态走
 * `StatusPill` 的语义色）。颜色取自身份一眼能认出来的四个类型，其余落灰。
 */
export const NODE_TYPE_TINT: Readonly<Record<string, string>> = {
	image: "#38bdf8",
	video: "#a78bfa",
	text: "#34d399",
	audio: "#fbbf24",
	config: "#94a3b8",
};

export function nodeTypeTint(nodeType: string | undefined): string {
	if (!nodeType) return "#94a3b8";
	return NODE_TYPE_TINT[nodeType] ?? "#94a3b8";
}
