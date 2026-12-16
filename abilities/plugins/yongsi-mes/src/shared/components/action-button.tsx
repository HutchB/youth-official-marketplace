import type { ButtonHTMLAttributes, CSSProperties } from "react";

export type ActionButtonVariant = "primary" | "secondary" | "ghost" | "danger";

/**
 * 语义色按钮走宿主 token（bg-primary 等一定存在）；danger 是固定品牌红，
 * 按面板样式规范用内联样式兜底，避免宿主没编译过对应类时变成白底白字。
 */
const VARIANT_STYLE: Record<ActionButtonVariant, { className: string; style?: CSSProperties }> = {
	primary: { className: "bg-primary text-primary-foreground hover:opacity-90" },
	secondary: { className: "border border-border bg-background text-foreground hover:bg-accent" },
	ghost: { className: "text-muted-foreground hover:bg-accent hover:text-foreground" },
	danger: { className: "text-white", style: { background: "#dc2626" } },
};

export function ActionButton({
	variant = "secondary",
	size = "md",
	className,
	...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ActionButtonVariant; size?: "sm" | "md" | "lg" }) {
	const variantStyle = VARIANT_STYLE[variant];
	const sizes =
		size === "sm" ? "h-7 px-2.5 text-xs" : size === "lg" ? "h-10 rounded-[11px] px-3.5 text-[13.5px]" : "h-8 px-3 text-sm";
	return (
		<button
			type="button"
			className={`inline-flex items-center justify-center gap-1.5 font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50 ${size === "lg" ? "" : "rounded-lg"} ${sizes} ${variantStyle.className} ${className ?? ""}`}
			style={variantStyle.style}
			{...props}
		/>
	);
}
