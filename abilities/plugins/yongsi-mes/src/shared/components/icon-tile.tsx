import type { ReactNode } from "react";
import { TONES, type ToneName } from "../styles/palette.js";

/** 带色底的图标方块：数字指标、域名、功能入口共用。 */
export function IconTile({
	icon,
	tone = "slate",
	size = "md",
	children,
}: {
	icon?: string;
	tone?: ToneName;
	size?: "sm" | "md" | "lg";
	children?: ReactNode;
}) {
	const colors = TONES[tone];
	const box = size === "sm" ? "h-7 w-7 text-sm" : size === "lg" ? "h-11 w-11 text-xl" : "h-9 w-9 text-base";
	return (
		<span
			className={`inline-flex shrink-0 items-center justify-center rounded-xl ${box}`}
			style={{ background: colors.background, color: colors.color }}
		>
			{children ?? (icon ? <span className={icon} /> : null)}
		</span>
	);
}
