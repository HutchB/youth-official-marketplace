import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = "agent/skills/ppt-master/scripts/confirm_ui";
const appJs = readFileSync(resolve(process.cwd(), root, "static/app.js"), "utf8");
const indexHtml = readFileSync(resolve(process.cwd(), root, "static/index.html"), "utf8");
const serverPy = readFileSync(resolve(process.cwd(), root, "server.py"), "utf8");

describe("确认页自定义配色与上一步导航", () => {
	it("初始化与选择设计方向时保留 custom 文本", () => {
		expect(appJs).toMatch(/name: localized\(c0, "name"\) \|\| c0\.name \|\| "",\s*custom: c0\.custom \|\| ""/);
		expect(appJs).toMatch(/name: localized\(t0, "name"\) \|\| t0\.name \|\| "",\s*custom: t0\.custom \|\| ""/);
		expect(appJs).toMatch(/name: localized\(c, "name"\) \|\| c\.name \|\| "",\s*custom: c\.custom \|\| ""/);
		expect(appJs).toMatch(/name: localized\(typography, "name"\) \|\| typography\.name \|\| "",\s*custom: typography\.custom \|\| ""/);
	});

	it("提供上一步按钮并允许读取上一阶段推荐", () => {
		expect(indexHtml).toContain('id="btn-prev-stage"');
		expect(appJs).toContain('prev_step: "上一步"');
		expect(appJs).toContain('fetchJson("/api/recommendations?stage=2", "recommendations")');
		expect(appJs).toContain("function goBackStage()");
		expect(serverPy).toContain("requested = request.args.get('stage')");
		expect(serverPy).toContain("_stage_recommendations_path(confirm_dir, stage_num)");
	});
});
