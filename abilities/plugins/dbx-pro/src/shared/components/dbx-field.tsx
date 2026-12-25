/**
 * 共享输入控件 — 统一走 dbx 设计系统的控件样式与焦点态。
 *
 * 插件运行在宿主窗口/侧栏里，不能直接用浏览器默认外观的原生输入框：
 * 边框、圆角、字体、焦点环都应与宿主（--dbx-* 令牌）一致。
 * 这里只做薄封装，真正的视觉规则在 dbx-primitives.css 的 .dbx-form-input。
 */

import type {
	InputHTMLAttributes,
	JSX,
	Ref,
	TextareaHTMLAttributes,
} from "react";

export interface DbxInputProps extends InputHTMLAttributes<HTMLInputElement> {
	/** 紧凑尺寸（28px 高、12px 字），用于属性面板、筛选器、对话框等密集区域。 */
	compact?: boolean;
	/** 既有表单字段定位用的 data 属性（如属性面板的 data-field-key）。 */
	"data-field-key"?: string;
}

export function DbxInput({ compact = false, className = "", ...rest }: DbxInputProps): JSX.Element {
	return (
		<input
			{...rest}
			className={`dbx-form-input${compact ? " dbx-form-input--sm" : ""}${className ? ` ${className}` : ""}`}
		/>
	);
}

export interface DbxTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
	compact?: boolean;
}

export function DbxTextarea({ compact = false, className = "", ...rest }: DbxTextareaProps): JSX.Element {
	return (
		<textarea
			{...rest}
			className={`dbx-form-input${compact ? " dbx-form-input--sm" : ""}${className ? ` ${className}` : ""}`}
		/>
	);
}

export interface DbxSearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
	value: string;
	onChange: (value: string) => void;
	/** 右侧快捷键提示（如 ⌘K）。 */
	shortcut?: string;
	/** 有值时显示清空按钮。 */
	onClear?: () => void;
	ariaLabel?: string;
	inputRef?: Ref<HTMLInputElement>;
	className?: string;
	icon?: string;
}

export function DbxSearchInput({
	value,
	onChange,
	shortcut,
	onClear,
	ariaLabel,
	inputRef,
	className = "",
	icon = "icon-[lucide--search]",
	placeholder,
	...rest
}: DbxSearchInputProps): JSX.Element {
	return (
		<div className={`dbx-search-field${className ? ` ${className}` : ""}`}>
			<span className={`${icon} h-3.5 w-3.5 shrink-0 text-faint`} aria-hidden="true" />
			<input
				ref={inputRef}
				type="search"
				value={value}
				placeholder={placeholder}
				aria-label={ariaLabel}
				onChange={(e) => onChange(e.target.value)}
				{...rest}
			/>
			{value && onClear ? (
				<button
					type="button"
					onClick={onClear}
					title="清空搜索"
					aria-label="清空搜索"
					className="dbx-icon-btn h-5 w-5 shrink-0"
				>
					<span className="icon-[lucide--x] h-3 w-3" />
				</button>
			) : shortcut ? (
				<span className="shrink-0 font-mono text-[10px] text-faint">{shortcut}</span>
			) : null}
		</div>
	);
}