# 麻花小说网（Mahua Novels）插件工程

在这个目录里开发。命令都作用于最近的 `plugin.json`。

```bash
npm install
npm run check      # tsc --noEmit
npm test           # vitest
npm run build      # dist/ + release/mahua-<version>.vettapkg
npm run validate   # 用宿主自己的清单解析器校验 plugin.json
```

依赖来自 `file:../../../.tooling/open-youth/packages/plugins/*`（这几个包不在公共 registry）。
手册用 `npx vetta-plugin-cli docs` 查，别硬编码 `node_modules` 路径。

## 三条不可让步的架构约束

1. **进度只由 `src/domain/novel-flow.ts` 计算。** `routeNovel(state)` 是纯函数，只返回
   `worker / task / chapter / reasonKey`，不返回工具 id、不读存储、不取时间。任何"下一步"的判断
   如果不在这个函数里，就是错的。
2. **写操作只有 `StudioService` 一个入口。** 工具和视图都调它，门禁（`requireEntitlement`）在
   服务层判一次。不要在工具或组件里直接碰仓储或门禁。
3. **领域层不出自然语言。** 失败与理由都是 key（`reason.*` / `checkpoint.*` / `error` 码），
   `ctx.i18n.t` 或 `useTranslation` 负责变成人话。账本里的 `checkpoints` 只存 `noteKey` + 参数，
   不存句子——存了句子，换语言就得迁移已写好的稿件。新增文案必须同时进 `locales/en.json` 与
   `locales/zh.json`，否则 `test/manifest-guards.test.ts` 会失败。

## 目录职责

| 目录 | 放什么 | 不放什么 |
| --- | --- | --- |
| `src/domain/` | 状态机与纯函数 | IO、时钟、模型调用、文案 |
| `src/repository/` | 稿件账本，一次推进一次 `commit()` | 业务校验 |
| `src/entitlement/` | 离线验签与门禁 | 网络请求、身份绑定 |
| `src/application/` | `StudioService`：唯一写入口 | JSX、工具注册 |
| `src/tools/` | 36 个 Agent 工具的薄适配器（读 12 / 写 24），按弧分文件：`reading-` / `foundation-` / `outline-` / `chapter-` / `ledger-tools.ts`，`register-novel-tools.ts` 只做总装 | 状态转移逻辑 |
| `src/application/tool-*.ts` | 工具共用的 schema 片段与输出整形 | 具体工具注册 |
| `src/scenarios.ts` | `scope_use` 的唯一口径 | 场景判断逻辑 |
| `src/features/workbench/components/` | 工作台七帧（`pages/`）与外壳（`shell/`），一文件一组件 | 直接读写存储、发指令 |
| `src/features/workbench/hooks/` | `use-studio-state`（只读快照）、`use-workbench-route`（帧内 state）、`use-studio-runtime-ready`（入口闸）、`use-team-reveal`、`use-translator`、`register-console-feed`（五个 Agent hook） | 业务规则 |
| `src/features/workbench/console-timeline/` | 事件流的文案与取值（`tool-catalog` / `tool-event-description` / `use-console-timeline`） | 状态、持久化 |
| `src/application/console-log/` | `console-log-event` / `console-log-store`（环形 200 条）/ `console-log-storage` | JSX |

封面是算出来的，不是画出来的：`features/workbench/components/shell/Cover.tsx` 用 `coverSeed(seed)`
挑层次与母题，同一本书每次一样、不同的书不一样（ADR 0020 §4）。不要换成位图或网络图片。

`agent/` 是**包**而不是散文件（ADR 0019）：`prompts/`（`routing.md` 路由提示 + `team-workflow.md` 团队
流水线 + `briefs/` 两份成员任务书）、`skills/novel-craft/` 与 `skills/longform-continuity/`（各带一份
`SKILL.md` 与 `references/`）、`styles/`、`voice.md`；`plugin.json` 用 `agent.systemPrompt.promptPaths` 与
`agent.skillPaths` 引用它们，技能默认 `hidden`——它们是团队内部按需加载的，不是侧栏里的另一排入口。工艺库**不**在运行时
读盘——`npm run references` 把它编成 `src/reference/library.generated.ts`（ADR 0012），改完 `.md` 必须重跑，
否则 `mahua_reference` 给出的还是旧文本。
`CONTEXT.md` 是双语领域词汇表：加字段改词先改它，再改代码——词不一致比代码不一致更难查。

## 对话桥

视图里**没有输入框**，也没有派活按钮。工作台只显示状态与下一步；真正写小说发生在宿主对话里（ADR 0008）。
七帧（`src/features/workbench/workbench-pages.ts`）：书架 `shelf` → 书库 `library` → 书页 `book` →
阅读 `reader` → 伏笔账本 `ledger` → 运行台 `console` → 激活 `activation`；
路由是 `src/features/workbench/hooks/use-workbench-route.ts` 里的帧内 state，不写宿主路由、不写存储。
`console` / `activation` 是 bare 帧：收起左栏、不渲染同步带。

