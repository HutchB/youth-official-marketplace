/**
 * 独立工作台一级模块切换（工作台 / 数据源 / 驱动）。
 *
 * 回归背景：旧顶栏把「新建数据源 / 数据源管理 / 新建查询 / 查询历史 / BI / 驱动」
 * 全塞进一行，窄面板下拥挤且布局错乱；现在收进顶部模块页签，顶栏只留全局动作。
 * 这里从工作台真实入口进入，验证点击一级模块后渲染对应模块内容并能返回工作台。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { DatabaseWorkspace } from "../../features/database-workspace/components/database-workspace.tsx";
import { bindEngineServices, type EngineServicesApi } from "../../shared/services/engine-client.ts";
import { clearRuntime, setRuntime } from "../../runtime-contract.ts";

const { cleanup, fireEvent, render, screen, waitFor } = RTL;

function okEnvelope(data: unknown) {
	return { ok: true, status: 200, statusText: "OK", headers: {}, body: { ok: true, data } };
}

function installFakeRuntime(): void {
	const services = {
		request: async (_id: string, req: { path: string; method?: string }) => {
			if (req.path === "/health") {
				return okEnvelope({ status: "ok", version: "0.4.102", protocol: 1, pid: 1, node: "22", platform: "win32", uptimeMs: 1, auth: "disabled", pool: { size: 0, invalidations: 0, connections: [] }, drivers: [] });
			}
			if (req.path === "/connections") return okEnvelope({ connections: [] });
			if (req.path === "/driver/status") {
				return okEnvelope({
					runtime: {
						key: "dbx-mcp",
						label: "dbx-mcp 内置数据库引擎",
						description: "内置引擎",
						ready: true,
						capabilities: [],
					},
					drivers: [],
				});
			}
			return okEnvelope({});
		},
		getStatus: async () => ({ phase: "ready", installed: true }),
	} as unknown as EngineServicesApi;
	setRuntime({
		services,
		ui: { notify: () => {} },
		storage: {
			readFile: async () => null,
			writeFile: async () => ({ revision: "rev-1" }),
		},
		secrets: {
			keys: async () => [],
			get: async () => null,
			set: async () => {},
			delete: async () => {},
		},
	});
	bindEngineServices(services);
}

afterEach(() => {
	cleanup();
	bindEngineServices(null);
	clearRuntime();
});

describe("DatabaseWorkspace · 一级模块切换", () => {
	it("顶部模块页签可切换数据源、驱动并返回工作台", async () => {
		installFakeRuntime();
		render(createElement(DatabaseWorkspace));

		// 顶栏模块页签
		const sourcesTab = screen.getByRole("tab", { name: /数据源/ });
		const driversTab = screen.getByRole("tab", { name: /驱动/ });
		const workbenchTab = screen.getByRole("tab", { name: /工作台/ });
		assert.equal(workbenchTab.getAttribute("aria-selected"), "true");

		// 工作台模块默认展示连接树与查询区域
		assert.ok(screen.getAllByText("连接").length > 0);

		fireEvent.click(sourcesTab);
		await waitFor(() => assert.ok(screen.getByText(/连接一次，之后在对话里直接查询/)));
		assert.equal(sourcesTab.getAttribute("aria-selected"), "true");
		assert.ok(screen.getAllByRole("button", { name: /新建数据源/ }).length > 0);

		fireEvent.click(driversTab);
		await waitFor(() => assert.ok(screen.getByText("驱动管理")));
		assert.ok(screen.getByText("按需驱动（可选）"));

		fireEvent.click(workbenchTab);
		await waitFor(() => assert.ok(screen.getAllByText("连接").length > 0));
		assert.equal(workbenchTab.getAttribute("aria-selected"), "true");
	});
});