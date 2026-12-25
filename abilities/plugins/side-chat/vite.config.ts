// @ts-nocheck — 与其余插件相同的实例分裂问题：plugin-vite 内部的 vite 与本包
// node_modules/vite 是两个物理实例，rollup 私有类型不兼容，只影响 IDE 红线。
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { vettaPluginFederation } from "@vetta-org/plugin-vite";

// 宿主 UI 包（.tooling 里的 junction）自带一份 React；不把 react 钉到本包这一份，
// 测试里就会出现两个 React 实例，hook 读到 null（"Cannot read properties of null"）。
const reactRoot = fileURLToPath(new URL("./node_modules/react", import.meta.url));
const reactDomRoot = fileURLToPath(new URL("./node_modules/react-dom", import.meta.url));

export default defineConfig({
	base: "./",
	resolve: {
		alias: [
			{ find: /^react$/, replacement: `${reactRoot}/index.js` },
			{ find: /^react\/jsx-runtime$/, replacement: `${reactRoot}/jsx-runtime.js` },
			{ find: /^react\/jsx-dev-runtime$/, replacement: `${reactRoot}/jsx-dev-runtime.js` },
			{ find: /^react-dom$/, replacement: `${reactDomRoot}/index.js` },
			{ find: /^react-dom\/client$/, replacement: `${reactDomRoot}/client.js` },
		],
	},
	plugins: [
		tailwindcss(),
		vettaPluginFederation({
			name: "side_chat",
			entry: "./src/index.tsx",
			// 宿主设计系统组件（@vetta-org/ui）由应用单例提供，不打进插件包。
			hostUi: true,
		}),
	],
	esbuild: { jsx: "automatic", jsxImportSource: "react" },
	test: { environment: "jsdom" },
});
