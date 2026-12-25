/**
 * 模型桥面板的两条契约。
 *
 * ① 两个方向的按钮各接各的动作。上一版「文本通道」那张卡的按钮挂的是媒体 Provider 注册，
 *    点下去登记的是画布模型，宿主文本模型一条都没进画布——「双向同步异常」就是这么来的。
 * ② 同步结果（`bridge.noticeKey` / `detail`）必须在界面上有落点。控制器把它写进状态之后
 *    没有任何组件渲染，用户只能看到读数不动，看不到原因。
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@vetta-org/plugin-sdk", () => ({
	useTranslation: () => ({ t: (key: string) => key, locale: "en" }),
}));

vi.mock("@vetta-org/ui", () => ({
	cn: (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" "),
	Button: ({ children, ...props }: Record<string, unknown>) => (
		<button type="button" {...props}>
			{children as never}
		</button>
	),
}));

const { CanvasBridgePanel } = await import("../features/canvas-workspace/components/canvas-bridge-panel");

function mount(overrides: Record<string, unknown> = {}) {
	const controller = {
		connectHostModelsToCanvas: vi.fn(async () => undefined),
		connectCanvasMediaToHost: vi.fn(async () => undefined),
		disconnectCanvasMediaFromHost: vi.fn(async () => undefined),
		refreshCanvasCatalog: vi.fn(async () => undefined),
		// HostModelPicker 在 running 时会拉宿主模型清单；不提供这条会让渲染直接抛错。
		loadHostModelChoices: vi.fn(async () => undefined),
		syncSelectedHostModels: vi.fn(async () => undefined),
	};
	const state = {
		phase: "running",
		bridge: { executorOnline: true, models: 3, ...(overrides.bridge as object | undefined) },
	};
	render(<CanvasBridgePanel state={state as never} busy={false} controller={controller as never} />);
	return { controller };
}

afterEach(cleanup);

describe("bridge panel", () => {
	it("wires each direction to its own action", () => {
		const { controller } = mount();
		// 宿主 → 画布的一键同步现在挂在 HostModelPicker 的 syncAll 按钮上。
		screen.getByRole("button", { name: "bridge.picker.syncAll" }).click();
		screen.getByRole("button", { name: "bridge.mediaRow.doConnect" }).click();
		expect(controller.connectHostModelsToCanvas).toHaveBeenCalledTimes(1);
		expect(controller.connectCanvasMediaToHost).toHaveBeenCalledTimes(1);
	});

	it("reads the media state back from the host instead of trusting what it sent", () => {
		mount({ bridge: { mediaRegistered: 8, hostVerified: false, hostModels: 0 } });
		// 插件发了 8 条，宿主列表里没有 → 必须显示「宿主未确认」，不能显示「已接入 8」
		expect(screen.getByText("bridge.mediaRow.unverified")).toBeTruthy();
	});

	it("shows the host-confirmed state when the host lists the provider", () => {
		mount({ bridge: { mediaRegistered: 8, hostVerified: true, hostModels: 6 } });
		expect(screen.getByText("bridge.mediaRow.verified")).toBeTruthy();
	});

	it("renders the last sync outcome in the fixed-height status strip", () => {
		mount({ bridge: { noticeKey: "bridge.autoSynced", detail: "12/12 host→canvas · 8 canvas→host" } });
		expect(screen.getByText("bridge.status.label")).toBeTruthy();
		expect(screen.getByText("bridge.autoSynced")).toBeTruthy();
		fireEvent.focus(screen.getByRole("button", { name: "bridge.status.label" }));
		expect(screen.getByRole("tooltip").textContent).toContain("12/12 host→canvas · 8 canvas→host");
	});

	it("keeps the status strip present before any sync", () => {
		mount();
		expect(screen.getByText("bridge.status.label")).toBeTruthy();
		expect(screen.getByText("bridge.status.idle")).toBeTruthy();
	});

	it("shows all three model kinds in both directions", () => {
		mount();
		expect(screen.getAllByText("bridge.kind.text")).toHaveLength(2);
		expect(screen.getAllByText("bridge.kind.image")).toHaveLength(2);
		expect(screen.getAllByText("bridge.kind.video")).toHaveLength(2);
	});
});
