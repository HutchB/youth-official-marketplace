/**
 * 测试环境的宿主设计系统替身。
 *
 * 为什么需要它：`@vetta-org/ui` 在本仓是指向 `.tooling/open-vetta` 的链接包，
 * 那边的 node_modules 里带着宿主自己的 React（19.3.x）。radix 用 CJS `require("react")`
 * 解析，不经过 vite 的 alias，于是它拿到的 React 与 `react-dom` 渲染时注册 dispatcher 的
 * 那一个不是同一个模块——每渲染一个 radix 组件就 `Cannot read properties of null`。
 * 这是环境层面的双实例问题，不是被测代码的问题；同一处理方式见 `generation-speed`
 * 的 `reply-hud-card.test.tsx`。
 *
 * 替身只提供**行为与可访问语义**（role / aria / 点击流），不含样式；被测代码用的
 * prop 契约仍由 tsc 对着真实包的类型检查，替身只承担运行期。
 */
import { createContext, useContext, useState, type ReactElement, type ReactNode } from "react";

type AnyProps = Record<string, unknown> & { children?: ReactNode };
type AsChild = { asChild?: boolean };

export const INPUT_FILL_CLASS = "input-fill";
export const SELECT_TRIGGER_CLASS = "select-trigger";
export const TEXTAREA_FILL_CLASS = "textarea-fill";

export function cn(...parts: Array<string | false | null | undefined>): string {
	return parts.filter(Boolean).join(" ");
}

/** 把 `asChild` 的点击转发到唯一子元素上。 */
function withHandler(child: ReactNode, handler: () => void): ReactNode {
	if (!child || typeof child !== "object" || !("props" in (child as object))) return child;
	const element = child as ReactElement<Record<string, unknown>>;
	const childProps = element.props;
	return {
		...element,
		props: {
			...childProps,
			onClick: (event: unknown) => {
				(childProps.onClick as ((event: unknown) => void) | undefined)?.(event);
				handler();
			},
		},
	} as ReactElement;
}

function strip(element: "button" | "div" | "input", excluded: string[], props: AnyProps): AnyProps {
	const out: AnyProps = {};
	for (const [key, value] of Object.entries(props)) if (!excluded.includes(key)) out[key] = value;
	void element;
	return out;
}

export function Button({ variant, size, ...props }: AnyProps & { variant?: string; size?: string }): ReactElement {
	return <button type="button" {...strip("button", ["variant", "size"], props)} />;
}

export function Spin({ label }: { label?: string } = {}): ReactElement {
	return <span role="status" aria-label={label ?? "loading"} />;
}

export function Input(props: AnyProps): ReactElement {
	return <input {...strip("input", [], props)} />;
}

export function Switch({ checked, onCheckedChange, ...props }: AnyProps & { checked?: boolean; onCheckedChange?: (value: boolean) => void }): ReactElement {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked ? true : false}
			{...strip("button", ["checked", "onCheckedChange"], props)}
			onClick={() => onCheckedChange?.(!checked)}
		/>
	);
}

export function ButtonGroup({ shape, blur, ...props }: AnyProps & { shape?: string; blur?: boolean }): ReactElement {
	return <div role="group" {...strip("div", ["shape", "blur"], props)} />;
}

export function ButtonGroupItem({ icon, label, badge, active, ...props }: AnyProps & { icon?: ReactNode; label?: ReactNode; badge?: ReactNode; active?: boolean }): ReactElement {
	return (
		<button type="button" aria-pressed={active ? true : false} {...strip("button", ["icon", "label", "badge", "active"], props)}>
			{icon}
			{label}
			{badge}
		</button>
	);
}

/* ── Select ─────────────────────────────────────────────────────────── */

interface SelectContextValue {
	value: string;
	select: (value: string) => void;
	open: boolean;
	setOpen: (open: boolean) => void;
}

const SelectContext = createContext<SelectContextValue | null>(null);

function useSelect(): SelectContextValue {
	const context = useContext(SelectContext);
	if (!context) throw new Error("Select parts must be rendered inside <Select>");
	return context;
}

export function Select({ value, onValueChange, children }: AnyProps & { value?: string; onValueChange?: (value: string) => void }): ReactElement {
	const [open, setOpen] = useState(false);
	return (
		<SelectContext.Provider
			value={{
				value: String(value ?? ""),
				select: (next) => {
					onValueChange?.(next);
					setOpen(false);
				},
				open,
				setOpen,
			}}
		>
			{children as ReactNode}
		</SelectContext.Provider>
	);
}

export function SelectTrigger({ children, ...props }: AnyProps): ReactElement {
	const { open, setOpen } = useSelect();
	return (
		<button type="button" aria-haspopup="listbox" aria-expanded={open} {...strip("button", [], props)} onClick={() => setOpen(!open)}>
			{children as ReactNode}
		</button>
	);
}

