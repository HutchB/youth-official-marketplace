import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = "agent/skills/ppt-master/scripts/confirm_ui";
const appJs = readFileSync(resolve(process.cwd(), root, "static/app.js"), "utf8");
const indexHtml = readFileSync(resolve(process.cwd(), root, "static/index.html"), "utf8");
const serverPy = readFileSync(resolve(process.cwd(), root, "server.py"), "utf8");

describe("两阶段确认页与 Youth 宿主集成", () => {
	it("保留自定义配色/字体文案输入", () => {
		expect(appJs).toContain('normalized.custom = c.custom || "";');
		expect(appJs).toMatch(/name: localized\(candidate, "name"\) \|\| candidate\.name \|\| ""/);
	});

	it("使用上游 v8 的两阶段确认契约并保持 Youth 宿主集成", () => {
		expect(serverPy).toContain("RECOMMENDATION_STAGE_NAMES");
		expect(serverPy).toContain("1: 'recommendations.stage1.json'");
		expect(serverPy).toContain("2: 'recommendations.stage2.json'");
		expect(serverPy).toContain("'stage1-confirmed'");
		expect(serverPy).toContain("'final'");
		expect(serverPy).toContain("LOCK_FILE_NAME = '.confirm_ui.lock'");
		expect(serverPy).toContain("--daemon");
		expect(serverPy).toContain("_VENDOR_FLASK");
	});

	it("确认页提供两阶段进度和 Youth 品牌图标", () => {
		expect(indexHtml).toContain('id="stage-progress"');
		expect(indexHtml).toContain('id="btn-confirm"');
		expect(indexHtml).toContain("/static/brand-icon.png");
	});
});
