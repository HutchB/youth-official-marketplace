# GitLab Workbench

Youth 桌面插件工程（插件 id：`gitlab-workbench`）。

**本文件不讲规则，只告诉你去哪读。** 规则在手册里，手册随 SDK 升级；写在这里的任何一条都会
停在这个工程创建那天。两者冲突时一律以手册为准。

## 第一步：装依赖，找到手册

```bash
npm install
npx vetta-plugin-cli docs --check-latest
```

`npm install` 必须先跑：`vetta-plugin-cli` 是 `@vetta-org/plugin-cli` 的命令名，装完才在
`node_modules/.bin` 里。还没装就想跑，用全名 `npx @vetta-org/plugin-cli docs`。

它打印手册目录的**绝对路径**、手册对应的 SDK 版本，以及本工程与所属 hub 的位置。
**不要硬编码这个路径**：工作区可能把依赖提升到仓库根，一仓多插件时各插件还可能钉不同版本。

输出里出现 `Manual is behind` 或 `This brief is stale` 就按它给的命令升级，再重跑一次。

## 第二步：按顺序读手册

| 顺序 | 文件 | 何时读 |
| --- | --- | --- |
| 1 | `README.md` | **总是先读**：能力矩阵、信任模型、**不可违反的红线**、导航 |
| 2 | `getting-started.md` | 首次写代码、构建、安装调试 |
| 3 | `manifest.md` | 写/改 `plugin.json`、贡献智能体与团队 |
| 4 | `permissions.md` | 选定权限列表之前 |
| 5 | 按扩展点选读 | `ui-slots.md` / `conversation-and-agent.md` / `styling-and-pitfalls.md` |

实现任一扩展点**之前**再读对应那章，不要凭记忆写 SDK API——这套合同变化很快。

## 常用命令

```bash
npm run check      # tsc --noEmit
npm run test       # vitest
npm run build      # 产出 dist/ 与 release/*.vettapkg
```

本目录的 `node_modules` 指向同一仓库内相邻插件的依赖（同一套版本），正式构建由 CI 的
`npm ci` 完成。

## 权限分级

`src/index.tsx` 里 `REQUIRED` 缺一个就告警；`OPTIONAL`（含 `ui.slot.tool-call`）缺了只写日志并降级，
**不要**把可选贡献点放进告警：装插件时授权过一轮，之后新增的权限不会自动获得。

## 面板矩形与浮层

活动栏、侧栏页都在面板矩形内，禁止 `fixed` / portal 到 body。需要浮层的界面（合并请求预览）
走 `ui.slot.global` 注册的 `ProjectPreviewHost`，面板只往 store 写 `openPreview(...)`。

## 连接引导

`domain/connect-guide.ts` 生成「让 AI 装/登录」的提示词。改平台命令或验证步骤只改这一处；
不要把任何具体实例地址写进代码或测试。

## 对话里的呈现

`gitlab_inbox` 在对话中以卡片渲染（`features/conversation/`）。改工具输出字段时同步改那里：
卡片只认 `items[].{ref,title,waitingFor,host,project,url,reminders}` 与 `total`/`failures`/`error`。

## 改接口层之前

`domain/` 是唯一对 GitLab 方言负责的地方。改端点之前先在 `src/test/fake-glab.ts` 把真实的响应
形状写成测试：分页、`scope` 过滤、实例隔离这些错误不会报错，只会安静地返回错的数据。

## 信息不足时

插件 id、展示名、要用哪些权限、功能边界、是否立刻安装——**问用户**，不要自己假定。
