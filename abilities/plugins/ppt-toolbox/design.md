# PPT Toolkit UI 设计规范

> 修改 `src/features/**`、`src/shared/components/**` 或 `src/style.css` 前先读完本文。
> 插件内界面以宿主主题 token 为唯一颜色来源。

---

## 0. 适用范围

- 工作区视图 `deckboard`：`src/features/ppt-toolbox/components/**`、`src/shared/components/**`、`src/style.css`。
- 任何包含 `className=` 或页面样式的 React / HTML 文件。

---

## 1. 设计原则

1. **文档优先，界面退后。** 用户打开这个插件的第一目标是看到最终交付的 PPT 文件和每一页幻灯片。工具栏、元数据和流程说明都要让位于文档本身，不用大面积主色、渐变或装饰图形抢焦点。
2. **中性纸面分层。** 层级靠宿主 token 混合出的明度台阶表达：`canvas → surface → raised → inset → well`。普通卡片、面板、按钮不使用投影，不使用装饰边框；只有真正悬浮的层（菜单 / 弹层 / toast）允许 `--ppt-shadow-pop`。
3. **企业级克制。** 不使用毛玻璃 / `backdrop-filter`、不使用彩色渐变、不使用霓虹发光、不使用大圆角（禁 `rounded-3xl`）和任意像素圆角。每屏只保留一个实心主按钮。
4. **一致的字号与间距。** 最小字号 11px；正文 12.5px；卡片标题 13–14px；页面标题 20px。间距走 4 / 8 / 12 / 16 / 20 / 24px 阶梯，默认节奏 8px。
5. **真实状态，不伪造结果。** 未生成的导出显示明确的等待说明和下一步，不用假进度条；错误用语义色展示并给出重试。

---

## 2. 颜色令牌

### 2.1 插件内（`.ppt-root`，`src/style.css`）

全部从宿主语义 token 派生，随 `[data-theme]` / `[data-mode="dark|light"]` 自动切换：

| 用途 | 令牌 | 来源 |
| --- | --- | --- |
| 画布底 | `--ppt-canvas` | `var(--background)` |
| 面板纸面（左右栏共用） | `--ppt-surface` | `var(--card)` |
| 卡片 / 列表容器 | `--ppt-raised` | 浅 `color-mix(card 95%, foreground 5%)`；暗 `color-mix(card 92%, foreground 8%)` |
| 内嵌槽 / 输入框 / 缩略图轨道 | `--ppt-inset` | 浅 `color-mix(card 90%, foreground 10%)`；暗 `color-mix(card 85%, foreground 15%)` |
| 深槽 / 进度轨道 | `--ppt-well` | 浅 `color-mix(card 86%, foreground 14%)`；暗 `color-mix(card 78%, foreground 22%)` |
| 浮层 | `--ppt-popover` | 浅 `var(--popover)`；暗 `--ppt-raised` |
| 悬停水痕 | `--ppt-wash` / `--ppt-wash-strong` | `foreground` 6% / 10% |
| 主 / 次 / 弱文字 | `--ppt-ink` / `--ppt-ink-soft` / `--ppt-ink-faint` | `foreground` / `color-mix(foreground 80%, card)` / `muted-foreground` |
| 细线 / 必要线 | `--ppt-line-soft` / `--ppt-line` | `color-mix(border 58%, transparent)` / `border` |
| 主强调色 | `--ppt-accent` / `--ppt-accent-soft` | `var(--primary)` / `color-mix(primary 14%, card)` |
| 弹层投影 | `--ppt-shadow-pop` | 宿主 `var(--shadow-xl)`；其余场景恒为 `none` |

### 2.2 语义色白名单

| 语义 | 背景 | 文字 |
| --- | --- | --- |
| 成功 / 在线 | `bg-emerald-500/12` | `text-emerald-600 dark:text-emerald-400` |
| 警告 / 等待 | `bg-amber-500/15` | `text-amber-700 dark:text-amber-400` |
| 错误 | `bg-red-500/10` | `text-red-600 dark:text-red-400` |

主色底上的文字一律 `text-primary-foreground`，不得写死白色。

---

## 3. 圆角、阴影与层次

| 元素 | 圆角 |
| --- | --- |
| 面板 / 卡片 / 侧栏 | 10px（`rounded-xl`） |
| 按钮 / 输入框 / 小控件 | 6px（`rounded-lg`） |
| 徽章 / 小图标容器 / 页号色块 | 4px（`rounded`） |
| 胶囊 / 开关 | `rounded-full` |

