import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: ButtonVariant;
	size?: ButtonSize;
}

export function Button({
	variant = "secondary",
	size = "sm",
	type = "button",
	className = "",
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`ppt-btn ppt-btn-${variant} ppt-btn-${size} ${className}`.trim()}
			{...rest}
		/>
	);
}
