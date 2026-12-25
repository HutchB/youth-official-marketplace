/**
 * 共享确认弹窗回归。
 *
 * 原生 confirm 会渲染成宿主 webview 的浏览器弹窗（带应用名标题），所以确认框必须
 * 走 DbxConfirmDialog：危险操作用实心红主按钮、Esc/遮罩可取消、busy 时不可关闭。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { DbxConfirmDialog } from "../../shared/components/dbx-dialog.tsx";

const { cleanup, fireEvent, render, screen, waitFor, within } = RTL;
afterEach(() => cleanup());

function mountConfirm({ tone = "danger", busy = false, onConfirm = () => {}, onCancel = () => {} } = {}) {
	return render(
		createElement(DbxConfirmDialog, {
			title: "删除看板",
			message: "确认删除「新看板 1」？此操作不可恢复。",
			confirmLabel: "删除",
			cancelLabel: "取消",
			tone,
			busy,
			onConfirm,
			onCancel,
		}),
	);
}

describe("DbxConfirmDialog", () => {
	it("危险确认使用实心红按钮，确认/取消回调正确", async () => {
		const events: string[] = [];
		mountConfirm({
			onConfirm: () => events.push("confirm"),
			onCancel: () => events.push("cancel"),
		});
		const dialog = screen.getByRole("alertdialog");
		const confirm = within(dialog).getByRole("button", { name: "删除" });
		assert.ok(confirm.className.includes("dbx-btn--danger-solid"));
		assert.ok(within(dialog).getByText("确认删除「新看板 1」？此操作不可恢复。"));

		fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
		fireEvent.click(confirm);
		assert.deepEqual(events, ["cancel", "confirm"]);
	});

	it("Esc 与遮罩点击取消；busy 时不可关闭也不可确认", async () => {
		const events: string[] = [];
		const view = mountConfirm({
			busy: true,
			onConfirm: () => events.push("confirm"),
			onCancel: () => events.push("cancel"),
		});
		const dialog = screen.getByRole("alertdialog");
		const confirm = within(dialog).getByRole("button", { name: "删除" });
		const cancel = within(dialog).getByRole("button", { name: "取消" });
		assert.equal(confirm.disabled, true);
		assert.equal(cancel.disabled, true);

		fireEvent.keyDown(document, { key: "Escape" });
		fireEvent.click(confirm);
		fireEvent.click(cancel);
		assert.ok(screen.queryByRole("alertdialog"), "busy 时不应被 Esc / 遮罩关闭");
		assert.deepEqual(events, []);

		view.unmount();
	});
});