import { type ButtonHTMLAttributes, type ReactElement, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";

const VARIANT = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  secondary: "bg-[var(--bc-inset)] text-foreground hover:bg-[var(--bc-wash-strong)]",
  ghost: "bg-transparent text-muted-foreground hover:bg-[var(--bc-wash)] hover:text-foreground",
  icon: "bg-transparent text-muted-foreground hover:bg-[var(--bc-wash)] hover:text-foreground"
} as const;

export type ButtonVariant = keyof typeof VARIANT;

/** One button component for the whole plugin; `icon` is a square icon-only button. */
export function Button({ variant = "secondary", icon, className = "", children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  icon?: IconName;
}): ReactElement {
  const shape = variant === "icon"
    ? "h-8 w-8 px-0"
    : "h-8 gap-1.5 px-3 text-[12px]";
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${shape} ${VARIANT[variant]} ${className}`}
      {...props}
    >
      {icon ? <Icon name={icon} className="size-3.5" /> : null}
      {variant === "icon" ? <span className="sr-only">{children as ReactNode}</span> : children}
    </button>
  );
}
