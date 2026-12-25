/**
 * 页头与分区条的契约。
 *
 * ① 宿主页头只剩状态。地址、打开、重启、载荷版本都在页内有自己的一行；
 *    上一版页头还挂了一颗「在浏览器中打开」，同一个动作于是同时出现在页头与运行时行。
 * ② 分区条只交出控件本体，位置由页内那一行决定。它曾经自己占一条通栏（`px-4 pt-3`），
 *    贴窗口左边缘，而正文是居中的窄列，两者永远对不齐。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@vetta-org/plugin-sdk", () => ({
	useTranslation: () => ({ t: (key: string) => key, locale: "en" }),
}));

/**
 * 宿主 UI 是链接包，自带第二份 React：radix 组件在这里渲染会 `Cannot read` useMemo。
 * 替身只保留这里用到的 `cn`；页面结构靠 `tsc --noEmit` 对着真实类型检查。
 */
vi.mock("@vetta-org/ui", () => ({
	cn: (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" "),
}));

const { CanvasHeaderLeft } = await import("../features/canvas-workspace/components/canvas-header");
const { CANVAS_TABS, CanvasTabStrip } = await import("../features/canvas-workspace/components/canvas-tab-strip");

const idle = { phase: "idle" } as unknown as Parameters<typeof CanvasHeaderLeft>[0]["state"];

afterEach(cleanup);

describe("canvas header", () => {
	it("shows the phase and nothing else", () => {
		render(<CanvasHeaderLeft state={{ ...idle, baseUrl: "http://127.0.0.1:47811" } as never} />);
		expect(screen.getByText("status.idle")).toBeTruthy();
		// 地址属于概览与诊断；打开、重启属于页内的运行时行。页头都不重复。
		expect(screen.queryByText("http://127.0.0.1:47811")).toBeNull();
		expect(screen.queryAllByRole("button")).toHaveLength(0);
	});
});

describe("canvas tab strip", () => {
	it("renders one tab per section and marks the active one", () => {
		render(<CanvasTabStrip active="models" onChange={() => undefined} />);
		const tabs = screen.getAllByRole("tab");
		expect(tabs).toHaveLength(CANVAS_TABS.length);
		expect(tabs.map((node) => node.getAttribute("aria-selected"))).toEqual(
			CANVAS_TABS.map((tab) => String(tab === "models")),
		);
	});

	it("carries no page padding of its own", () => {
		const { container } = render(<CanvasTabStrip active="overview" onChange={() => undefined} />);
		const list = container.querySelector('[role="tablist"]');
		// 通栏留白由页内那一行给，分区条自己再加一层就会与标题列错位。
		expect(list?.className ?? "").not.toMatch(/\bpx-4\b|\bpt-3\b/);
	});

	it("reports the clicked section", () => {
		const onChange = vi.fn();
		render(<CanvasTabStrip active="overview" onChange={onChange} />);
		screen.getAllByRole("tab")[2]?.click();
		expect(onChange).toHaveBeenCalledWith(CANVAS_TABS[2]);
	});
});
