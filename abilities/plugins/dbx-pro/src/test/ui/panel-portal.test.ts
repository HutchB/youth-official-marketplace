/**
 * 面板内弹窗挂载位置回归。
 *
 * 缺陷：结果网格里的单元格详情/导出弹窗用了 absolute 遮罩，但渲染在带 relative 的
 * 结果网格内部，遮罩只盖住表格区域、弹窗被局部容器裁切。现在通过 PanelPortal 挂到
 * .dbx-root，遮罩覆盖整个插件面板；找不到 .dbx-root 时回退原地渲染（单测场景）。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { CellDetailDialog } from "../../features/database-workspace/components/cell-detail-dialog.tsx";

const { cleanup, render, screen } = RTL;
afterEach(() => cleanup());

describe("PanelPortal · 弹窗挂载", () => {
	it("弹窗 portal 到 .dbx-root，遮罩覆盖整个插件面板", () => {
		const { container } = render(
			createElement(
				"div",
				{ className: "dbx-root", "data-vetta-plugin-root": "dbx-pro" },
				createElement(
					"div",
					{ className: "result-grid relative", "data-testid": "local" },
					createElement(CellDetailDialog, {
						detail: { column: "payload", value: '{"ok":true}' },
						onClose: () => {},
					}),
				),
			),
		);
		const root = container.querySelector(".dbx-root") as HTMLElement;
		const backdrop = Array.from(root.children).find((el) => el.classList.contains("dbx-modal-backdrop"));
		assert.ok(backdrop, "遮罩应是 .dbx-root 的直接子节点，而不是留在局部容器内");
		const dialog = screen.getByRole("dialog");
		assert.ok(backdrop.contains(dialog));
		const local = container.querySelector('[data-testid="local"]') as HTMLElement;
		assert.equal(local.querySelector(".dbx-modal-backdrop"), null);
	});
});