- 唯一允许碰 `ctx.conversation` 的文件是 `src/features/workbench/hooks/use-team-reveal.ts`，
  守卫 `test/manifest-guards.test.ts` 钉死这一点。宿主没有「聚焦侧栏对话」的 API，所以这里只能
  `insertText("")` 点亮输入条 + 一条 `team.hint` 提示：**只把视线送过去，不带指令**。
- 单向同步：侧栏对话 → 落盘 → 工作台读到新状态。`WorkbenchSurface` 只订阅事件流里的落盘事件，
  到了就 `refresh()` 重读仓储；界面从不反向写信箱，也没有「提交本章」这类按钮。
- 卡片上写的下一步来自 `routeNovel(book)` 的 key（`reason.*`），与模型看到的是同一条判断。

## 运行台事件流（ADR 0027 §1 修订）

运行台中上栏是真事件，来源只有一处：`src/features/workbench/hooks/register-console-feed.ts` 的
`ctx.agent.registerHook`
（`PreToolUse` / `PostToolUse` / `PostToolUseFailure` / `SubagentStart` / `SubagentStop`，权限
`agent.hooks.register` 与 `agent.hookHandler.execute`）。

- **钩子只读**：handler 一律返回 `undefined`，不改工具入参、不拦调用。想改变行为就去改工具，别改流。
- **不写 `toolNames`**：插件工具的 hostName 会被宿主加命名空间，猜错就是静默永不触发。
  所有工具事件都进来，在 `tool-event-description.ts` 里按 `tool-catalog.ts` 过滤。
- **不推测归属**：插件工具不写「是哪位成员在写」；只有团队工具自带 `target` / `recipients` 才写其名。
- **流不是账本**：`console/feed.json` 是环形缓存（200 条），可一键清空；可恢复的事实只有
  `book.checkpoints`。两者在界面上分栏，不混排。
- **不编监控数据**：上下文占用与队列深度不在钩子载荷里，界面就不显示——不拿落盘字段充数。
  模型名与耗时是宿主真实交付的字段（`event.model`、`toolUseId` 配对出的 `ms`），可以显示。
- 文案 key 是拼出来的（`console.origin.<origin>`、`phase.<phase>` 这类），通用 locale 守卫扫不到；
  `test/feed-describe.test.ts` 负责对账 `consoleLogCatalogKeys()` 与两侧语言文件。

## 插件必须自足（ADR 0010）

不引用任何别的插件的实体：团队成员只写本清单里声明的 `mahua-*` id，工具 id 只带 `mahua_`
前缀，`permissions` 精确等于实际用到的那 12 项（含 hook 两项、`ui.slot` 两枚：标签与回合卡片）。三份断言在
`test/manifest-guards.test.ts`。

## 入口形状（ADR 0025 补注四，2026-10 修订；2026-11 收回整页路由）

工作台**一张界面，一个宿主形态，一条自己的全屏路**：

| 注册 | id | 权限 | 在宿主里长什么样 |
| --- | --- | --- | --- |
| `ctx.ui.registerActivityTab` | `studio` | `ui.slot.activity-tab` | 活动面板上的一枚标签，日常就在这里写 |

- **整页路由那一面已删。** `registerWorkspaceView` 曾经给「全屏工作台」当过出口，但它交付的是
  *另一种界面*：宿主侧栏、页头、返回逻辑一起带进来，退出还要靠 `history.back()`。用户要的是
  「点下去，这张工作台自己铺满窗口」，不是换一个宿主页面。删掉它同时消掉三类隐患：
  多一条 `ui.slot.workspace-view` 权限、多一份挂载器、多一条「从侧栏进来没有退出键」的分支。
- **全屏 = 自绘覆盖层。** 活动面板有一条硬底线：`ACTIVITY_PANEL_MIN_CHAT_AREA = 384`，面板再宽
  也要给会话区留 384px（`resolveActivityPanelWidth` 在 atom 层统一夹紧，插件传多大都无效）。
  所以全屏不能靠 `setActivityPanelWidth`，只能 `createPortal(..., document.body)` 到一个
  `fixed inset-0` 的容器，再顺手调 `document.documentElement.requestFullscreen()` 进窗口全屏。
  后者可能被 Electron 拒（于是只剩覆盖层），所以它是加分项，不是前提。
