import { useCallback, useEffect, useState, useSyncExternalStore, type JSX, type ReactNode } from "react";
import { useTranslation } from "@vetta-org/plugin-sdk";
import { BRAND_ICON_DATA_URL } from "../../../brand-icon.ts";
import type { CanvasController, CanvasState } from "../../../runtime.ts";
import { CanvasBridgePanel } from "./canvas-bridge-panel.tsx";
import { CanvasCapabilitiesPanel } from "./canvas-capabilities-panel.tsx";
import { CanvasDiagnosticsPanel } from "./canvas-diagnostics-panel.tsx";
import { CanvasHeaderLeft } from "./canvas-header.tsx";
import { CanvasRunPanel } from "./canvas-run-panel.tsx";
import { CanvasTabStrip, type CanvasTab } from "./canvas-tab-strip.tsx";

/**
 * 页头只依赖阶段：标题、分区条都已经在页内自己那一行里了。
 *
 * 之前把整个 `state` 当依赖：任何字段（进度百分比、日志尾巴、工具目录）一变就新建
 * 两个 ReactNode 交给宿主 → 宿主页头跟着重挂。准备阶段每秒一次进度轮询，等于每秒
 * 把宿主顶栏重建一次，这是「插件启动后宿主很卡」的主要来源之一。
 */
type HeaderState = Pick<CanvasState, "phase">;

export interface WorkspaceHeader {
	hideTitle?: boolean;
	left?: ReactNode;
	right?: ReactNode;
}

/**
 * 影策工作区视图（宿主 registerWorkspaceView 贡献的整页 surface）。
 *
 * 采用与主程序一致的宽版工作台布局：顶部是品牌与页签，正文按「首要操作在前、
 * 技术细节收进诊断」组织，宽屏双列、窄屏单列，避免原生插件页面那种开发者工具式的拥挤。
 */
export function CanvasView({
	controller,
	setHeader,
}: {
	controller: CanvasController;
	setHeader: (header: WorkspaceHeader | null) => void;
}): JSX.Element {
	const { t } = useTranslation();
	const subscribe = useCallback(
		(onChange: () => void) => {
			const subscription = controller.subscribe(() => onChange());
			return () => subscription.dispose();
		},
		[controller],
	);
	const getSnapshot = useCallback(() => controller.getState(), [controller]);
	const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

	const [tab, setTab] = useState<CanvasTab>("overview");

	// 补一次拉取，但不与渲染同相：同步触发的状态广播会让宿主在同一轮里再次入口。
	useEffect(() => {
		const timer = setTimeout(() => {
			void controller.ensureLoaded();
		}, 0);
		return () => clearTimeout(timer);
	}, [controller]);

	// 准备期间按秒自拉进度：宿主下载时不推 statusChange，只靠事件会让面板停在
	// 「进行中」而看不到百分比。就绪后自动停。
	useEffect(() => {
		if (state.phase === "running") return undefined;
		const timer = setInterval(() => void controller.refreshProgress(), 1000);
		return () => clearInterval(timer);
	}, [state.phase, controller]);

	// 三份读数各自幂等：重复调用只会命中控制器里的守卫，不会发重复请求。
	useEffect(() => {
		void controller.loadFeatures();
		void controller.loadToolCatalog();
		if (state.phase === "running") void controller.refreshCanvasCatalog();
	}, [controller, state.phase]);

	const { phase, busy } = state;
	useEffect(() => {
		const headerState: HeaderState = { phase };
		setHeader({ hideTitle: true, left: <CanvasHeaderLeft state={headerState} /> });
	}, [phase, setHeader]);

	useEffect(() => () => setHeader(null), [setHeader]);

	return (
		<div className="canvas-workspace canvas-glass-scope flex h-full w-full flex-1 flex-col overflow-hidden bg-background">
			<div className="mx-auto w-full max-w-[64rem] shrink-0 px-6 pt-6 pb-4 lg:px-8">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div className="flex min-w-0 items-center gap-3">
						<img
							src={BRAND_ICON_DATA_URL}
							alt=""
							aria-hidden="true"
							className="h-10 w-10 shrink-0 rounded-[10px] shadow-sm"
						/>
						<div className="min-w-0">
							<h1 className="m-0 text-[17px] leading-tight font-semibold text-foreground">{t("view.label")}</h1>
							<p className="m-0 mt-1 line-clamp-1 max-w-[36rem] text-[12px] leading-[1.5] text-muted-foreground">
								{t("view.description")}
							</p>
						</div>
					</div>
					<CanvasTabStrip active={tab} onChange={setTab} />
				</div>
			</div>

			<div className="mx-auto min-h-0 w-full max-w-[64rem] flex-1 overflow-y-auto overscroll-contain px-6 pb-10 lg:px-8 [scrollbar-gutter:stable]">
				{tab === "overview" ? (
					<CanvasRunPanel
						state={state}
						busy={busy}
						controller={controller}
						onGoTools={() => setTab("tools")}
						onGoModels={() => setTab("models")}
					/>
				) : null}
				{tab === "models" ? <CanvasBridgePanel state={state} busy={busy} controller={controller} /> : null}
				{tab === "tools" ? <CanvasCapabilitiesPanel state={state} busy={busy} controller={controller} /> : null}
				{tab === "diagnostics" ? <CanvasDiagnosticsPanel state={state} busy={busy} controller={controller} /> : null}
			</div>
		</div>
	);
}