export function SelectValue(_props: AnyProps): ReactElement | null {
	return null;
}

export function SelectContent({ children, ...props }: AnyProps): ReactElement | null {
	const { open } = useSelect();
	if (!open) return null;
	return (
		<div role="listbox" {...strip("div", [], props)}>
			{children as ReactNode}
		</div>
	);
}

export function SelectItem({ value, children, ...props }: AnyProps & { value: string }): ReactElement {
	const select = useSelect();
	return (
		<div
			role="option"
			aria-selected={select.value === value}
			{...strip("div", ["value"], props)}
			onClick={() => select.select(value as string)}
			onKeyDown={(event: { key: string }) => {
				if (event.key === "Enter" || event.key === " ") select.select(value as string);
			}}
			tabIndex={0}
		>
			{children as ReactNode}
		</div>
	);
}

/* ── Popover ────────────────────────────────────────────────────────── */

const PopoverContext = createContext<{ open: boolean; setOpen: (open: boolean) => void } | null>(null);

export function Popover({ children }: AnyProps): ReactElement {
	const [open, setOpen] = useState(false);
	return <PopoverContext.Provider value={{ open, setOpen }}>{children as ReactNode}</PopoverContext.Provider>;
}

export function PopoverTrigger({ asChild, children }: AnyProps & AsChild): ReactElement {
	const context = useContext(PopoverContext);
	const toggle = () => context?.setOpen(!context.open);
	if (asChild) return <>{withHandler(children, toggle)}</>;
	return (
		<button type="button" aria-expanded={context?.open ?? false} onClick={toggle}>
			{children as ReactNode}
		</button>
	);
}

export function PopoverContent({ children, ...props }: AnyProps): ReactElement | null {
	const context = useContext(PopoverContext);
	if (!context?.open) return null;
	return <div {...strip("div", [], props)}>{children as ReactNode}</div>;
}

/* ── DropdownMenu ───────────────────────────────────────────────────── */

const MenuContext = createContext<{ open: boolean; setOpen: (open: boolean) => void } | null>(null);

export function DropdownMenu({ children }: AnyProps): ReactElement {
	const [open, setOpen] = useState(false);
	return <MenuContext.Provider value={{ open, setOpen }}>{children as ReactNode}</MenuContext.Provider>;
}

export function DropdownMenuTrigger({ asChild, children }: AnyProps & AsChild): ReactElement {
	const context = useContext(MenuContext);
	const toggle = () => context?.setOpen(!context.open);
	if (asChild) return <>{withHandler(children, toggle)}</>;
	return (
		<button type="button" aria-haspopup="menu" aria-expanded={context?.open ?? false} onClick={toggle}>
			{children as ReactNode}
		</button>
	);
}

export function DropdownMenuContent({ children, ...props }: AnyProps): ReactElement | null {
	const context = useContext(MenuContext);
	if (!context?.open) return null;
	return (
		<div role="menu" {...strip("div", [], props)}>
			{children as ReactNode}
		</div>
	);
}

export function DropdownMenuItem({ children, onSelect, ...props }: AnyProps & { onSelect?: () => void }): ReactElement {
	const context = useContext(MenuContext);
	return (
		<div
			role="menuitem"
			{...strip("div", ["onSelect"], props)}
			onClick={() => {
				onSelect?.();
				context?.setOpen(false);
			}}
		>
			{children as ReactNode}
		</div>
	);
}

export function DropdownMenuSeparator(props: AnyProps): ReactElement {
	return <hr {...strip("div", [], props)} />;
}

/* ── Dialog ─────────────────────────────────────────────────────────── */

const DialogContext = createContext<{ close: () => void } | null>(null);

export function Dialog({ open, onOpenChange, children }: AnyProps & { open?: boolean; onOpenChange?: (open: boolean) => void }): ReactElement | null {
	if (!open) return null;
	return (
		<DialogContext.Provider value={{ close: () => onOpenChange?.(false) }}>{children as ReactNode}</DialogContext.Provider>
	);
}

export function DialogContent({ children, ...props }: AnyProps): ReactElement {
	return (
		<div role="dialog" aria-modal {...strip("div", ["showCloseButton"], props)}>
			{children as ReactNode}
		</div>
	);
}

export function DialogTitle({ children, ...props }: AnyProps): ReactElement {
	return <h2 {...strip("div", [], props)}>{children as ReactNode}</h2>;
}

export function DialogDescription({ children, ...props }: AnyProps): ReactElement {
	return <p {...strip("div", [], props)}>{children as ReactNode}</p>;
}

export function DialogClose({ asChild, children }: AnyProps & AsChild): ReactElement {
	const context = useContext(DialogContext);
	const close = () => context?.close();
	if (asChild) return <>{withHandler(children, close)}</>;
	return (
		<button type="button" onClick={close}>
			{children as ReactNode}
		</button>
	);
}
