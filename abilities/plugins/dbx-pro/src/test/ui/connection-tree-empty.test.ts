/**
 * 独立工作台空状态入口回归测试：没有连接时，左侧连接树必须给出新建与管理入口，
 * 而不是旧的「点右侧面板添加」提示。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement, type ReactNode } from "react";
import RTL from "@testing-library/react";
import { ConnectionTree } from "../../features/database-workspace/components/connection-tree.tsx";
import {
	WorkbenchContext,
	type WorkbenchContextValue,
} from "../../features/database-workspace/hooks/workbench-context.ts";
import { clearRuntime, setRuntime } from "../../runtime-contract.ts";

const { cleanup, fireEvent, render, screen } = RTL;

const EMPTY_STATE = {
	connections: [],
	treeChildren: new Map(),
	expandedNodes: new Set<string>(),
	activeTabId: null,
	tabs: [],
	activeConnectionName: null,
} as unknown as WorkbenchContextValue["state"];

function installRuntime(): void {
	setRuntime({
		services: { request: async () => ({ ok: true, status: 200, statusText: "OK", headers: {}, body: { ok: true, data: {} } }) },
		ui: { notify: () => {} },
		secrets: { get: async () => null, set: async () => {}, delete: async () => {} },
		storage: { readFile: async () => null, writeFile: async () => ({ revision: "rev-1" }) },
	});
}

function wrapper(children: ReactNode) {
	const value = {
		state: EMPTY_STATE,
		dispatch: () => {},
		refreshConnections: async () => {},
		loadNodeChildren: async () => {},
		invalidateConnection: () => {},
		runTabSql: async () => {},
		goToResultPage: async () => {},
		cancelExecution: () => {},
		openPreviewTab: async () => {},
		settings: {},
		updateSettings: async () => {},
		refreshTotalCount: async () => {},
		history: [],
		loadHistoryIntoEditor: () => {},
		rerunHistoryEntry: async () => {},
		removeHistory: async () => {},
		clearAllHistory: async () => {},
		wipeAllData: async () => {},
		selectionMode: false,
		selectedNodes: new Map(),
		toggleSelectionMode: () => {},
		toggleNodeSelection: () => {},
		clearNodeSelection: () => {},
	} as unknown as WorkbenchContextValue;
	return createElement(WorkbenchContext.Provider, { value }, children);
}

afterEach(() => {
	cleanup();
	clearRuntime();
});

describe("ConnectionTree empty state", () => {
	it("显示新建数据源与管理已有数据源入口，并触发回调", () => {
		installRuntime();
		let created = 0;
		let managed = 0;
		render(
			wrapper(
				createElement(ConnectionTree, {
					onNewConnection: () => {
						created += 1;
					},
					onManageConnections: () => {
						managed += 1;
					},
				}),
			),
		);

		assert.equal(screen.queryByText("点右侧面板添加"), null);
		fireEvent.click(screen.getByRole("button", { name: /新建数据源/ }));
		fireEvent.click(screen.getByRole("button", { name: /管理已有数据源/ }));
		assert.equal(created, 1);
		assert.equal(managed, 1);
	});
});