- 主纸面、卡片、侧栏、按钮无 `shadow-*`；唯一例外是舞台上的幻灯片缩略图和弹层。
- 不使用 `border` 作为卡片轮廓；只有在独立面板之间、输入框聚焦或必要分隔时才使用 `--ppt-line-soft` 细线。
- 同阶底色不得嵌套：`--ppt-inset` 容器内不再放 `--ppt-inset` 控件。

---

## 4. 间距与布局

- 工作区整体：根容器使用画布底色并留出 `12–16px` 外边距，避免贴住宿主侧栏；左侧项目栏是独立的中性面板（248px，窄宽变为顶部列表），右侧主面板同样是独立面板并对内滚动。两栏之间与宿主之间都以间距分隔，不用边界线贴合。
- 工作区主页自上而下：
  1. **顶栏**：项目标题、元信息标签、「继续编辑」与刷新操作，下接阶段步骤与流程提示；不显示项目目录或插件自身路径；
  2. **交付文件区**：最终生成的 `.pptx` 最优先展示，文件名、大小、修改时间与「打开」按钮直接可见；没有时显示等待生成的空状态；
  3. **预览与摘要网格**：左侧幻灯片预览（大画面舞台 + 缩略图条 + 可直接编辑的演讲者备注），右侧已确认设计摘要与配色；
  4. **实时服务横幅**：确认页或实时预览地址与外链按钮（新窗口打开，不申请 shell 权限）。
- 二次编辑：演讲备注直接在预览区编辑并写回项目原有备注格式；顶栏「继续编辑」把修改提示填入当前对话输入栏，由 Agent 继续更新幻灯片或导出。
- 主题：`.ppt-root` 的全部颜色来自宿主语义 token，同时响应宿主 `data-mode="dark"` 与 `.dark` 切换，不写死明暗色值。
- 断点用容器查询或 `@media (max-width: …)`；窄宽下不得横向裁切主操作。

---

## 5. 字体与字号

- 字体栈：`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`；编号/数值使用等宽 `var(--font-mono)` 或系统等宽回退。
- 顶栏标题 13px / 700；副标题 11px / 400。
- 页面/项目标题 20px / 700；分区标题 14px / 700；卡片标题 13px / 700。
- 正文 12.5px；辅助说明 11–12px；徽章最小 11px（**禁止 10px / 9px**）。
- 行高：正文 1.55–1.7；标题 1.3。

---

## 6. 图标

- 插件内统一用 Solar 图标（Iconify 的 `solar` 集合，采用 `-bold` 风格），默认 14–16px，与文字基线对齐。
- 彩色图标只用于语义动作；徽章类图标不得贴边，统一留 8px 内边距体系。

---

## 7. 组件与交互纪律

- 所有 `.tsx` 生产文件位于 `features/*/components/` 或 `shared/components/`，一个文件一个主组件；根目录 `index.tsx` 只做装配。
- 按钮统一使用 `src/shared/components/button.tsx`：
  - 变体 `primary | secondary | ghost`；尺寸 `sm | md | icon`；
  - 相同操作组最多一个 `primary`；图标按钮必须带 `title` 与 `aria-label`。
- 可点击列表行 / 缩略图 / 分段控件必须有 hover 反馈（换底色或水痕），不改变布局尺寸。
- 输入框搜索：使用 inset 底色、无边框、focus 显示强调细线；不得用边框堆叠。
- 幻灯片舞台：中性画布底 + 极淡点阵或纯色，不用棋盘格透明背景与 `shadow-lg` 装饰；舞台按幻灯片实际画幅比例自适应（缺省 16:9）；幻灯片本身允许一层轻投影，表现真实纸面。
- 幻灯片缩略图：16:9 比例、4px 圆角、无边框；选中态使用强调色 2px 外框或左侧强调条。
- 禁用 `ui.tsx` / `utils.tsx` / `primitives.tsx` 这类容器文件。

---

## 8. 状态

- Loading：使用低对比骨架块，不使用转圈大图标遮挡内容。
- Empty：图标 + 一句标题 + 一句下一步说明；不使用虚线大边框卡片。
- Error：语义色错误横幅 + 重试按钮；不得吞掉错误。
- Live：顶部状态点 + 文案「实时」，只按锁文件里真实存在的服务展示，不伪造在线。
- `prefers-reduced-motion: reduce` 时关闭所有动画。

---

## 9. 提交前 Checklist

