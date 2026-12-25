import { useTranslation } from "@vetta-org/plugin-sdk";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { PLUGIN_SCOPE_PROPS } from "../state/plugin-scope";

/**
 * A dialog that lives inside the plugin's own subtree.
 *
 * 全窗口弹窗（`contained={false}`）会 portal 到 `document.body`：宿主侧栏是一个带
 * `transform`/`overflow` 的容器，`position: fixed` 在里面会相对那个容器定位并被裁掉，
 * 于是弹窗看起来「掉到侧栏底下」。portal 出去以后它才真的在最上层。
 *
 * portal 只影响 DOM 位置，不影响 React 上下文——`useTranslation` 仍然可用；样式靠外层
 * `data-vetta-plugin-root` 恢复插件作用域。
 */
const WIDTH = {
    sm: "26rem",
    md: "34rem",
    lg: "44rem",
    xl: "56rem",
    /** 横宽档：宽度明显大于高度，适合设置与详情这类两栏内容。 */
    wide: "62rem",
} as const;

export type DialogSize = keyof typeof WIDTH;

export function PluginDialog({
    title,
    onClose,
    children,
    footer,
    wide,
    size,
    contained = true,
}: {
    title: string;
    onClose: () => void;
    children: ReactNode;
    footer?: ReactNode;
    /** 宽版：diff、代码这类内容在 512px 里读不了。 */
    wide?: boolean;
    /** 显式宽度档位；`wide` 等价于 xl。 */
    size?: DialogSize;
    /**
     * true：相对插件面板定位（侧栏里的抽屉式弹窗）。
     * false：全窗口弹层，portal 到 body 保证在最上层。
     */
    contained?: boolean;
}) {
    const { t } = useTranslation();

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const content = (
        <div
            className={`${contained ? "absolute" : "fixed"} inset-0 z-[9999] flex items-center justify-center bg-black/60 px-6 py-10 backdrop-blur-sm`}
            role="presentation"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                onClick={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
                style={{ width: `min(${WIDTH[size ?? (wide ? "wide" : "md")]}, 100%)`, maxHeight: "min(82vh, 46rem)" }}
                /* 面板几乎不透明：玻璃只做边缘质感，正文背后不能透出宿主界面。 */
                className="flex min-h-0 flex-col overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-2xl ring-1 ring-border/50 backdrop-blur-xl"
            >
                <header className="flex shrink-0 items-center gap-2 bg-foreground/[0.03] px-5 py-3">
                    <h2 className="m-0 min-w-0 flex-1 truncate text-sm font-semibold">{title}</h2>
                    <button
                        type="button"
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={onClose}
                        aria-label={t("common.close")}
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                        <span aria-hidden="true" className="icon-[solar--close-circle-linear] size-4" />
                    </button>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-[13px] leading-relaxed">{children}</div>
                {footer ? <footer className="flex shrink-0 items-center gap-2 bg-foreground/[0.03] px-5 py-3">{footer}</footer> : null}
            </div>
        </div>
    );

    if (contained) return content;

    // 插件作用域挂在 body 上的一层 wrapper，保证 Tailwind 与主题变量仍然生效。
    return createPortal(<div {...PLUGIN_SCOPE_PROPS}>{content}</div>, document.body);
}
