import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { useCallback, useEffect, useSyncExternalStore, type JSX } from "react";
import type { CanvasController } from "../../../runtime.ts";

/**
 * 活动面板里的画布。
 *
 * 画布本身是一个本地 web 应用（受管服务在随机端口上跑），所以这里就是它的窗口：
 * 服务没起来时先给一个「启动」按钮（顺手把服务拉起来），起来之后嵌 iframe。
 * 不在 tab 里塞控制台——控制台在侧栏视图那边，两者职责不重叠。
 */
export function CanvasTabPanel({ controller }: { controller: CanvasController }): JSX.Element {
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

	// 准备期间自己拉进度：宿主下载时不推事件，只等事件就永远停在静态文案上。
	// 依赖用 state.phase（baseUrl 在下面才算），跑起来后自动停。
	useEffect(() => {
		if (state.phase === "running") return undefined;
		void controller.refreshProgress();
		const timer = setInterval(() => void controller.refreshProgress(), 1000);
		return () => clearInterval(timer);
	}, [state.phase, controller]);

	// 优先固定 origin：登录态与 localStorage 都在那个 origin 上，用随机端口会落到另一个世界。
	// 加载 /__canvas/open 外壳页而不是根路径：根路径是画布的创作首页，有画布时外壳页会
	// 自动跟随服务端记住的目标画布（与外部浏览器打开的是同一个地址、同一套状态）。
	const baseUrl = state.phase === "running" ? controller.getViewUrl() : undefined;

	if (!baseUrl) {
		// 准备中必须看得见进度：首次要下 250 MB payload，十几分钟里如果只写「未运行」，
		// 用户会以为点了没反应、再点一次又因为 operationInFlight 没反应。
		const progress = state.progress;
		const preparing = state.busy || (progress?.percent ?? 0) > 0;
		const percent = Math.min(100, Math.max(0, Math.round(progress?.percent ?? 0)));
		const megabytes = progress?.totalBytes
			? `${Math.round(progress.receivedBytes / 1048576)} / ${Math.round(progress.totalBytes / 1048576)} MB`
			: null;

		return (
			<div className="canvas-glass-scope flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
				<p className="text-[13px] text-muted-foreground">
					{preparing ? (state.detail ?? t("tab.preparing")) : t("tab.notRunning")}
				</p>
				{percent > 0 ? (
					<div className="w-full max-w-sm">
						<div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
							<div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
						</div>
						<p className="mt-1.5 text-[11px] tabular-nums text-muted-foreground">
							{percent}%{megabytes ? ` · ${megabytes}` : ""}
						</p>
					</div>
				) : null}
				<Button size="sm" disabled={state.busy} onClick={() => void controller.ensureRunning()}>
					{state.busy ? t("tab.starting") : t("tab.start")}
				</Button>
			</div>
		);
	}

	// 只给画布本体：地址与「在浏览器打开」属于侧栏视图（状态条那排），
	// 标签栏里多一行工具条只会白占画布高度。
	return (
		<iframe
			title="Yingce Canvas"
			src={`${baseUrl}/__canvas/open`}
			// min-w-0：面板被拖窄时 iframe 必须跟着收，否则内部按旧宽度排版、文字挤成一团。
			className="h-full w-full min-w-0 border-0 bg-background"
			// 画布要读写自己的 localStorage / 剪贴板；不给 allow-same-origin 会变成不透明源，
			// 前端路由与本地存储全部失效。父页面是 vetta-plugin://，跨源隔离仍然成立。
			// allow-modals：画布的登录/确认走浏览器原生确认框，缺了它按钮点了没反应。
			sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"
		/>
	);
}
