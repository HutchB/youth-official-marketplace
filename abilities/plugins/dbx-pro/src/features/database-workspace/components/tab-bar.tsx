/**
 * TabBar — SQL 编辑器多 tab 栏。
 *
 * 布局要点：
 * - 整行固定高 36px，滚动区与右侧操作按钮在同一交叉轴上 stretch / center，
 *   横向滚动条出现时右侧图标仍垂直居中，不上下错位；
 * - 标签只显示标题，不携带绑定数据库信息；标题用 flex-1 吃掉剩余宽度，关闭按钮贴紧右边缘；
 * - 右键菜单：执行、重命名、关闭、关闭其他、关闭右侧、关闭全部。
 * - 标签溢出支持「单行横向滚动 / 多行换行」切换。
 */

import { useRef, useState, type JSX } from "react";
import { useWorkbench } from "../hooks/use-workbench";
import { nextQueryLabel, nextTabId } from "../state/tab-ids";
import {
	ContextMenu,
	type ContextMenuState,
} from "../../../shared/components/context-menu";

export interface TabBarProps {
	historyOpen?: boolean;
	onToggleHistory?: () => void;
}

export function TabBar({ historyOpen = false, onToggleHistory }: TabBarProps = {}): JSX.Element {
	const { state, dispatch, runTabSql } = useWorkbench();
	const [editingTabId, setEditingTabId] = useState<string | null>(null);
	const [editValue, setEditValue] = useState("");
	const [wrapTabs, setWrapTabs] = useState(false);
	const [menu, setMenu] = useState<ContextMenuState | null>(null);
	const scrollRef = useRef<HTMLDivElement>(null);
	const activeIndex = state.tabs.findIndex((t) => t.id === state.activeTabId);

	function addTab() {
		const id = nextTabId();
		dispatch({
			type: "addTab",
			tab: {
				id,
				label: nextQueryLabel(state.tabs),
				connectionName: state.activeConnectionName,
				sql: "",
				isRunning: false,
			},
		});
	}

	function closeTab(id: string) {
		if (state.tabs.length <= 1) return;
		dispatch({ type: "closeTab", id });
	}

	function closeOthers(keepId: string) {
		for (const t of state.tabs) {
			if (t.id !== keepId) dispatch({ type: "closeTab", id: t.id });
		}
	}

	function closeToRight(anchorId: string) {
		const idx = state.tabs.findIndex((t) => t.id === anchorId);
		if (idx < 0) return;
		for (const t of state.tabs.slice(idx + 1)) {
			dispatch({ type: "closeTab", id: t.id });
		}
	}

	function closeAll() {
		// 先新建一个空白 tab，再关掉其余；reducer 不允许 0 个 tab。
		const oldIds = state.tabs.map((t) => t.id);
		addTab();
		for (const id of oldIds) dispatch({ type: "closeTab", id });
	}

	/**
	 * 单行滚动模式下把第 index 个标签滚进可视区。
	 * 换行模式不需要滚动，直接返回。
	 */
	function revealTab(index: number): void {
		if (wrapTabs) return;
		const container = scrollRef.current;
		const el = container?.children[index] as HTMLElement | undefined;
		if (!container || !el) return;
		const left = el.offsetLeft;
		const right = left + el.offsetWidth;
		if (left < container.scrollLeft) {
			container.scrollTo({ left: Math.max(0, left - 8), behavior: "smooth" });
		} else if (right > container.scrollLeft + container.clientWidth) {
			container.scrollTo({ left: right - container.clientWidth + 8, behavior: "smooth" });
		}
	}

	/** 上一个 / 下一个标签：不在两端时切为活动标签，并把它滚进可视区。 */
	function activateRelative(step: number): void {
		if (activeIndex < 0) return;
		const next = activeIndex + step;
		if (next < 0 || next >= state.tabs.length) return;
		dispatch({ type: "setActiveTab", id: state.tabs[next].id });
		revealTab(next);
	}


	function startRename(id: string, currentLabel: string) {
		setMenu(null);
		setEditingTabId(id);
		setEditValue(currentLabel);
	}

	function commitRename() {
		if (editingTabId && editValue.trim()) {
			dispatch({ type: "renameTab", id: editingTabId, label: editValue.trim() });
		}
		setEditingTabId(null);
		setEditValue("");
	}

	function openMenu(e: React.MouseEvent, tab: (typeof state.tabs)[number]) {
		e.preventDefault();
		const idx = state.tabs.findIndex((t) => t.id === tab.id);
		setMenu({
			x: e.clientX,
			y: e.clientY,
			items: [
				{
					type: "item",
					label: "执行",
					icon: "icon-[lucide--play]",
					disabled: tab.isRunning || !tab.connectionName,
					onClick: () => void runTabSql(tab.id, undefined, undefined, { mode: "server" }),
				},
				{
					type: "item",
					label: "重命名",
					icon: "icon-[lucide--pencil]",
					onClick: () => startRename(tab.id, tab.label),
				},
				{ type: "separator" },
				{
					type: "item",
					label: "关闭",
					icon: "icon-[lucide--x]",
					disabled: state.tabs.length <= 1,
					onClick: () => closeTab(tab.id),
				},
				{
					type: "item",
					label: "关闭其他",
					icon: "icon-[lucide--square-x]",
					disabled: state.tabs.length <= 1,
					onClick: () => closeOthers(tab.id),
				},
				{
					type: "item",
					label: "关闭右侧标签",
					icon: "icon-[lucide--panel-right-close]",
					disabled: idx >= state.tabs.length - 1,
					onClick: () => closeToRight(tab.id),
				},
				{
					type: "item",
					label: "关闭全部",
					icon: "icon-[lucide--folder-x]",
					disabled: state.tabs.length <= 1,
					onClick: () => closeAll(),
				},
			],
		});
	}

	/** 标签左侧状态图标：运行中 / 失败 / 产物类型，取设计稿图标语义与语义色。 */
	function tabIconClass(tab: (typeof state.tabs)[number]): string {
		if (tab.isRunning) return "icon-[lucide--loader] animate-spin text-warning";
		if (tab.result?.ok === false) return "icon-[lucide--alert-circle] text-danger";
		if (tab.gallery) return "icon-[lucide--images] text-link";
		if (tab.visualization) {
			return tab.visualization.type === "dashboard"
				? "icon-[lucide--layout-dashboard] text-link"
				: "icon-[lucide--monitor] text-link";
		}
		return "icon-[lucide--file-code] text-faint";
	}

	return (
		<div
			className={
				"flex shrink-0 items-stretch border-b border-border bg-surface-raised " +
				(wrapTabs ? "h-auto" : "h-9")
			}
		>
			<div
				className={
					wrapTabs
						? "dbx-tab-wrap flex min-w-0 flex-1 flex-wrap content-start gap-0.5 py-1"
						: "dbx-tab-scroll flex min-w-0 flex-1 items-stretch overflow-x-auto"
				}
				ref={scrollRef}
			>
				{state.tabs.map((tab) => {
					const active = tab.id === state.activeTabId;
					return (
						<div
							key={tab.id}
							onContextMenu={(e) => openMenu(e, tab)}
							onClick={() => dispatch({ type: "setActiveTab", id: tab.id })}
							className="dbx-tab group"
							data-active={active}
							title={tab.label}
						>
							<span className={"h-3.5 w-3.5 shrink-0 " + tabIconClass(tab)} />
							{editingTabId === tab.id ? (
								<input
									autoFocus
									value={editValue}
									onChange={(e) => setEditValue(e.target.value)}
									onBlur={commitRename}
									onKeyDown={(e) => {
										if (e.key === "Enter") {
											e.preventDefault();
											commitRename();
										}
										if (e.key === "Escape") {
											setEditingTabId(null);
											setEditValue("");
										}
									}}
									className="h-5 min-w-0 flex-1 rounded-md px-1 text-[12px] outline-none"
									style={{
										backgroundColor: "var(--dbx-panel)",
										color: "var(--dbx-surface-foreground)",
										boxShadow: "0 0 0 1px var(--dbx-accent)",
									}}
									onClick={(e) => e.stopPropagation()}
									onContextMenu={(e) => e.stopPropagation()}
								/>
							) : (
								<span className="min-w-0 flex-1 truncate text-[12px]">{tab.label}</span>
							)}
							{state.tabs.length > 1 && (
								<button
									type="button"
									onClick={(e) => {
										e.stopPropagation();
										closeTab(tab.id);
									}}
									onContextMenu={(e) => e.stopPropagation()}
									className="dbx-tab__close"
									title="关闭 tab"
								>
									<span className="icon-[lucide--x] h-3.5 w-3.5" />
								</button>
							)}
						</div>
					);
				})}
			</div>

			{/* 右侧操作：self-center 保证滚动条出现时仍与标签垂直居中、不错位 */}
			<div className="flex shrink-0 items-center gap-0.5 self-center pr-1 pl-1">
				{/* 标签导航：单行溢出时横向滚动条已被 .dbx-tab-scroll 隐藏，这里给可见的前后入口 */}
				<button
					type="button"
					onClick={() => activateRelative(-1)}
					disabled={activeIndex <= 0}
					title="上一个标签"
					className="dbx-icon-btn"
				>
					<span className="icon-[lucide--chevron-left] h-3.5 w-3.5" />
				</button>
				<button
					type="button"
					onClick={() => activateRelative(1)}
					disabled={activeIndex < 0 || activeIndex >= state.tabs.length - 1}
					title="下一个标签"
					className="dbx-icon-btn"
				>
					<span className="icon-[lucide--chevron-right] h-3.5 w-3.5" />
				</button>
				<button type="button" onClick={addTab} title="新建 tab" className="dbx-icon-btn">
					<span className="icon-[lucide--plus] h-3.5 w-3.5" />
				</button>
				{onToggleHistory && (
					<button
						type="button"
						onClick={onToggleHistory}
						title="查询历史（在右栏查看）"
						aria-label="查询历史（在右栏查看）"
						aria-expanded={historyOpen}
						className={"dbx-icon-btn " + (historyOpen ? "dbx-icon-btn--active" : "")}
					>
						<span className="icon-[lucide--history] h-3.5 w-3.5" />
					</button>
				)}
				<button
					type="button"
					onClick={() => setWrapTabs((v) => !v)}
					title={wrapTabs ? "切换为单行滚动" : "切换为多行换行"}
					className={"dbx-icon-btn " + (wrapTabs ? "dbx-icon-btn--active" : "")}
				>
					<span className="icon-[lucide--wrap-text] h-3.5 w-3.5" />
				</button>
			</div>

			{menu && <ContextMenu menu={menu} onClose={() => setMenu(null)} />}
		</div>
	);
}