- [ ] 无硬编码界面主色；只用宿主 token。
- [ ] 无 `backdrop-filter` / `backdrop-blur` / 渐变背景 / 霓虹发光。
- [ ] 无 `rounded-3xl` 和任意像素圆角；卡片无 `border`、无 `shadow-*`。
- [ ] 无 `text-[10px]` / `text-[9px]` 等低于 11px 的字号。
- [ ] 主操作按钮每屏最多一个；所有图标按钮有 `aria-label` / `title`。
- [ ] 工作区视图能自动扫描到 `exports/*.pptx` 并在首屏展示最终 PPT 文件。
- [ ] `npm run check`、`npm test`、`npm run build` 与仓库 `node --test tests/*.test.mjs` 通过。

---

## 10. 工作区视图改版（0.4.8 起）

工作区视图按「暗房灯箱」方向重做，以下约定优先于上文第 2、5 节中与新改版冲突的条款：

- **固定暗色令牌**：`src/style.css` 的 `@theme inline` 把 `surface / panel / rail / desk / well / raised / foreground / muted / faint / primary / primary-hover / primary-foreground / success / warning / danger` 映射到 `.ppt-root` 的 `--ppt-*` 变量；工作区视图不跟随宿主明暗主题。主强调色只用于选区、主按钮、放映三处。
- **无边框分组**：层级靠底色台阶（surface → panel → well → raised）与 `rounded-card`（12px）卡片表达；不用分隔线、竖线或 `border` 做分割。
- **图标**：界面统一使用 lucide（`@iconify-json/lucide`，类名 `icon-[lucide--name]`），不使用 `sparkles` 或 AI 风格图标。
- **结构**：顶部 48px 顶栏 + 演示库栏（208px）+ 幻灯片缩略图栏（168px）+ 舞台 + 右栏（300px：备注 / 设计摘要，或整页重写 / 局部改写面板）+ 底部 28px 状态栏 + 放映覆盖层；演示库总览是顶栏「演示库」进入的独立页面。
- **AI 入口有三个**：工具带的「整页」「局部」与底部缩略图栏的新增页面对应「新增页面」规划页模式（ADR 0002），分别对应整页重写、拖拽框选改写与规划页成稿委托；发送仍走 `runtime.sendPrompt`。
- **备注**：编辑后显示未保存状态，经 `writeSlideNotes` 保存并 `ctx.ui.notify` 反馈。
- 备注 / 摘要 / 面板文案在 `locales/en.json` 与 `locales/zh.json` 双语维护，默认英文。

### v11 变更记录（0.4.9 后）

- 新增/改动的规划页组件统一使用共享 `Button`、共享状态图标/色调与 `>=11px` 字号，移除内联阴影、发光光斑与 `.ppt-btn-primary` 硬编码 `box-shadow`。
- 工作区视图的草稿 / AI 状态机抽到 `hooks/use-ppt-ai-actions.ts`，视图只保留展示与组合；演示库统计行增加待成稿计数。
- 草稿存储错误不再静默：`parsePageDraftStore` / `readPageDraftStore` 携带原始错误，扫描结果暴露 `draftStoreError` 并通过宿主通知提示。
- 工作区按 `lastMaterialize` 对映重排后的选中页、选区与 AI 历史；导出前增加未导出改动检查（`top.exportStale`）。

### v12 变更记录（0.4.11）

- 修复确认页 Stage 3 直接确认被拦截：`initStage2State`、设计方向卡片、配色/字体选择器在重建 `STATE.color` / `STATE.typography` 时保留 `custom` 文本，避免已确认的自定义配色/字体在后续阶段丢失。
- 确认页底栏新增「上一步」(`btn-prev-stage`)：Stage 2 返回 Stage 1 视图，Stage 3 通过 `GET /api/recommendations?stage=2` 读取原始 Stage 2 推荐并返回 Stage 2 视图；确认按钮按已到达的逻辑阶段提交（Stage 3 返回后点确认直接提交最终结果）。
- 新增 `src/test/confirm-ui.test.ts` 回归测试。

### v13 变更记录（0.4.12）

- 修复工作区预览失败：宿主把 `.svg` 归入二进制扩展名，`fs.readFile` 返回 base64；`readTextIfExists` 现在按 `encoding` 解码，幻灯片标题与 data URL 正常恢复。
- 放映覆盖层改为 `absolute inset-0` 并放进 `.ppt-root relative` 限高容器，不再 `fixed` 铺满宿主窗口、遮挡宿主侧栏。
- 新增 `base64 SVG` 与放映容器约束回归测试。
