/**
 * 连接编辑器窄面板布局回归。
 *
 * 缺陷：flowRef 定义了却从未挂到根元素上，useElementWidth 永远拿到 0，导致
 * compact 分支永不生效 —— 窄宿主面板里数据类型仍按三列排、分类导航不可见、
 * 配置表单仍按两列挤在几百像素里。本测试模拟 520px 宽的容器，确认：
 * - 根节点带 is-compact；
 * - 类型选择页用横向分类条替代左侧 176px 导航；
 * - 配置页仍保持紧凑模式。
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { ConnectionEditorSheet } from "../../features/database-workspace/components/connection-editor-sheet.tsx";
import { bindEngineServices, type EngineServicesApi } from "../../shared/services/engine-client.ts";
import { clearRuntime, setRuntime } from "../../runtime-contract.ts";

const { cleanup, fireEvent, render, screen, waitFor } = RTL;

const originalGetRect = HTMLElement.prototype.getBoundingClientRect;
const originalResizeObserver = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;

function installFakeRuntime(): void {
	const services = {
		request: async (_id: string, req: { path: string; method?: string }) => {
			if (req.path === "/connections" && (req.method ?? "GET") === "GET") {
				return { ok: true, status: 200, statusText: "OK", headers: {}, body: { ok: true, data: { connections: [] } } };
			}
			throw new Error(`unexpected request: ${req.method ?? "GET"} ${req.path}`);
		},
	};
	const files = new Map<string, string>();
	setRuntime({
		services,
		ui: { notify: () => {} },
		storage: {
			readFile: async (path: string) => files.get(path) ?? null,
			writeFile: async (path: string, data: string) => {
				files.set(path, data);
				return { revision: "rev-1" };
			},
		},
		secrets: {
			get: async () => null,
			set: async () => {},
			delete: async () => {},
		},
	});
	bindEngineServices(services as unknown as EngineServicesApi);
}

beforeEach(() => {
	installFakeRuntime();
	// 模拟 520px 的窄连接编辑器容器。
	HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement): DOMRect {
		if (this.classList?.contains("dbx-connection-flow")) {
			return {
				left: 0,
				top: 0,
				right: 520,
				bottom: 600,
				width: 520,
				height: 600,
				x: 0,
				y: 0,
				toJSON: () => ({}),
			} as DOMRect;
		}
		return originalGetRect.call(this);
	};
	(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
		private readonly callback: () => void;
		constructor(callback: () => void) {
			this.callback = callback;
		}
		observe(): void {
			this.callback();
		}
		disconnect(): void {}
	};
});

afterEach(() => {
	cleanup();
	HTMLElement.prototype.getBoundingClientRect = originalGetRect;
	if (originalResizeObserver === undefined) delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
	else (globalThis as { ResizeObserver?: unknown }).ResizeObserver = originalResizeObserver;
	bindEngineServices(null);
	clearRuntime();
});

describe("ConnectionEditorSheet · 窄面板布局", () => {
	it("520px 宽时启用 compact 布局，分类导航改为横向条，配置页保持紧凑", async () => {
		const view = render(createElement(ConnectionEditorSheet, { onCancel: () => {}, initialStep: "new" }));
		await waitFor(() => assert.ok(screen.getByText("选择数据源类型")));

		const flow = view.container.querySelector(".dbx-connection-flow") as HTMLElement;
		assert.ok(flow, "应渲染连接编辑流程");
		assert.ok(flow.classList.contains("is-compact"), "520px 容器应进入 compact 布局");
		// 左侧 176px 分类导航隐藏，改用横向分类条（仍保留「关系型」分类按钮）
		assert.equal(view.container.querySelector(".dbx-conn-nav"), null);

		fireEvent.click(screen.getAllByRole("button", { name: /SQLite/ })[0]);
		await waitFor(() => assert.ok(screen.getByText("新建数据源")));
		assert.ok(flow.classList.contains("is-compact"), "配置页也应保持紧凑布局");
	});
});