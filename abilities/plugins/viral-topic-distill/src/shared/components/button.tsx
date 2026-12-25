import type { ButtonHTMLAttributes, ComponentType, ReactElement } from "react";
import { Button as HostButton, cn } from "@vetta-org/ui";
import { Icon, type IconName } from "./icons";

type Variant = "primary" | "secondary" | "ghost" | "soft";

const HOST_VARIANT = {
  primary: "primary",
  secondary: "outline",
  ghost: "ghost",
  soft: "secondary",
} as const;

const HOST_SIZE = {
  sm: "sm",
  md: "default",
  icon: "icon-sm",
} as const;

/** 插件按钮统一构建在宿主 @vetta-org/ui Button 之上，颜色完全交给宿主 token。 */
type HostButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: string;
  size?: string;
  "data-variant"?: string;
};

// 宿主 UI 包与插件各自安装的 @types/react 可能是不同物理副本，运行时组件一致，这里只做类型收口。
const HostBtn = HostButton as unknown as ComponentType<HostButtonProps>;

export function Button({
  variant = "secondary",
  icon,
  busy = false,
  size = "sm",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; busy?: boolean; size?: "sm" | "md" | "icon" }): ReactElement {
  return (
    <HostBtn
      type="button"
      variant={HOST_VARIANT[variant]}
      size={HOST_SIZE[size]}
      data-variant={variant}
      {...props}
      disabled={props.disabled || busy}
      aria-busy={busy || undefined}
      className={cn(
        "vt-btn text-[12.5px] font-bold whitespace-nowrap",
        size === "md" && "h-10 px-4 text-[13.5px]",
        size === "icon" && "size-7 p-0",
        className,
      )}
    >
      {busy ? <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : icon ? <Icon name={icon} className="size-3.5" /> : null}
      {children}
    </HostBtn>
  );
}