- **portal 出去的节点必须自带作用域根。** 插件 CSS 全部编译进
  `@scope ([data-vetta-plugin-root=mahua-writing-team])`，`@scope` 只匹配根的**后代**：
  覆盖层不带这个属性就一点样式都没有（连 `fixed` 都不生效），带了 class 也一样静默失效。
  所以 `PanelOverlay` 只在根上写属性 + `style={{ display: "contents" }}`，**不挂 class**。
- **`z-index` 只有一个来源**：`OVERLAY_Z_INDEX`（`fullscreen.ts`）。别处写数字字面量就是第二个真相。
- **Esc 与卸载都要能退出**：真进了窗口全屏之后 Esc 被浏览器收走，页面只收到 `fullscreenchange`，
  所以 `watchOsFullscreenExit` 盯的是这个事件；宿主关面板时组件直接消失，退全屏由卸载负责，
  否则窗口会卡在全屏里。
- **缺 API 不能连带失守**：可选注册面各自套 `optional` / `optionalVoid`，一面注册失败不影响标签页那一面。
- `registerToolCallSlot` / `registerNewSessionContext` 仍为作废（ADR 0011）：对话里不再插入
  插件自己的卡片，团队的时间流统一进运行台。
- `scope_use: ["conversation", "project"]`，与 `src/scenarios.ts` 的 `SCENARIOS` 同一口径（fail-closed）。
- `initiallyVisible: false`：默认只入池不上栏。上栏由工具调用 / 章节卡片（`openActivityTab`）
  或用户从面板「+」自己添加触发；加过一次的工作区宿主会记住。取证与四条件见 ADR 0025 末尾补注。
- 凭证判断不在注册处：未激活时同一枚标签渲染 `ActivationPage`，所以入口从装上开始就一直在。

`test/manifest-guards.test.ts` 钉住入口形状（`registerActivityTab` 一次、**没有** `registerWorkspaceView`、
有 `scope_use`、`initiallyVisible: false`、走 `useStudioRuntimeReady` 闸门）与权限集合
（`ui.slot.*` 恰好 `ui.slot.activity-tab`、`ui.slot.turn-card` 两项），以及覆盖层的归属：
`data-vetta-plugin-root` 只许出自 `PanelOverlay.tsx`，`createPortal` / `fixed` / 数字 `z-index`
只许出现在覆盖层与拿着它的外壳里。

## 渲染失败的兜底

`WorkbenchMount` 在运行时就绪之后把整张工作台包进 `WorkbenchBoundary`（类组件 + `getDerivedStateFromError`）。
只兜**渲染**错误，不兜存储读写（那条路已经有 `data.error`）。它的意义不是好看的失败页，而是把
「标签页里一片空白」换成一句能读的话加一枚重试键——面板里没有控制台，空白等于没有线索。

## 已知的宿主约束

- 面板类 slot 里的 `fixed` 盖不住宿主的标签条与侧栏——这是覆盖层必须 portal 到 `document.body`
  的原因，也是它必须自带作用域根的原因（见上）。
- 标签 `icon` 用 React 节点（`createElement("span", { className: STUDIO_TAB_ICON })`），因为 `iconUrl` 只对图片图标有值；
  iconify class 靠 `@plugin "@iconify/tailwind4";` 生成 CSS，写错了标签栏是空格子且无报错。
- `src/style.css` 只导 `tailwindcss/theme.css` + `utilities.css`，**不写裸 `@theme`**：`plugin-vite` 会注入 `@vetta-org/plugin-sdk/tailwind-theme.css`。工作台另有一段 `@theme inline { … }`（ADR 0006 补注）：它只把取值内联成本插件的工具类、不向 `:root` 发射变量，并且**不重声明宿主占用的 `--color-*` 名**（改名表写在文件头：`card→raised`、`muted→ink-soft`、`accent→cinnabar`、`success→pass`、`danger→fail`）。
- 标签 `label` 用 `%catalogKey%`（宿主侧 `resolvePluginText` 会翻）。
- 清单未知字段 fail-closed：用到 `members[].instructionsPath` 就必须 `pluginApiVersion: ^2.3.0`。
- 改了代码不 bump `version`，宿主不会重新加载。

## 改完一个版本的检查清单

- [ ] `npm run check` / `npm test` / `npm run build` / `npm run validate` 全绿
- [ ] 运行内容变了 → `node scripts/marketplace.mjs bump --slug mahua-writing-team --apply`（五份身份文件一起改）
- [ ] `ability.json` / `plugin.json` 的 `version` 与 `package.json` 一致
- [ ] 新增的 `reason.*`、`status.*`、`task.*`、`finding.*`、`activation.reason.*` 两侧语言文件都有
- [ ] 上游能力面有新增时，同步 `test/manifest-guards.test.ts` 的 `PARITY` 表与 ADR 0009 的矩阵
- [ ] 需要抬 `minAppVersion` 时同步 `.youth/marketplace.source.json`
