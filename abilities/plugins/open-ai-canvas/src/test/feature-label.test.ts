import { describe, expect, it } from "vitest";
import { featureLabel, humanizeFeatureKey } from "../shared/formatters/feature-label";

describe("humanizeFeatureKey", () => {
	it("strips the trailing Enabled and splits camel case", () => {
		expect(humanizeFeatureKey("teamsEnabled")).toBe("Teams");
		expect(humanizeFeatureKey("ecommerceVideoEnabled")).toBe("Ecommerce video");
		expect(humanizeFeatureKey("shortDramaEnabled")).toBe("Short drama");
	});

	it("keeps a key that is already a plain word readable", () => {
		expect(humanizeFeatureKey("configured")).toBe("Configured");
		expect(humanizeFeatureKey("")).toBe("");
	});
});

describe("featureLabel", () => {
	it("prefers the translation", () => {
		expect(featureLabel((key) => (key === "features.name.imageWorkbenchEnabled" ? "图片生成" : key), "imageWorkbenchEnabled")).toBe("图片生成");
	});

	it("never renders a raw key when the table has no entry", () => {
		const echo = (key: string) => key;
		const label = featureLabel(echo, "teamsEnabled");
		expect(label).toBe("Teams");
		expect(label).not.toContain("features.name.");
	});
});
