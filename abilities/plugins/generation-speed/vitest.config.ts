import { defineConfig } from "vitest/config";

export default defineConfig({
	// 宿主 UI 包（@vetta-org/ui）以源码形式分发 TSX：它同样需要自动 JSX 运行时。
	esbuild: { jsx: "automatic", jsxImportSource: "react" },
	test: {
		environment: "happy-dom",
		include: ["src/test/**/*.test.ts", "src/test/**/*.test.tsx"],
		environmentOptions: {
			happyDom: {
				// 组件间接 import 的 CSS 在 happy-dom 里会被当成 <link> 去请求；本机没有 dev
				// server，那个失败会以 unhandled rejection 把整轮退出码改成 1（测试全绿却红）。
				// happy-dom 的开关在 `settings` 下，不是顶层。
				settings: {
					disableCSSFileLoading: true,
					disableJavaScriptFileLoading: true,
					fetch: { disableSameOriginPolicy: true },
				},
			},
		},
	},
});
