/**
 * 「功能开放」PATCH 请求体的唯一规则：在现有值上强制开三项，其余原样保留。
 *
 * 这条规则值得钉住，因为写错一次就会把用户已经在用的开关（短剧、任务中心…）
 * 一起覆盖成 false——画布 PATCH 是整结构体覆盖，不是补丁合并。
 */
import { describe, expect, it } from "vitest";
import { seededFeatureRequest } from "../../server/src/bridge/feature-defaults-body.ts";

describe("seededFeatureRequest", () => {
	it("keeps every existing switch and only turns the local three on", () => {
		const body = seededFeatureRequest({
			welcomeEnabled: true,
			shortDramaEnabled: true,
			taskCenterEnabled: false,
			creditsEnabled: true,
			teamsEnabled: false,
			imageWorkbenchEnabled: false,
			videoWorkbenchEnabled: false,
			frontendModelsEnabled: false,
		});

		expect(body).toMatchObject({
			shortDramaEnabled: true,
			taskCenterEnabled: false,
			creditsEnabled: true,
			imageWorkbenchEnabled: true,
			videoWorkbenchEnabled: true,
			frontendModelsEnabled: true,
		});
	});

	it("drops envelope fields that are not part of the request body", () => {
		const body = seededFeatureRequest({
			welcomeEnabled: true,
			configured: false,
			updatedBy: "yorkchiu",
			updatedAt: "2026-12-06T00:00:00Z",
		});

		expect(body).not.toHaveProperty("configured");
		expect(body).not.toHaveProperty("updatedBy");
		expect(body).not.toHaveProperty("updatedAt");
		expect(body).toHaveProperty("welcomeEnabled", true);
	});
});
