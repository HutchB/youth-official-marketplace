<!-- plugin-guide-revision: 3 -->
# GitHub Workbench

Youth 桌面插件工程（插件 id：`gh-workbench`）。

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
| 5 | 按扩展点选读 | `ui-slots.md` / `conversation-and-agent.md` / `message-cards.md` / `mcp.md` / `ai.md` / `browser.md` / `app-actions.md` / `styling-and-pitfalls.md` |

实现任一扩展点**之前**再读对应那章，不要凭记忆写 SDK API——这套合同变化很快。

## 常用命令

```bash
npm run check      # tsc --noEmit
npm run test       # vitest
npm run build      # 产出 dist/ 与 release/*.vettapkg

npx vetta-plugin-cli add ./release/gh-workbench-<版本>.vettapkg   # 装进正在运行的 Youth
npx vetta-plugin-cli reload gh-workbench                            # 装完提示有 pending 版本时用它
```

在仓库根（本目录之上有能力市场索引）跑：

```bash
node scripts/marketplace.mjs check   # 校验源码条目
node scripts/marketplace.mjs build   # 生成分发目录 .marketplace-build/
```

改过 `version` / `permissions` / `pluginApiVersion` 之后要回仓库根跑 `check`；正式发布由 CI 完成，
本地 `build` 只用来提前发现制品问题。首次装依赖若 `npm` 解析不到宿主包，按仓库根 `AGENTS.md`
的做法用 `.tooling/open-vetta` 里的本地路径安装。

## 测试环境的宿主 UI 替身

`src/test/host-ui-stand-in.tsx` 只在 vitest 里替换 `@vetta-org/ui`（见 `vitest.config.ts` 的
alias）。原因不是想省事：那个包在本仓链接自 `.tooling/open-vetta`，自带第二份 React，而 radix
用 CJS `require("react")` 解析，不经过 vite 的 alias——渲染任何 radix 组件都是
`Cannot read properties of null (reading 'useMemo')`。替身只提供 role / aria / 点击流，
prop 契约仍由 `npm run check` 对着真实包的类型检查。

新增宿主组件时，替身里补一份同名导出；漏了会在测试里报「不是函数」，不会被静默跳过。

## 信息不足时

插件 id、展示名、要用哪些权限、功能边界、是否立刻安装——**问用户**，不要自己假定。
