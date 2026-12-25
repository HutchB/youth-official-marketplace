/**
 * dbx 插件装配入口 — activate + registerActivityTab + 初始化运行时契约。
 *
 * 宿主 ctx 被 setRuntime(ctx) 保存到 runtime-contract.ts，各 feature 层通过
 * getCommand/getConversation/getStorage/getServices 访问；ctx.services 在激活时绑定到
 * 自持引擎客户端，绑定失败（宿主不支持 services）时保持 null，查询路由会自动降级 CLI。
 */

import { Component, createElement, lazy, Suspense, type ComponentType, type ReactElement, type ReactNode } from "react";
import { definePlugin, type Disposable } from "@vetta-org/plugin-sdk";
import { setRuntime, clearRuntime, isRuntimeActive } from "./runtime-contract";
import { ensureEngineStarted, cancelEngineStartup } from "./runtime";
import { bindEngineServices, type EngineServicesApi } from "./shared/services/engine-client";
import { registerTools } from "./tools/register-tools";
import { dbxBrandIcon } from "./brand-icon";
import { AbilityWorkbenchEntry } from "./features/ability-detail/ability-workbench-entry";
// 样式按功能域拆分，避免单文件过大
import "./style.css";
import "./shared/styles/dbx-primitives.css";
import "./shared/styles/dbx-layout.css";
import "./shared/styles/dbx-loading.css";
import "./features/database-workspace/styles/sheet-modal.css";
import "./features/database-workspace/styles/connection-editor.css";
import "./features/database-workspace/styles/result-grid.css";
import "./features/database-workspace/styles/sql-editor.css";
import "./features/database-workspace/styles/ai-dialog.css";
import "./features/database-workspace/styles/table-info.css";
import "./features/database-workspace/styles/panels.css";
import { PluginRoot } from "./shared/components/plugin-root";
import { initPluginTheme } from "./shared/theme/plugin-theme";
import { PLUGIN_VERSION } from "./domain/plugin-version";

export { PLUGIN_VERSION };

// 主题信号：把 data-dbx-theme 写到插件根元素上，CSS 令牌层据此切换明暗。
// 这里在 React 挂载前先写一次；各插件根再由 PluginRoot 在渲染时同步该属性——
// 加载态 / 错误态没有挂载副作用可用，只靠副作用补会让首帧落到默认色板。
initPluginTheme();

/** 当前实例 ID，用于区分新旧实例的 DOM 元素 */
let _instanceId = 0;

/**
 * 面板加载中：可见的轻量占位，避免点击后空白。显示版本号便于确认更新状态。
 * contain: layout style paint 阻断宿主 CSS 泄漏到插件根（ADR-0007 §5 插件隔离）。
 */
function PanelLoading(): ReactElement {
	return (
		<PluginRoot
			className="dbx-root dbx-loading-screen flex h-full w-full flex-col items-center justify-center bg-background text-foreground"
			style={{ contain: "layout style paint" }}
		>
			<div className="dbx-loading-content">
				<div className="dbx-loading-spinner">
					<span className="icon-[lucide--database] h-8 w-8 animate-pulse text-muted-foreground" />
				</div>
				<span className="dbx-loading-text text-[12px] text-muted-foreground">正在加载数据库工作台…</span>
				<span className="dbx-loading-version text-[10px] text-muted-foreground/60">v{PLUGIN_VERSION}</span>
			</div>
		</PluginRoot>
	);
}

/** 面板 chunk 加载失败时给出可重试的提示，而不是整页空白。 */
class PanelErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; error?: Error }> {
	state = { failed: false, error: undefined as Error | undefined };
	static getDerivedStateFromError(error: Error): { failed: boolean; error: Error } {
		return { failed: true, error };
	}
	render(): ReactNode {
		if (this.state.failed) {
			const isActivationError = this.state.error?.message?.includes("no longer active") ||
				this.state.error?.name === "AbortError";
			return (
				<PluginRoot
					className="dbx-root flex h-full w-full flex-col items-center justify-center gap-3 bg-background text-[12px] text-muted-foreground"
					style={{ contain: "layout style paint" }}
				>
					<span className="icon-[lucide--alert-circle] h-6 w-6 text-destructive" />
					<span>{isActivationError ? "插件正在更新中" : "工作台加载失败"}</span>
					{this.state.error && !isActivationError && (
						<span className="text-[10px] text-muted-foreground/60 max-w-[300px] text-center">
							{this.state.error.message}
						</span>
					)}
					{isActivationError ? (
						<span className="text-[10px] text-muted-foreground/60">请稍候，新版本正在加载...</span>
					) : (
						<button
							type="button"
							className="dbx-cta"
							onClick={() => this.setState({ failed: false, error: undefined })}
						>
							重试
						</button>
					)}
					<span className="text-[10px] text-muted-foreground/40">v{PLUGIN_VERSION}</span>
				</PluginRoot>
			);
		}
		return this.props.children;
	}
}

