/**
 * 总览页改版后的主操作入口回归：
 * - 未运行：主按钮触发启动；
 * - 运行中：主按钮是打开画布，并保留重启；
 * - 开始使用清单展示步骤与去处理入口。
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@vetta-org/plugin-sdk", () => ({
	useTranslation: () => ({ t: (key: string) => key, locale: "zh" }),
}));

vi.mock("@vetta-org/ui", () => ({
	cn: (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" "),
	Button: ({ children, ...props }: Record<string, unknown>) => (
		<button type="button" {...props}>
			{children as never}
		</button>
	),
}));

const { CanvasRunPanel } = await import("../features/canvas-workspace/components/canvas-run-panel");

function makeController() {
	return {
		ensureRunning: vi.fn(async () => undefined),
		openInBrowser: vi.fn(async () => true),
		restart: vi.fn(async () => undefined),
		stop: vi.fn(async () => undefined),
		reloadAll: vi.fn(async () => undefined),
		setAgentControl: vi.fn(async () => undefined),
		checkForUpdates: vi.fn(async () => undefined),
		upgradeRuntime: vi.fn(async () => true),
	};
}

function mount(phase: "idle" | "running") {
	const controller = makeController();
	const state = {
		phase,
		busy: false,
		bridge: { executorOnline: phase === "running", models: phase === "running" ? 3 : 0 },
		tools: phase === "running" ? [{ name: "add_node", description: "add", group: "nodes" }] : [],
		payloadVersion: "1.9.2",
		canvasVersion: "v1.9.2",
		origin: "http://127.0.0.1:47810",
	};
	const view = render(
		<CanvasRunPanel
			state={state as never}
			busy={false}
			controller={controller as never}
			onGoTools={vi.fn()}
			onGoModels={vi.fn()}
		/>,
	);
	return { controller, view };
}

afterEach(cleanup);

describe("CanvasRunPanel overview", () => {
	it("starts the canvas from the primary hero action when idle", () => {
		const { controller } = mount("idle");
		fireEvent.click(screen.getAllByRole("button", { name: /action\.start/ })[0]);
		expect(controller.ensureRunning).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole("button", { name: /action\.stop/ })).toBeNull();
		expect(screen.getByText("overview.heroTitle")).toBeTruthy();
		expect(screen.getByText("overview.quickStart")).toBeTruthy();
	});

	it("offers open and restart actions when running and shows version summary", () => {
		const { controller } = mount("running");
		fireEvent.click(screen.getAllByRole("button", { name: /action\.openCanvas/ })[0]);
		expect(controller.openInBrowser).toHaveBeenCalledTimes(1);
		fireEvent.click(screen.getByRole("button", { name: /action\.stop/ }));
		expect(controller.stop).toHaveBeenCalledTimes(1);
		expect(screen.getAllByRole("button", { name: /action\.restart/ }).length).toBeGreaterThan(0);
		expect(screen.getAllByText("v1.9.2").length).toBeGreaterThan(0);
		expect(screen.getAllByText("overview.step.done").length).toBeGreaterThan(0);
	});
});
