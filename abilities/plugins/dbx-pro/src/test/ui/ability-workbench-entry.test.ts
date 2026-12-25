/**
 * 能力详情页「打开工作台」入口回归测试：
 * - 已安装且启用时，点击按钮调用宿主 openWorkspaceView("dbx-connections")；
 * - 文案里明确给出左侧菜单与会话输入栏两个入口位置；
 * - 插件未启用时按钮禁用且不发起导航。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { AbilityWorkbenchEntry } from "../../features/ability-detail/ability-workbench-entry.tsx";
import { clearRuntime, setRuntime } from "../../runtime-contract.ts";

const { cleanup, fireEvent, render, screen } = RTL;

afterEach(() => {
	cleanup();
	clearRuntime();
});

describe("AbilityWorkbenchEntry", () => {
	it("点击「打开工作台」跳转到独立工作台，并说明菜单与输入栏入口", () => {
		const opened: string[] = [];
		setRuntime({
			ui: {
				openWorkspaceView: (viewId: string) => opened.push(viewId),
				notify: () => {},
			},
		});

		render(createElement(AbilityWorkbenchEntry, { installed: true, enabled: true }));
		assert.ok(screen.getByText(/左侧菜单「数据库工作台」/));
		assert.ok(screen.getByText(/输入栏的「数据库」按钮/));

		fireEvent.click(screen.getByRole("button", { name: /打开工作台/ }));
		assert.deepEqual(opened, ["dbx-connections"]);
	});

	it("插件未启用时按钮禁用，不触发导航", () => {
		const opened: string[] = [];
		setRuntime({
			ui: {
				openWorkspaceView: (viewId: string) => opened.push(viewId),
				notify: () => {},
			},
		});

		render(createElement(AbilityWorkbenchEntry, { installed: true, enabled: false }));
		const button = screen.getByRole("button", { name: /插件未启用/ });
		assert.equal(button.disabled, true);
		fireEvent.click(button);
		assert.deepEqual(opened, []);
	});
});