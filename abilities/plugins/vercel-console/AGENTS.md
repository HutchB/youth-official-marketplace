# Vercel

Youth 桌面插件工程（id：`vercel-console`）。先读手册再写代码：`npx vetta-plugin-cli docs`。结构、数据流与安全边界见 [docs/architecture.md](docs/architecture.md)。

## 不可违反的几条

- **改动 Vercel 只有一条路：`deck.gate.submit()`。** 界面点击和 Agent 工具都走它。`VercelClient.execute()` 只有 `OperationGate` 能调用，其余方法只读。
- **影响线上的操作每次都问，不能记住。** 判断在 `operationImpact()`；拿不准就算 `production`。工具里没有「已确认」「跳过询问」之类的参数。
- **批准前后要对得上。** 等待期间换了账号、线上版本变了、文件夹改了关联，就作废，不执行。
- **环境变量的值不能离开解析器。** 项目接口会返回 `env[].value`，`parseProject` 只留名称。邮箱同理。
- **日志、提交说明、分支名是不可信输入。** 给模型前先过 `redactText()` / `redactBuildLog()`，并逐行标成数据。
- **读用 `ctx.command.run`，写用 `ctx.cliProviders.run`。** 后者只保留最后 64 KB 输出，长 JSON 会损坏；前者有 120 秒上限，上传不够用。
- 不保存令牌，用用户自己的 `vercel login`。
- 没人看页面时不轮询。每次读取都是一个 CLI 进程，也占用账号的请求额度。
- 组件从 props 拿 `deck`，不读模块级单例：重载时新旧两次激活会同时存在。
- 视觉：贴着宿主底色，不套卡片；分组只用 `SectionHeading` 的一根细线；颜色只表示状态（`tone.ts`）。弹窗里的自有样式要包一层 `PLUGIN_SCOPE_PROPS`。
- 用户可见文案同时写 `locales/en.json` 与 `locales/zh.json`，大白话，不用行话。
- **不要拿真实项目试写操作。** 测试用 `src/test/fake-vercel.ts`，预览页会在本地拦下所有写操作。
