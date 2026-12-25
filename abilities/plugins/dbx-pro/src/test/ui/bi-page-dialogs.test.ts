/**
 * BI 页面操作弹窗回归（重命名 / 分享 / 删除确认）。
 *
 * 用户反馈：删除看板弹出的是浏览器原生 confirm（标题显示应用名「vetta」），重命名/分享
 * 里有原生 input / radio。这里钉住：弹窗走共享 DbxDialog / DbxConfirmDialog，
 * 删除确认没有原生 confirm，分享选项是自绘单选卡片，重命名输入框走 dbx 样式。
 * 弹窗状态与引擎动作在 BiWorkspace 容器里，这里只测受控 UI 与回调。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement, useState } from "react";
import RTL from "@testing-library/react";
import { BiPageDialogs } from "../../features/bi-editor/workbench/bi-page-dialogs.tsx";

const { cleanup, fireEvent, render, screen, waitFor, within } = RTL;

const PAGE = {
	id: "p1",
	name: "新看板 1",
	style: "default" as const,
	theme: "default",
	designType: 100,
	backgroundImage: "",
	updateCount: 2,
	updateTime: "2026-12-25T10:00:00.000Z",
	createTime: "2026-12-25T09:00:00.000Z",
	visits: 0,
	template: "[]",
};

type Props = Parameters<typeof BiPageDialogs>[0];

function baseProps(): Props {
	return {
		renamePage: null,
		renameValue: "",
		onRenameValueChange: () => {},
		onRename: () => {},
		onCloseRename: () => {},
		sharePage: null,
		shareType: "permanent",
		onShareTypeChange: () => {},
		shareBusy: false,
		onShare: () => {},
		onCloseShare: () => {},
		deletePage: null,
		deleting: false,
		onDelete: () => {},
		onCloseDelete: () => {},
	};
}

afterEach(() => cleanup());

/** 分享选项是受控 prop：测试里用真实 state 包装，模拟 BiWorkspace 的选择行为。 */
function ShareDialogHarness({ shareBusy }: { shareBusy: boolean }): JSX.Element {
	const [shareType, setShareType] = useState<"permanent" | "timed">("permanent");
	return createElement(BiPageDialogs, {
		...baseProps(),
		sharePage: PAGE,
		shareType,
		onShareTypeChange: setShareType,
		shareBusy,
	});
}

describe("BiPageDialogs", () => {
	it("删除确认走 DbxConfirmDialog：取消不删、确认回传页面", () => {
		const events: string[] = [];
		render(createElement(BiPageDialogs, {
			...baseProps(),
			deletePage: PAGE,
			onDelete: () => events.push("delete"),
			onCloseDelete: () => events.push("close"),
		}));

		const dialog = screen.getByRole("alertdialog");
		assert.ok(within(dialog).getByText(`确认删除「${PAGE.name}」？此操作不可恢复。`));
		fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
		fireEvent.click(within(dialog).getByRole("button", { name: "删除" }));
		assert.deepEqual(events, ["close", "delete"]);
	});

	it("分享弹窗使用自绘单选卡片，不渲染原生 radio；busy 时不可取消/确认", () => {
		const view = render(createElement(ShareDialogHarness, { shareBusy: true }));

		const dialog = screen.getByRole("dialog");
		assert.equal(document.querySelector('input[type="radio"]'), null);
		const options = within(dialog).getAllByRole("radio");
		assert.equal(options.length, 2);
		assert.equal(options[0].getAttribute("aria-checked"), "true");
		fireEvent.click(options[1]);
		assert.equal(options[1].getAttribute("aria-checked"), "true");
		assert.equal(options[0].getAttribute("aria-checked"), "false");
		assert.equal(within(dialog).getByRole("button", { name: "生成中…" }).disabled, true);
		assert.equal(within(dialog).getByRole("button", { name: "取消" }).disabled, true);
		view.unmount();
	});

	it("重命名弹窗使用共享输入框，Enter / 确定都回传新名称", async () => {
		const renamed: string[] = [];
		render(createElement(BiPageDialogs, {
			...baseProps(),
			renamePage: PAGE,
			renameValue: "改名后的看板",
			onRename: (page) => renamed.push(page.name),
		}));

		const dialog = screen.getByRole("dialog");
		const input = within(dialog).getByLabelText("看板名称") as HTMLInputElement;
		assert.ok(input.className.includes("dbx-form-input"));
		assert.equal(input.value, "改名后的看板");

		fireEvent.keyDown(input, { key: "Enter" });
		fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
		assert.deepEqual(renamed, [PAGE.name, PAGE.name]);
	});
});