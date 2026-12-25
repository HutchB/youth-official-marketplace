// @ts-nocheck — plugin-vite 内部 vite 通过 symlink 指向 open-vetta/.bun/，
// 与本包 node_modules/vite 是两个物理实例。rollup 的私有属性类型不兼容导致
// vite.config.ts 的 PluginOption 签名冲突；运行时构建完全正常，仅 IDE 红线。
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { vettaPluginFederation } from "@vetta-org/plugin-vite";

export default defineConfig({
	base: "./",
	plugins: [
		{
			name: "wep-runtime-resources",
			generateBundle() {
				for (const source of ["detail.json", "detail.zh.json"]) {
					this.emitFile({
						type: "asset",
						fileName: `assets/${source}`,
						source: readFileSync(new URL(source, import.meta.url)),
					});
				}
			},
		},
		tailwindcss(),
		vettaPluginFederation({
			name: "web_element_picker",
			entry: "./src/index.tsx",
		}),
	],
	esbuild: {
		jsx: "automatic",
		jsxImportSource: "react",
	},
});
