/**
 * 数据库工作台统一头部 — 对齐 Youth 原型：
 * 左侧标题 + 一级模块页签（工作台 / 数据源 / 看板 / 驱动），右侧引擎状态、AI 协助、设置等。
 *
 * 相比旧版把「新建数据源 / 数据源管理 / 新建查询 / 查询历史 / BI / 驱动」全部塞进 36px 顶栏，
 * 这里把能力收进一级模块，头部只保留全局动作，避免窄面板文字换行和拥挤。
 */

import type { JSX } from "react";
import { useWorkbench } from "../hooks/use-workbench";
import { useEngineHealth } from "../../../shared/hooks/use-engine-health";
import { ExportTasksTrigger } from "./export-tasks-trigger";

export type WorkbenchModule = "workbench" | "sources" | "bi" | "drivers";

export interface WorkbenchTopBarProps {
	activeModule: WorkbenchModule;
	onSelectModule: (module: WorkbenchModule) => void;
	onOpenSettings: () => void;
	onOpenAiAssistant: () => void;
	fullscreen: boolean;
	onToggleFullscreen: () => void;
	downloadsOpen: boolean;
	onToggleDownloads: () => void;
	compact?: boolean;
	onToggleConnections?: () => void;
	connectionsOpen?: boolean;
}

const MODULES: { key: WorkbenchModule; label: string; icon: string }[] = [
	{ key: "workbench", label: "工作台", icon: "icon-[lucide--square-terminal]" },
	{ key: "sources", label: "数据源", icon: "icon-[lucide--database]" },
	{ key: "bi", label: "看板", icon: "icon-[lucide--layout-dashboard]" },
	{ key: "drivers", label: "驱动", icon: "icon-[lucide--hard-drive-download]" },
];

export function WorkbenchTopBar({
	activeModule,
	onSelectModule,
	onOpenSettings,
	onOpenAiAssistant,
	fullscreen,
	onToggleFullscreen,
	downloadsOpen,
	onToggleDownloads,
	compact = false,
	onToggleConnections,
	connectionsOpen = false,
}: WorkbenchTopBarProps): JSX.Element {
	const { state } = useWorkbench();
	const engineHealth = useEngineHealth();
	const engineState = engineHealth.state;

	const ENGINE_STATUS: Record<typeof engineState, { text: string; dot: string }> = {
		ready: { text: "引擎就绪", dot: "bg-success" },
		starting: { text: "引擎启动中…", dot: "bg-warning animate-pulse" },
		error: { text: "引擎异常", dot: "bg-danger" },
		checking: { text: "检测引擎中…", dot: "bg-neutral-muted" },
	};
	const engine = ENGINE_STATUS[engineState];
	// 顶栏只留状态短句，连接数量放进 tooltip，避免宽约 830px 的三栏边界上顶栏被挤到换行。
	const engineTitle = `${engine.text}${engineState === "ready" && state.connections.length > 0 ? ` · ${state.connections.length} 个连接` : ""}`;

	return (
		<header
			className={
				compact
					? "flex h-11 shrink-0 items-center gap-1 border-b border-border bg-surface px-2"
					: "flex h-14 shrink-0 items-center gap-4 border-b border-border bg-surface px-4"
			}
		>
			{!compact && (
				<div className="flex min-w-0 shrink-0 items-center gap-2.5">
					<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-border bg-accent-soft text-accent">
						<span className="icon-[lucide--database] h-4 w-4" />
					</span>
					<div className="min-w-0 leading-tight">
						<div className="text-[10px] font-semibold tracking-[0.08em] text-accent">独立工作台</div>
						<h1 className="m-0 truncate text-[16px] font-semibold tracking-tight text-surface-foreground">数据库工作台</h1>
					</div>
				</div>
			)}

			{compact && onToggleConnections && (
				<button
					type="button"
					onClick={onToggleConnections}
					title="数据源（打开连接树）"
					aria-label="数据源（打开连接树）"
					aria-expanded={connectionsOpen}
					className={"dbx-icon-btn shrink-0" + (connectionsOpen ? " is-active" : "")}
				>
					<span className="icon-[lucide--panel-left] h-3.5 w-3.5" />
				</button>
			)}

			<nav
				className={
					compact
						? "flex min-w-0 items-center gap-0.5 rounded-lg bg-neutral-muted p-0.5"
						: "flex shrink-0 items-center gap-0.5 rounded-[10px] border border-border bg-neutral-muted p-1"
				}
				role="tablist"
				aria-label="数据库工作台模块"
			>
				{MODULES.map((module) => {
					const active = activeModule === module.key;
					return (
						<button
							key={module.key}
							type="button"
							role="tab"
							aria-selected={active}
							title={module.label}
							onClick={() => onSelectModule(module.key)}
							className={
								"inline-flex items-center justify-center gap-1.5 rounded-[7px] font-semibold transition-colors " +
								(compact ? "h-7 w-7 " : "h-7 px-2.5 text-[12px] ") +
								(active
									? "bg-surface text-accent shadow-sm"
									: "text-muted hover:bg-surface/60 hover:text-surface-foreground")
							}
						>
							<span className={`h-3.5 w-3.5 shrink-0 ${module.icon}`} />
							{!compact && module.label}
							{module.key === "sources" && state.connections.length > 0 && !compact && (
								<span className="rounded-full bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] leading-none text-accent">
									{state.connections.length}
								</span>
							)}
						</button>
					);
				})}
			</nav>

			<div className="ml-auto flex shrink-0 items-center gap-1">
				<span
					className={
						compact
							? "inline-flex h-7 items-center gap-1 rounded-full border border-border bg-surface-raised px-2 text-[11px] text-muted"
							: "inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-[11px] text-muted"
					}
					title={engineTitle}
				>
					<span className={"h-1.5 w-1.5 shrink-0 rounded-full " + engine.dot} />
					{!compact && <span className="whitespace-nowrap">{engine.text}</span>}
				</span>

				{compact ? (
					<button
						type="button"
						onClick={onOpenAiAssistant}
						title="AI 协助"
						aria-label="AI 协助"
						className="dbx-btn ai dbx-btn--square shrink-0"
					>
						<span className="icon-[lucide--sparkles] h-3.5 w-3.5" />
					</button>
				) : (
					<button
						type="button"
						onClick={onOpenAiAssistant}
						title="让 AI 协助连接或分析数据库"
						className="dbx-btn ai h-8 shrink-0 px-3 text-[12px]"
					>
						<span className="icon-[lucide--sparkles] h-3.5 w-3.5" />
						AI 协助
					</button>
				)}

				{!compact && <ExportTasksTrigger open={downloadsOpen} onToggle={onToggleDownloads} />}

				<button
					type="button"
					onClick={onOpenSettings}
					title="工作台设置"
					aria-label="工作台设置"
className="dbx-icon-btn dbx-icon-btn--lg shrink-0"
					>
						<span className="icon-[lucide--settings-2] h-3.5 w-3.5" />
					</button>

					{!compact && (
						<button
							type="button"
							onClick={onToggleFullscreen}
							title={fullscreen ? "退出全屏" : "全屏"}
							aria-label={fullscreen ? "退出全屏" : "全屏"}
							className="dbx-icon-btn dbx-icon-btn--lg shrink-0"
					>
						<span className={"h-3.5 w-3.5 " + (fullscreen ? "icon-[lucide--minimize-2]" : "icon-[lucide--maximize-2]")} />
					</button>
				)}
			</div>
		</header>
	);
}