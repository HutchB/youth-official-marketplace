/**
 * 中栏装配 — 标签页 + 上编辑器 / 下结果的可拖拽布局。
 * 支持 SQL 查询标签页和可视化产物标签页。
 */

import { useState, type JSX } from "react";
import { HorizontalSplit } from "./horizontal-split";
import { ResultPanel } from "./result-panel";
import { SqlEditor } from "./sql-editor";
import { TabBar } from "./tab-bar";
import { useWorkbench } from "../hooks/use-workbench";
import { BiWorkspace } from "../../bi-editor/workbench/bi-workspace";
import { DriverManagerPage } from "./driver-manager-page";

export interface SqlEditorWorkspaceProps {
	historyOpen?: boolean;
	onToggleHistory?: () => void;
}

export function SqlEditorWorkspace({ historyOpen = false, onToggleHistory }: SqlEditorWorkspaceProps = {}): JSX.Element {
	const { state } = useWorkbench();
	// 结果面板收起：面板头的「收起结果面板」按钮触发，收起后底部的恢复条可再展开。
	const [resultCollapsed, setResultCollapsed] = useState(false);

	// 查找当前激活的标签页
	const activeTab = state.tabs.find((t) => t.id === state.activeTabId);

	// BI 工作台（替换原可视化画廊）：缩略图网格 + 编辑器骨架。
	if (activeTab?.gallery) {
		return (
			<div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
				<TabBar historyOpen={historyOpen} onToggleHistory={onToggleHistory} />
				<div className="min-h-0 flex-1 overflow-hidden">
					<BiWorkspace />
				</div>
			</div>
		);
	}

	// 驱动管理：插件内部标签页。
	if (activeTab?.driver) {
		return (
			<div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
				<TabBar historyOpen={historyOpen} onToggleHistory={onToggleHistory} />
				<div className="min-h-0 flex-1 overflow-hidden">
					<DriverManagerPage />
				</div>
			</div>
		);
	}

	return (
		<div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
			<TabBar historyOpen={historyOpen} onToggleHistory={onToggleHistory} />
			<HorizontalSplit
				top={<SqlEditor />}
				bottom={<ResultPanel onCollapse={() => setResultCollapsed(true)} />}
				bottomCollapsed={resultCollapsed}
				onToggleBottom={() => setResultCollapsed((v) => !v)}
			/>
		</div>
	);
}
