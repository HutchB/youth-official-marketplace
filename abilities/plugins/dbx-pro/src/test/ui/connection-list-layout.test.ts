/**
 * 数据源列表布局回归：卡片网格必须按「容器宽度」而不是视口媒体查询排布。
 *
 * 插件可能被拉进 360px 宽的宿主侧栏，而宿主窗口视口仍是 1920px；以前用
 * `md:grid-cols-2 xl:grid-cols-3` 会在这个场景下硬塞三列，卡片内容被挤碎。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { ConnectionList } from "../../features/database-workspace/components/connection-list.tsx";

const { cleanup, render } = RTL;
afterEach(() => cleanup());

const CONNECTION = {
	id: "conn-1",
	name: "orders",
	db_type: "mysql",
	host: "127.0.0.1",
	port: 3306,
	username: "root",
	password: "",
	database: "sales",
	schemas: [],
	read_only: false,
};

function mountList() {
	return render(
		createElement(ConnectionList, {
			connections: [CONNECTION],
			testingId: null,
			testResults: {},
			onEdit: () => {},
			onTest: () => {},
			onDelete: () => {},
			onDuplicate: () => {},
			onCreate: () => {},
			showSummary: true,
		}),
	);
}

describe("数据源列表布局", () => {
	it("卡片网格使用 auto-fill 自适应列，不依赖视口断点", () => {
		const { container } = mountList();
		const grid = container.querySelector('[data-testid="connection-card-grid"]') as HTMLElement;
		assert.ok(grid);
		assert.match(grid.style.gridTemplateColumns, /auto-fill/);
		assert.match(grid.style.gridTemplateColumns, /240px/);
		assert.doesNotMatch(grid.className, /\b(md|xl):grid-cols/);
	});

	it("概览卡在窄面板里保留三列统计，不撑破容器", () => {
		const { container } = mountList();
		const summary = container.querySelector('[data-testid="connection-summary-grid"]') as HTMLElement;
		assert.ok(summary);
		assert.equal(summary.children.length, 3);
	});
});