/** Lazy-load the panel with a visible fallback + error boundary. */
function lazyPanel<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): () => ReactElement {
	const Lazy = lazy(load) as unknown as ComponentType<Record<string, never>>;
	return function LazyPanel(): ReactElement {
		return (
			<PanelErrorBoundary>
				<Suspense fallback={<PanelLoading />}>
					<Lazy />
				</Suspense>
			</PanelErrorBoundary>
		);
	};
}

const DatabaseWorkspace = lazyPanel(async () => ({
	default: (await import("./features/database-workspace/components/database-workspace")).DatabaseWorkspace as unknown as ComponentType<Record<string, never>>,
}));

export default definePlugin({
	async activate(ctx) {
		// 递增实例 ID，标记当前激活的实例
		const instanceId = String(++_instanceId);

		// 设置运行时上下文
		setRuntime(ctx);
		bindEngineServices(((ctx as { services?: unknown }).services ?? null) as EngineServicesApi | null);

		// 注册主工作台 Activity Tab
		// 显式传彩色图标节点，而不是依赖「省略 icon 就继承」：三处表面（tab 菜单 /
		// 行内条目 / 胶囊）都直接从 contribution.icon 取，取不到才回落
		// ctx.plugin.iconUrl；iconUrl 缺失时回落链就断了，各表面就会自己渲染成
		// 主题默认的单色图标。dbxBrandIcon 内部优先用 iconUrl，缺了用内联矢量图。
		const brandIcon = dbxBrandIcon(ctx.plugin.iconUrl);
		const activityTab = ctx.ui.registerActivityTab({
			id: "dbx-pro",
			label: "dbx",
			icon: brandIcon,
			component: DatabaseWorkspace,
			scope_use: ["im-claw", "conversation", "project", "cli"],
			retention: "pinned",
			// 默认不上栏：侧边栏有「dbx 数据库」工作区视图、输入栏有开关，两条路都能把
			// 它 attach 上栏；没建过连接的会话没必要先摆一枚空工作台标签。
			initiallyVisible: false,
		});

		// 侧边栏独立数据库工作台（完整连接树、SQL 编辑器、结果与历史；连接管理作为工作台内入口）
		const workspaceView = ctx.ui.registerWorkspaceView({
			id: "dbx-connections",
			label: "%workspace.title%",
			description: "连接管理、SQL 查询与结果看板",
			iconTint: false,
			component: DatabaseWorkspace,
		});

		// 能力中心详情页的直达入口（声明了 ui.slot.ability-detail 权限，必须实际注册插槽）
		let abilityDetailEntry: Disposable | null = null;
		if (ctx.permissions.has("ui.slot.ability-detail")) {
			abilityDetailEntry = ctx.ui.registerAbilityDetailSlot({
				id: "dbx-workbench-entry",
				abilityId: "dbx-pro",
				component: AbilityWorkbenchEntry,
			});
		}

		// 输入栏按钮
		let inputAction: Disposable | null = null;
		if (ctx.permissions.has("ui.slot.input-action")) {
			inputAction = ctx.ui.registerInputAction({
				id: "dbx-pro-toggle",
				label: "数据库",
				// 与活动标签同一枚彩色品牌图标：行内条目与胶囊都直接从
				// contribution.icon 取，这里给顶层就不存在「取不到再回落」的断点。
				icon: brandIcon,
				defaultActive: false,
				scope_use: ["im-claw", "conversation", "project", "cli"],
				onToggle(active) {
					if (!isRuntimeActive()) return;
					if (active) {
						try {
							ctx.ui.openActivityTab("dbx-pro");
						} catch { /* 忽略失活后的错误 */ }
					}
				},
			});
		}

		// 注册 Agent 工具（数据库查询、表结构浏览、查询分析）
		const toolDisposables = registerTools(ctx);

		// 引擎不在激活期启动：那会在每次开 App 时就拉起本地服务进程。
		// 需要它的两处各自按需启动：Agent 工具（tools/register-tools.ts 的执行前守卫）
		// 与工作台 / 连接管理页（挂载 effect）。失败处理也随之搬到那两处。

		return () => {
			// 1. 首先标记运行时为失活状态（阻止新的异步操作）
			clearRuntime();

			// 2. 取消正在进行的引擎启动
			cancelEngineStartup();

			// 3. 按需启动没有需要等待的启动任务；取消标志已在上一步置位。

			// 4. 清理 UI 资源（包裹 try-catch 防止失活后报错）
			try { activityTab.dispose(); } catch { /* ignore */ }
			try { workspaceView.dispose(); } catch { /* ignore */ }
			try { abilityDetailEntry?.dispose(); } catch { /* ignore */ }
			try { inputAction?.dispose(); } catch { /* ignore */ }
			for (const d of toolDisposables) { try { d.dispose(); } catch { /* ignore */ } }

			// 5. 只清理属于旧实例的 DOM 元素
			const roots = document.querySelectorAll(`[data-vetta-plugin-root="dbx-pro"][data-plugin-instance]:not([data-plugin-instance="${instanceId}"])`);
			roots.forEach((root) => root.remove());
		};
	},
});
