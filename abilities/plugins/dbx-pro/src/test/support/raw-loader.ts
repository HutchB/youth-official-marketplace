/**
 * 测试环境 raw loader —— 模拟 Vite 的 `?raw` / `?url` 后缀。
 *
 * Node.js ESM 默认只认识 .js/.mjs/.cjs/.json，遇到 .css 或带 ?raw 的路径
 * 会在 resolve 阶段就报 ERR_UNKNOWN_FILE_EXTENSION。
 * 所以必须同时 hook resolve（把 .css / .css?raw 标记 format=module）
 * 和 load（读文件内容 → export default 字符串）。
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RAW_OR_URL = /\?(raw|url)$/;
const ASSET_EXT = /\.(css|json|html|svg|png|jpg|jpeg|gif|woff2?|ttf|eot)$/i;

export async function resolve(
	specifier: string,
	context: { parentURL?: string; conditions?: string[] },
	nextResolve: (specifier: string, context: unknown) => Promise<{ format?: string; url: string }>,
): Promise<{ format?: string; url: string; shortCircuit?: boolean }> {
	// 相对路径 + 带 ?raw/?url 或 asset 扩展名 → 标记 format=module 让 Node 不拒
	if (
		(specifier.startsWith("./") || specifier.startsWith("../")) &&
		(RAW_OR_URL.test(specifier) || ASSET_EXT.test(specifier))
	) {
		const result = await nextResolve(specifier, { ...context, format: "module" });
		return { ...result, format: "module" };
	}
	return nextResolve(specifier, context);
}

export async function load(
	url: string,
	context: { format?: string },
	nextLoad: (url: string, context: unknown) => Promise<{ format: string; source: string | Buffer }>,
): Promise<{ format: string; source: string; shortCircuit?: boolean }> {
	const match = url.match(RAW_OR_URL);
	if (!match) {
		// Vite 允许无后缀直接 import 图片资源（如 `import dbxIcon from "../../assets/icon.png"`）。
		// 测试里不需要真实图片数据，导出文件路径字符串即可让 <img src> 通过渲染。
		if (/\.(png|jpe?g|gif|webp|svg)$/i.test(url)) {
			return {
				format: "module",
				source: `export default ${JSON.stringify(fileURLToPath(url))};`,
				shortCircuit: true,
			};
		}
		// database-icons.ts 用 Vite 的 import.meta.glob 收集本地图标资产；node:test 没有 Vite，
		// 这里只替换该模块为无图标兜底，避免组件测试加载真实模块时报 import.meta.glob 不是函数。
		if (/\/src\/domain\/database-icons\.ts$/.test(url)) {
			return {
				format: "module",
				source: 'export function resolveDatabaseIcon() { return null; }',
				shortCircuit: true,
			};
		}
		// Vite 允许无 import attribute 的 JSON 默认导入；Node ESM 会把它当 JS 解析并报错。
		if (/\.json$/i.test(url)) {
			try {
				const content = readFileSync(fileURLToPath(url), "utf-8");
				return {
					format: "module",
					source: `export default ${content};`,
					shortCircuit: true,
				};
			} catch (err) {
				console.warn(`[raw-loader] 无法加载 ${url}: ${(err as Error).message}`);
			}
		}
		return nextLoad(url, context);
	}

	const [, suffix] = match;
	const cleanUrl = url.replace(RAW_OR_URL, "");

	try {
		if (suffix === "raw") {
			const content = readFileSync(fileURLToPath(cleanUrl), "utf-8");
			return {
				format: "module",
				source: `export default ${JSON.stringify(content)};`,
				shortCircuit: true,
			};
		}
		if (suffix === "url") {
			return {
				format: "module",
				source: `export default ${JSON.stringify(cleanUrl)};`,
				shortCircuit: true,
			};
		}
	} catch (err) {
		console.warn(`[raw-loader] 无法加载 ${cleanUrl}: ${(err as Error).message}`);
	}
	return nextLoad(url, context);
}
