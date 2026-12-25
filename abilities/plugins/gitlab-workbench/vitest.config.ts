import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
	// 宿主 UI 包（@vetta-org/ui）以源码形式分发 TSX：它同样需要自动 JSX 运行时。
	esbuild: { jsx: "automatic", jsxImportSource: "react" },
	resolve: {
		alias: [
			// 链接包自带第二份 React：radix 用 CJS require 拿到那一份，与 react-dom
			// 注册 dispatcher 的那一份不是同一个模块，一渲染就 hook null。
			// 测试里换成本仓的可访问语义替身，prop 契约仍由 tsc 对着真实类型检查。
			{
				find: /^@youth-org\/ui$/,
				replacement: fileURLToPath(new URL("./src/test/host-ui-stand-in.tsx", import.meta.url)),
			},
		],
	},
	test: {
		environment: "jsdom",
		include: ["src/test/**/*.test.ts", "src/test/**/*.test.tsx"],
		setupFiles: ["./src/test/setup.ts"],
	},
});
