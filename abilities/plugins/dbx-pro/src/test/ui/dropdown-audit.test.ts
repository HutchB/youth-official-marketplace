/**
 * 表单下拉统一使用 DbxSelect。
 *
 * 原生 <select> 在 Windows/Chromium 里弹系统菜单，长列表没有最大高度限制，会直接
 * 超出插件面板/宿主窗口底边。这里扫描全部 tsx，阻止后续改动把原生 select 带回来。
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const SRC_ROOT = fileURLToPath(new URL("../../", import.meta.url));

function collectTsx(dir: string, files: string[] = []): string[] {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) collectTsx(full, files);
		else if (entry.isFile() && entry.name.endsWith(".tsx")) files.push(full);
	}
	return files;
}

/** 去掉注释后匹配 JSX 开始标签 `<select`，避免把文档注释误报成原生控件。 */
function findNativeSelect(source: string): boolean {
	const withoutComments = source
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/(^|\s)\/\/.*$/gm, "$1");
	return /<select\b/.test(withoutComments);
}

describe("表单下拉审计", () => {
	it("源码中没有原生 <select>，全部走带限高滚动的 DbxSelect", () => {
		const offenders = collectTsx(SRC_ROOT)
			.filter((file) => !file.replace(/\\/g, "/").endsWith("/shared/components/dropdown-select.tsx"))
			.filter((file) => findNativeSelect(readFileSync(file, "utf8")));
		assert.deepEqual(offenders.map((file) => file.slice(SRC_ROOT.length).replace(/\\/g, "/")), []);
	});
});