/**
 * /driver/status 契约与“正常使用却被误报未安装”回归。
 *
 * 两个 B 端用户可见问题：
 * 1. 页面只列可选 DuckDB 驱动、不说明内置 dbx-mcp 已就绪，用户会以为产品驱动缺失；
 * 2. 通过 DBX_DUCKDB_DRIVER_PATH 配置了可用驱动时，旧状态检测只看 dataDir 本地文件，
 *    仍会误报未安装。
 */

import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";

import { driverBinaryPath, driverRoutes } from "../src/api/internal/driver.ts";

const roots = new Set<string>();

function makeRoutes() {
	const dataDir = mkdtempSync(join(tmpdir(), "dbx-driver-status-"));
	roots.add(dataDir);
	return { dataDir, routes: driverRoutes({ dataDir }) };
}

function callStatus(routes: ReturnType<typeof driverRoutes>) {
	const route = routes.find(([path, method]) => path === "/driver/status" && method === "POST");
	assert.ok(route, "没有注册 POST /driver/status");
	return route[3]({ body: {}, headers: {}, query: {} });
}

afterEach(() => {
	delete process.env.DBX_DUCKDB_DRIVER_PATH;
	for (const root of roots) rmSync(root, { recursive: true, force: true });
	roots.clear();
});

describe("/driver/status 契约", () => {
	it("返回内置引擎运行能力，并把 DuckDB 明确标注为可选驱动", async () => {
		const { routes } = makeRoutes();
		const result = await callStatus(routes);

		assert.equal(result.runtime.key, "dbx-mcp");
		assert.equal(result.runtime.ready, true);
		assert.ok(result.runtime.label.includes("内置"));
		assert.ok(Array.isArray(result.runtime.capabilities) && result.runtime.capabilities.length > 0);

		const duckdb = result.drivers.find((driver: { key: string }) => driver.key === "duckdb");
		assert.ok(duckdb);
		assert.equal(duckdb.optional, true);
		assert.match(duckdb.impact, /仅用于「API 接入」数据源的本机 SQL 查询/);
		assert.match(duckdb.impact, /普通数据库连接与查询不受影响/);
		assert.match(duckdb.reason, /不影响普通数据库查询/);
	});

	it("DBX_DUCKDB_DRIVER_PATH 指向可用文件时应识别为已安装（来源：环境变量）", async () => {
		const { dataDir, routes } = makeRoutes();
		const external = join(dataDir, "external-duckdb-worker.exe");
		writeFileSync(external, "external-driver-bytes");
		process.env.DBX_DUCKDB_DRIVER_PATH = external;

		const { drivers } = await callStatus(routes);
		const duckdb = drivers.find((driver: { key: string }) => driver.key === "duckdb");
		assert.ok(duckdb);
		assert.equal(duckdb.installed, true);
		assert.equal(duckdb.installedPath, external);
		assert.equal(duckdb.source, "env");
		assert.equal(duckdb.sizeBytes, 21);
	});

	it("本地驱动文件可读时优先于环境变量（与 dbx-mcp spawn 注入顺序一致）", async () => {
		const { dataDir, routes } = makeRoutes();
		const local = driverBinaryPath({ dataDir }, "duckdb");
		mkdirSync(join(local, ".."), { recursive: true });
		writeFileSync(local, "local-driver");
		const external = join(dataDir, "external-duckdb-worker.exe");
		writeFileSync(external, "external-driver-bytes");
		process.env.DBX_DUCKDB_DRIVER_PATH = external;

		const { drivers } = await callStatus(routes);
		const duckdb = drivers.find((driver: { key: string }) => driver.key === "duckdb");
		assert.ok(duckdb);
		assert.equal(duckdb.installed, true);
		assert.equal(duckdb.installedPath, local);
		assert.equal(duckdb.source, "local");
	});
});