import { describe, expect, it } from "vitest";
import { SPEED_SMOOTH_DEADBAND, SPEED_SMOOTH_FACTOR, smoothSpeedStep } from "../domain/speed-smoothing";

describe("smoothSpeedStep", () => {
	it("uses the first target as-is", () => {
		expect(smoothSpeedStep(null, 161)).toBe(161);
	});

	it("moves partway toward a far target without overshooting", () => {
		const next = smoothSpeedStep(100, 200);
		expect(next).toBeCloseTo(100 + 100 * SPEED_SMOOTH_FACTOR);
		expect(next).toBeLessThan(200);
	});

	it("holds still when the target is within the deadband", () => {
		expect(smoothSpeedStep(161, 161 + SPEED_SMOOTH_DEADBAND)).toBe(161);
		expect(smoothSpeedStep(161, 161 - SPEED_SMOOTH_DEADBAND)).toBe(161);
	});

	it("decays a stall to zero and can restart from zero", () => {
		let value: number | null = 40;
		for (let step = 0; step < 20; step += 1) value = smoothSpeedStep(value, 0);
		expect(value).toBe(0);
		expect(smoothSpeedStep(0, 10)).toBeCloseTo(10 * SPEED_SMOOTH_FACTOR);
	});

	it("ignores non-finite targets", () => {
		expect(smoothSpeedStep(120, Number.NaN)).toBe(120);
	});
});