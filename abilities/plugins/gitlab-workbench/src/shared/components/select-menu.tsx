import { useEffect, useRef, useState } from "react";

export interface SelectOption {
    value: string;
    label: string;
    /** 可选的小圆点颜色（标签用）。 */
    dot?: string;
}

/**
 * 插件自己的下拉。
 *
 * 原生 `<select>` 展开后由操作系统绘制，在深色主题里会变成刺眼的蓝/灰系统菜单（和面板配色完全
 * 不搭）。这里用按钮 + 绝对定位的列表重画一份，样式跟面板同一套 token。
 */
export function SelectMenu({
    value,
    options,
    onChange,
    label,
    className = "",
    align = "left",
}: {
    value: string;
    options: readonly SelectOption[];
    onChange: (value: string) => void;
    label: string;
    className?: string;
    align?: "left" | "right";
}) {
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement | null>(null);
    const current = options.find((option) => option.value === value) ?? options[0];

    useEffect(() => {
        if (!open) return;
        const onDown = (event: MouseEvent) => {
            if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    return (
        <div ref={box} className="relative min-w-0">
            <button
                type="button"
                onClick={() => setOpen((value_) => !value_)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={label}
                className={`flex h-6 w-full min-w-0 items-center gap-1.5 rounded-md border border-border/50 bg-muted/50 px-1.5 text-[11px] text-foreground hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${className}`}
            >
                {current?.dot ? <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: current.dot }} /> : null}
                <span className="min-w-0 flex-1 truncate text-left">{current?.label ?? ""}</span>
                <span aria-hidden="true" className="icon-[solar--alt-arrow-down-linear] size-3 shrink-0 text-muted-foreground" />
            </button>
            {open ? (
                <ul
                    role="listbox"
                    aria-label={label}
                    className={`absolute z-50 mt-1 max-h-56 w-full min-w-[7rem] overflow-y-auto rounded-lg border border-border/60 bg-popover p-1 shadow-xl ${align === "right" ? "right-0" : "left-0"}`}
                >
                    {options.map((option) => (
                        <li key={option.value}>
                            <button
                                type="button"
                                role="option"
                                aria-selected={option.value === value}
                                onClick={() => {
                                    onChange(option.value);
                                    setOpen(false);
                                }}
                                className={`flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] ${
                                    option.value === value ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                                }`}
                            >
                                {option.dot ? <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: option.dot }} /> : null}
                                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                                {option.value === value ? <span aria-hidden="true" className="icon-[solar--check-circle-linear] size-3 shrink-0" /> : null}
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
        </div>
    );
}
