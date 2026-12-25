/**
 * 连接管理弹窗的初始步骤回归测试。
 *
 * 独立工作台顶栏「新建数据源」应当直接进入数据库类型选择，而不是先停在连接列表；
 * 连接树工具栏「管理数据源」和空状态仍走列表页。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { ConnectionEditorSheet } from "../../features/database-workspace/components/connection-editor-sheet.tsx";
import { bindEngineServices, type EngineServicesApi } from "../../shared/services/engine-client.ts";
import { clearRuntime, setRuntime } from "../../runtime-contract.ts";

const { cleanup, fireEvent, render, screen, waitFor } = RTL;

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

afterEach(() => {
	cleanup();
	bindEngineServices(null);
	clearRuntime();
});

describe("ConnectionEditorSheet", () => {
	it("默认打开连接列表（管理数据源）", async () => {
		installFakeRuntime();
		render(createElement(ConnectionEditorSheet, { onCancel: () => {} }));
		await waitFor(() => assert.ok(screen.getByText("管理数据源")));
		assert.equal(screen.queryByText("选择数据源类型"), null);
	});

	it("initialStep=new 直接进入数据库类型选择，并且可以继续到配置", async () => {
		installFakeRuntime();
		render(createElement(ConnectionEditorSheet, { onCancel: () => {}, initialStep: "new" }));
		await waitFor(() => assert.ok(screen.getByText("选择数据源类型")));
		assert.equal(screen.queryByText("管理数据源"), null);

		// 选择 SQLite 类型进入配置页，验证 startNew 已把草稿初始化好。
		fireEvent.click(screen.getAllByRole("button", { name: /SQLite/ })[0]);
		await waitFor(() => assert.ok(screen.getByText("新建数据源")));
	});
});