/**
 * 自绘下拉：长选项列表必须限制最大高度并内部滚动，不能像原生 select 一样撑出窗口。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { DbxSelect } from "../../shared/components/dropdown-select.tsx";

const { cleanup, fireEvent, render, screen } = RTL;

afterEach(() => cleanup());

const groups = [
	{
		label: "关系型",
		options: [
			{ value: "mysql", label: "MySQL (mysql) · engine" },
			{ value: "postgres", label: "PostgreSQL (postgres) · engine" },
		],
	},
	{
		label: "分析型",
		options: [{ value: "clickhouse", label: "ClickHouse (clickhouse) · engine" }],
	},
];

describe("DbxSelect", () => {
	it("打开后按 maxHeight 限制菜单高度并渲染分组", () => {
		const view = render(
			createElement(DbxSelect, {
				value: "mysql",
				groups,
				ariaLabel: "数据库类型",
				onChange: () => {},
				triggerClassName: "dbx-form-input",
			}),
		);
		fireEvent.click(screen.getByRole("button", { name: "数据库类型" }));

		const menu = screen.getByRole("listbox");
		assert.equal(menu.style.maxHeight, "320px");
		assert.equal(menu.style.overflowY || "auto", "auto");
		assert.ok(screen.getByText("关系型"));
		assert.ok(screen.getByText("分析型"));
		assert.equal(screen.getAllByRole("option").length, 3);
		view.unmount();
	});

	it("选择选项后回传值并关闭菜单；键盘下移后回车也可选择", () => {
		const changes = [];
		render(
			createElement(DbxSelect, {
				value: "mysql",
				groups,
				ariaLabel: "数据库类型",
				onChange: (value) => changes.push(value),
			}),
		);
		const trigger = screen.getByRole("button", { name: "数据库类型" });
		fireEvent.click(trigger);
		fireEvent.click(screen.getByRole("option", { name: /PostgreSQL/ }));
		assert.deepEqual(changes, ["postgres"]);
		assert.equal(screen.queryByRole("listbox"), null);

		fireEvent.keyDown(trigger, { key: "ArrowDown" });
		assert.ok(screen.getByRole("listbox"));
		fireEvent.keyDown(trigger, { key: "ArrowDown" });
		fireEvent.keyDown(trigger, { key: "Enter" });
		assert.deepEqual(changes, ["postgres", "postgres"]);
	});

	it("自定义 maxHeight 生效", () => {
		render(
			createElement(DbxSelect, {
				value: "mysql",
				options: groups.flatMap((group) => group.options),
				maxHeight: 240,
				ariaLabel: "数据库类型",
				onChange: () => {},
			}),
		);
		fireEvent.click(screen.getByRole("button", { name: "数据库类型" }));
		assert.equal(screen.getByRole("listbox").style.maxHeight, "240px");
	});

	it("面板底部空间不足时向上展开，且高度不超过面板可用范围", () => {
		const view = render(
			createElement(
				"div",
				{ className: "dbx-root" },
				createElement(DbxSelect, {
					value: "mysql",
					options: groups.flatMap((group) => group.options),
					ariaLabel: "数据库类型",
					onChange: () => {},
				}),
			),
		);
		const root = view.container.firstChild as HTMLElement;
		const trigger = screen.getByRole("button", { name: "数据库类型" });
		const rect = (left: number, top: number, width: number, height: number) =>
			({
				left,
				top,
				right: left + width,
				bottom: top + height,
				width,
				height,
				x: left,
				y: top,
				toJSON: () => ({}),
			}) as DOMRect;
		root.getBoundingClientRect = () => rect(0, 0, 400, 300);
		trigger.getBoundingClientRect = () => rect(20, 240, 200, 28);

		fireEvent.click(trigger);

		const menu = screen.getByRole("listbox");
		// 面板底边 300、触发按钮底边 268：下方只剩 20px，必须翻到上方；
		// 上方可用 240 - 8(边距) - 4(间隔) = 228。
		assert.equal(menu.style.top, "");
		assert.equal(menu.style.bottom, `${window.innerHeight - 240 + 4}px`);
		assert.equal(menu.style.maxHeight, "228px");
		assert.equal(menu.style.width, "200px");
		assert.equal(menu.style.left, "20px");
	});
});