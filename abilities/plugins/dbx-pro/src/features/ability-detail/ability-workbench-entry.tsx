/**
 * 能力详情页的「打开数据库工作台」入口。
 *
 * 能力中心详情此前只有静态介绍：用户看完不知道工作台在哪里，也没有可点的入口。
 * 这里注册到 `ui.slot.ability-detail`，提供直达独立工作台的主按钮，同时写明
 * 左侧菜单与会话输入栏两个入口位置。
 */

import type { JSX } from "react";
import { getUi } from "../../runtime-contract";
import { PluginRoot } from "../../shared/components/plugin-root";

const WORKSPACE_VIEW_ID = "dbx-connections";

export interface AbilityWorkbenchEntryProps {
	installed?: boolean;
	enabled?: boolean;
}

export function AbilityWorkbenchEntry({
	installed = true,
	enabled = true,
}: AbilityWorkbenchEntryProps): JSX.Element {
	const canOpen = installed && enabled;

	function openWorkbench(): void {
		if (!canOpen) return;
		try {
			const ui = getUi();
			if (typeof ui?.openWorkspaceView !== "function") {
				throw new Error("当前宿主不支持打开独立工作台");
			}
			ui.openWorkspaceView(WORKSPACE_VIEW_ID);
		} catch (error) {
			try {
				getUi()?.notify?.({
					message: "无法打开数据库工作台",
					variant: "error",
					error,
				});
			} catch {
				/* 插件已失活时忽略提示失败 */
			}
		}
	}

	return (
		<PluginRoot className="dbx-root w-full text-surface-foreground">
			<div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-raised px-4 py-3">
				<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
					<span className="icon-[lucide--database] h-4 w-4" />
				</span>
				<div className="min-w-0 flex-1 basis-60">
					<div className="text-[13px] font-semibold text-surface-foreground">直接打开数据库工作台</div>
					<p className="mt-0.5 text-[12px] leading-relaxed text-muted">
						入口：左侧菜单「数据库工作台」；会话中也可点输入栏的「数据库」按钮打开右侧工作台。
					</p>
				</div>
				<button
					type="button"
					className="dbx-btn primary h-8 shrink-0 text-[12px]"
					onClick={openWorkbench}
					disabled={!canOpen}
					title={canOpen ? "打开数据库工作台" : "启用并授权插件后可打开"}
				>
					<span className="icon-[lucide--arrow-right] h-3.5 w-3.5" />
					{canOpen ? "打开工作台" : "插件未启用"}
				</button>
			</div>
		</PluginRoot>
	);
}