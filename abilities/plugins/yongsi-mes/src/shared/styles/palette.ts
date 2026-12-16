/**
 * 固定品牌色 / 语义状态色集中在这里，组件用内联样式引用。
 * 面板样式规范：宿主只编译它自己用到的 Tailwind 色类，插件不能依赖 `bg-red-600` 这类类名存在。
 */
export interface Tone {
	/** 底色（带透明度） */
	background: string;
	/** 前景 / 文字色 */
	color: string;
}

export const TONES = {
	emerald: { background: "rgba(16, 185, 129, 0.12)", color: "#059669" },
	amber: { background: "rgba(245, 158, 11, 0.14)", color: "#b45309" },
	rose: { background: "rgba(244, 63, 94, 0.12)", color: "#dc2626" },
	sky: { background: "rgba(14, 165, 233, 0.12)", color: "#0369a1" },
	violet: { background: "rgba(139, 92, 246, 0.14)", color: "#6d28d9" },
	slate: { background: "rgba(100, 116, 139, 0.14)", color: "#475569" },
} as const satisfies Record<string, Tone>;

export type ToneName = keyof typeof TONES;

export const BORDER_TONE = {
	amber: "1px solid rgba(245, 158, 11, 0.4)",
	rose: "1px solid rgba(244, 63, 94, 0.35)",
	violet: "1px solid rgba(139, 92, 246, 0.35)",
	sky: "1px solid rgba(14, 165, 233, 0.35)",
} as const;
