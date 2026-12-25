import { describe, expect, it } from "vitest";
import { formatBytes, formatEta, formatRegisteredMedia } from "../shared/formatters/canvas-format.ts";

/**
 * 「还没登记」与「登记了 0 个」必须显示得不一样：前者是本次会话未发生的
 * 事情，后者是一个真实读数。混成同一个 0 会让用户以为登记被清空了。
 */
describe("formatRegisteredMedia", () => {
	it("renders a dash when nothing has been registered this session", () => {
		expect(formatRegisteredMedia(undefined)).toBe("—");
	});

	it("renders the real count, including zero", () => {
		expect(formatRegisteredMedia(0)).toBe("0");
		expect(formatRegisteredMedia(4)).toBe("4");
	});
});

describe("formatBytes / formatEta", () => {
	it("keeps zero explicit instead of going blank", () => {
		expect(formatBytes(0)).toBe("0 B");
		expect(formatBytes(1536)).toBe("1.5 KB");
	});

	it("hides a meaningless ETA", () => {
		expect(formatEta(0)).toBeUndefined();
		expect(formatEta(72)).toBe("1m 12s");
	});
});
