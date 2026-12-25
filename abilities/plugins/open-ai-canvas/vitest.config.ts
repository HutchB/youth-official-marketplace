import { defineConfig } from "vitest/config";

/**
 * 只服务单元测试。构建走 `vite.config.ts`（含 plugin-vite 的 federation 装配），
 * 这里不加载它，免得为了跑一个组件测试把整套插件打包链路拉起来。
 */
export default defineConfig({
	esbuild: { jsx: "automatic", jsxImportSource: "react" },
	test: {
		environment: "happy-dom",
		include: ["src/test/**/*.test.ts", "src/test/**/*.test.tsx"],
	},
});
