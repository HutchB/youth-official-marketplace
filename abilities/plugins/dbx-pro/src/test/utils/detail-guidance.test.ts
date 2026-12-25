/**
 * 能力中心详情入口引导守卫。
 *
 * 用户反馈：详情页原本只写「打开活动栏里的页签」，但活动面板默认不占栏，新用户找不到
 * 完整工作台。这里锁定中英文步骤必须给出左侧工作台、输入栏按钮和活动面板三个入口，
 * 并说明数据源管理位置。
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const PLUGIN_ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..");

function stepCopy(file: string): string {
	const detail = JSON.parse(readFileSync(join(PLUGIN_ROOT, file), "utf8"));
	const steps = detail.blocks.find((block: { type?: string }) => block.type === "steps");
	assert.ok(steps && Array.isArray(steps.items), `${file} 缺少 steps 区块`);
	return steps.items.map((item: { title: string; description: string }) => `${item.title} ${item.description}`).join("\n");
}

describe("能力详情入口引导", () => {
	it("中文步骤写明左侧数据库工作台、输入栏数据库按钮、活动面板及数据源管理入口", () => {
		const text = stepCopy("detail.zh.json");
		for (const keyword of ["数据库工作台", "输入栏", "数据库", "活动面板", "dbx", "新建数据源", "数据源管理", "管理数据源"]) {
			assert.ok(text.includes(keyword), `中文详情步骤缺少入口引导关键词：${keyword}`);
		}
	});

	it("英文步骤与中文保持同等入口信息", () => {
		const text = stepCopy("detail.json");
		for (const keyword of ["Database Workbench", "input bar", "Database", "activity panel", "dbx", "Manage data sources", "New data source"]) {
			assert.ok(text.includes(keyword), `English detail steps missing entry guidance keyword: ${keyword}`);
		}
	});
});