import {
	type CSSProperties,
	type KeyboardEvent,
	type ReactElement,
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

export interface DbxSelectOption {
	readonly value: string;
	readonly label: string;
	readonly disabled?: boolean;
}

export interface DbxSelectGroup {
	readonly label?: string;
	readonly options: readonly DbxSelectOption[];
}

interface DbxSelectProps {
	readonly id?: string;
	readonly value: string;
	readonly options?: readonly DbxSelectOption[];
	readonly groups?: readonly DbxSelectGroup[];
	readonly onChange: (value: string) => void;
	readonly className?: string;
	readonly triggerClassName?: string;
	readonly placeholder?: string;
	readonly disabled?: boolean;
	readonly maxHeight?: number;
	readonly ariaLabel?: string;
	readonly title?: string;
	readonly style?: CSSProperties;
	/** 透传到触发按钮的 data 属性，供既有表单字段定位。 */
	readonly dataFieldKey?: string;
}

interface MenuPosition {
	readonly left: number;
	readonly width: number;
	readonly top?: number;
	readonly bottom?: number;
	readonly maxHeight: number;
}

const DEFAULT_MAX_HEIGHT = 320;
const MIN_MENU_WIDTH = 200;
const MIN_MENU_HEIGHT = 132;
const VIEWPORT_GAP = 8;
const TRIGGER_GAP = 4;

interface VisibleBounds {
	readonly left: number;
	readonly right: number;
	readonly top: number;
	readonly bottom: number;
}

/**
 * 菜单可用区域：取宿主插件根与视口的交集。
 *
 * 插件常驻在宿主侧栏/活动面板里，只按 window 限制高度会让菜单伸到宿主其他区域；
 * 但 `.dbx-root` 在测试或未布局时尺寸为 0，此时回落到整个视口。
 */
function visibleBounds(trigger: HTMLElement): VisibleBounds {
	const root = trigger.closest<HTMLElement>(".dbx-root") ?? trigger.closest<HTMLElement>("[data-vetta-plugin-root]");
	const rect = root?.getBoundingClientRect();
	const hasRoot = rect !== undefined && rect.width > 0 && rect.height > 0;
	const left = Math.max(hasRoot ? rect.left : 0, 0);
	const right = Math.min(hasRoot ? rect.right : window.innerWidth, window.innerWidth);
	const top = Math.max(hasRoot ? rect.top : 0, 0);
	const bottom = Math.min(hasRoot ? rect.bottom : window.innerHeight, window.innerHeight);
	return {
		left,
		right: Math.max(left, right),
		top,
		bottom: Math.max(top, bottom),
	};
}

/**
 * 带最大高度与内部滚动的下拉选择器。
 *
 * 原生 <select> 在 Windows/Chromium 里弹出系统菜单，选项多时高度不受控，会超出
 * 宿主窗口底边（数据库类型有 80+ 项）。这里用按钮 + role=listbox 自绘，菜单挂
 * 在当前插件根内并固定定位到触发按钮下方/上方，按可用视口高度限制 max-height。
 */
export function DbxSelect({
	id,
	value,
	options,
	groups,
	onChange,
	className,
	triggerClassName,
	placeholder,
	disabled = false,
	maxHeight = DEFAULT_MAX_HEIGHT,
	ariaLabel,
	title,
	style,
	dataFieldKey,
}: DbxSelectProps): ReactElement {
	const listId = useId();
	const inputId = id ?? listId;
	const wrapperRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(-1);
	const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);

	const selectGroups = useMemo<readonly DbxSelectGroup[]>(() => {
		if (groups) return groups;
		return [{ options: options ?? [] }];
	}, [groups, options]);
	const flatOptions = useMemo(() => selectGroups.flatMap((group) => group.options), [selectGroups]);
	const selectedIndex = useMemo(
		() => flatOptions.findIndex((option) => option.value === value),
		[flatOptions, value],
	);
	const selectedOption = selectedIndex >= 0 ? flatOptions[selectedIndex] : undefined;
	const displayLabel = selectedOption?.label ?? (value || placeholder) ?? "";

	const close = useCallback((restoreFocus = false) => {
		setOpen(false);
		if (restoreFocus) triggerRef.current?.focus();
	}, []);

	const updatePosition = useCallback(() => {
		const trigger = triggerRef.current;
		if (!trigger) return;
		const rect = trigger.getBoundingClientRect();
		const bounds = visibleBounds(trigger);
		const leftLimit = bounds.left + VIEWPORT_GAP;
		const rightLimit = bounds.right - VIEWPORT_GAP;
		const topLimit = bounds.top + VIEWPORT_GAP;
		const bottomLimit = bounds.bottom - VIEWPORT_GAP;
		const availableWidth = Math.max(120, rightLimit - leftLimit);
		const width = Math.min(Math.max(rect.width, Math.min(MIN_MENU_WIDTH, availableWidth)), availableWidth);
		const left = Math.min(
			Math.max(rect.left, leftLimit),
			Math.max(leftLimit, rightLimit - width),
		);
		const spaceBelow = Math.max(0, bottomLimit - rect.bottom - TRIGGER_GAP);
		const spaceAbove = Math.max(0, rect.top - topLimit - TRIGGER_GAP);
		const openAbove = spaceBelow < MIN_MENU_HEIGHT && spaceAbove > spaceBelow;
		const available = openAbove ? spaceAbove : spaceBelow;
		setMenuPosition({
			left,
			width,
			maxHeight: Math.max(64, Math.min(maxHeight, available)),
			...(openAbove
				? { bottom: window.innerHeight - rect.top + TRIGGER_GAP }
				: { top: rect.bottom + TRIGGER_GAP }),
		});
	}, [maxHeight]);

	useLayoutEffect(() => {
		if (!open) {
			setMenuPosition(null);
			return;
		}
		updatePosition();
	}, [open, updatePosition]);

	useEffect(() => {
		if (!open) return;
		const handlePointerDown = (event: MouseEvent): void => {
			if (wrapperRef.current?.contains(event.target as Node)) return;
			setOpen(false);
		};
		const handleScroll = (): void => setOpen(false);
		const handleResize = (): void => updatePosition();
		document.addEventListener("mousedown", handlePointerDown, true);
		window.addEventListener("scroll", handleScroll, true);
		window.addEventListener("resize", handleResize);
		return () => {
			document.removeEventListener("mousedown", handlePointerDown, true);
			window.removeEventListener("scroll", handleScroll, true);
			window.removeEventListener("resize", handleResize);
		};
	}, [open, updatePosition]);

	useEffect(() => {
		if (!open) return;
		const active = menuRef.current?.querySelector<HTMLElement>(
			`[data-dbx-select-index="${Math.max(activeIndex, 0)}"]`,
		);
		if (typeof active?.scrollIntoView === "function") {
			active.scrollIntoView({ block: "nearest" });
		}
	}, [open, activeIndex]);

	const openMenu = (preferredIndex = selectedIndex): void => {
		if (disabled) return;
		const firstEnabled = flatOptions.findIndex((option) => !option.disabled);
		setActiveIndex(preferredIndex >= 0 ? preferredIndex : firstEnabled);
		setOpen(true);
	};

	const moveActive = (direction: 1 | -1): void => {
		if (flatOptions.length === 0) return;
		let next = activeIndex;
		for (let step = 0; step < flatOptions.length; step += 1) {
			next = (next + direction + flatOptions.length) % flatOptions.length;
			if (!flatOptions[next]?.disabled) break;
		}
		setActiveIndex(next);
	};

	const choose = (option: DbxSelectOption): void => {
		if (option.disabled) return;
		onChange(option.value);
		close(true);
	};

	const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
		if (disabled) return;
		if (!open) {
			if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				openMenu();
			}
			return;
		}
		switch (event.key) {
			case "Escape":
				event.preventDefault();
				close(true);
				break;
			case "ArrowDown":
				event.preventDefault();
				moveActive(1);
				break;
			case "ArrowUp":
				event.preventDefault();
				moveActive(-1);
				break;
			case "Home":
				event.preventDefault();
				setActiveIndex(flatOptions.findIndex((option) => !option.disabled));
				break;
			case "End": {
				event.preventDefault();
				for (let index = flatOptions.length - 1; index >= 0; index -= 1) {
					if (!flatOptions[index]?.disabled) {
						setActiveIndex(index);
						break;
					}
				}
				break;
			}
			case "Enter":
			case " ": {
				event.preventDefault();
				const option = flatOptions[activeIndex] ?? selectedOption;
				if (option) choose(option);
				break;
			}
			case "Tab":
				setOpen(false);
				break;
			default:
				break;
		}
	};

	let optionIndex = -1;
	return (
		<div ref={wrapperRef} className={`dbx-select${className ? ` ${className}` : ""}`} style={style}>
			<button
				ref={triggerRef}
				id={inputId}
				type="button"
				data-field-key={dataFieldKey}
				disabled={disabled}
				aria-label={ariaLabel}
				aria-haspopup="listbox"
				aria-expanded={open}
				aria-controls={open ? `${listId}-menu` : undefined}
				title={title}
				className={`dbx-select__trigger${triggerClassName ? ` ${triggerClassName}` : ""}`}
				onClick={() => (open ? close() : openMenu())}
				onKeyDown={handleTriggerKeyDown}
			>
				<span className="dbx-select__value">{displayLabel}</span>
				<span aria-hidden className="dbx-select__chevron icon-[lucide--chevron-down]" />
			</button>
			{open && menuPosition ? (
				<div
					ref={menuRef}
					id={`${listId}-menu`}
					role="listbox"
					aria-labelledby={inputId}
					className="dbx-select__menu"
					style={
						{
							left: menuPosition.left,
							width: menuPosition.width,
							top: menuPosition.top,
							bottom: menuPosition.bottom,
							maxHeight: menuPosition.maxHeight,
						} as CSSProperties
					}
				>
					{selectGroups.map((group, groupIndex) => (
						<div key={`${group.label ?? "group"}-${groupIndex}`} className="dbx-select__group">
							{group.label ? <div className="dbx-select__group-label">{group.label}</div> : null}
							{group.options.map((option) => {
								optionIndex += 1;
								const index = optionIndex;
								const selected = option.value === value;
								return (
									<button
										key={option.value}
										type="button"
										role="option"
										aria-selected={selected}
										disabled={option.disabled}
										data-dbx-select-index={index}
										className={`dbx-select__option${selected ? " is-selected" : ""}${index === activeIndex ? " is-active" : ""}`}
										onMouseEnter={() => {
											if (!option.disabled) setActiveIndex(index);
										}}
										onClick={() => choose(option)}
									>
										<span className="dbx-select__option-label">{option.label}</span>
										{selected ? <span aria-hidden className="dbx-select__option-check icon-[lucide--check]" /> : null}
									</button>
								);
							})}
						</div>
					))}
				</div>
			) : null}
		</div>
	);
}