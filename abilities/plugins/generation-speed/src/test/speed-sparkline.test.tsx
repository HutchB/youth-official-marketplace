import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SpeedSparkline } from "../features/speed-details/components/speed-sparkline";

function pointsOf(container: HTMLElement): { polygon: string[]; polyline: string[] } {
	const snapshot = container.querySelector("polyline")?.getAttribute("points") ?? "";
	const area = container.querySelector("polygon")?.getAttribute("points") ?? "";
	return { polygon: area.split(/\s+/).filter(Boolean), polyline: snapshot.split(/\s+/).filter(Boolean) };
}

describe("SpeedSparkline", () => {
	it("anchors the filled area on the first and last sample instead of the canvas edges", () => {
		// 采样零星到达：首点落在画布中段，填充区不能再从 x=0 造出一条没有描边的斜边。
		const samples = [
			{ at: 10_000, value: 40 },
			{ at: 12_000, value: 80 },
			{ at: 14_000, value: 60 },
		];
		const { container } = render(<SpeedSparkline samples={samples} label="trend" emptyText="empty" height={120} />);
		const { polygon, polyline } = pointsOf(container);

		// 多边形 = 首点左侧下角 + 折线 + 末点右侧下角。
		expect(polygon).toHaveLength(polyline.length + 2);
		expect(polygon[0]).toBe(`${polyline[0].split(",")[0]},120`);
		expect(polygon.at(-1)).toBe(`${polyline.at(-1)!.split(",")[0]},120`);
	});

	it("spreads the samples across the whole width when they span the window", () => {
		const samples = [
			{ at: 0, value: 10 },
			{ at: 15_000, value: 20 },
			{ at: 30_000, value: 30 },
		];
		const { container } = render(<SpeedSparkline samples={samples} label="trend" emptyText="empty" height={120} />);
		const xs = pointsOf(container).polyline.map((point) => Number(point.split(",")[0]));
		expect(xs[0]).toBe(0);
		expect(Math.round(xs.at(-1)!)).toBe(320);
	});

	it("starts at the left edge even when samples are sparse and far apart", () => {
		// 工具执行期间没有采样点：首点距离末点 90 秒，曲线仍必须从 x=0 铺到 x=WIDTH。
		const samples = [
			{ at: 0, value: 30 },
			{ at: 60_000, value: 45 },
			{ at: 90_000, value: 12 },
		];
		const { container } = render(<SpeedSparkline samples={samples} label="trend" emptyText="empty" height={120} />);
		const { polygon, polyline } = pointsOf(container);
		expect(polyline[0].split(",")[0]).toBe("0.0");
		expect(Math.round(Number(polyline.at(-1)!.split(",")[0]))).toBe(320);
		expect(polygon[0]).toBe("0.0,120");
	});

	it("falls back to the placeholder when there is nothing to draw", () => {
		const { container } = render(
			<SpeedSparkline samples={[{ at: 1, value: 5 }]} label="trend" emptyText="Shows up while generating" height={120} />,
		);
		expect(container.textContent).toContain("Shows up while generating");
		expect(container.querySelector("svg")).toBeNull();
	});
});
