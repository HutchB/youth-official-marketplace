/**
 * 原生浏览器弹窗审计。
 *
 * 插件运行在宿主 webview 里，window.confirm / alert / prompt 会渲染成带应用名标题的
 * 浏览器原生弹窗（用户看到的是「vetta」标题栏 + 默认按钮），风格与主程序完全不一致。
 * 需要确认/提示一律走共享 DbxDialog / DbxConfirmDialog（dbx-dialog 视觉体系）。
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const SRC_ROOT = fileURLToPath(new URL("../../", import.meta.url));

function collectSourceFiles(dir: string, files: string[] = []): string[] {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) collectSourceFiles(full, files);
		else if (entry.isFile() && (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx"))) files.push(full);
	}
	return files;
}

function stripComments(source: string): string {
	return source
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/(^|\s)\/\/.*$/gm, "$1");
}

/** 单词边界：不匹配 confirmPendingWrite / showAlert 之类的自定义函数名。 */
const NATIVE_DIALOG_PATTERN = /(?<![\w.$])(?:confirm|alert|prompt)\s*\(/;

describe("原生弹窗审计", () => {
	it("源码中没有 window.confirm / alert / prompt，确认与提示走 DbxDialog", () => {
		const offenders = collectSourceFiles(SRC_ROOT)
			.filter((file) => !file.replace(/\\/g, "/").includes("/src/test/"))
			.filter((file) => NATIVE_DIALOG_PATTERN.test(stripComments(readFileSync(file, "utf8"))));
		assert.deepEqual(
			offenders.map((file) => file.slice(SRC_ROOT.length).replace(/\\/g, "/")),
			[],
		);
	});
});