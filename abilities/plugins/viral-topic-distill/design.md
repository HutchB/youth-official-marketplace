# 爆款选题 UI 设计规范

> 本文是修改 `src/features/**`、`src/shared/components/**`、`src/style.css` 等任何 UI 代码前必读的规范。
> 单一事实源：宿主主题 token + `src/style.css` 中 `.vt-root` 的语义变量。
> 插件只保留活动栏 tab（activity tab）界面，所有 UI 统一使用同一套组件、token 与间距。
> 修订：v2（2026-12-20）校正了与实现不一致的数值（间距、Logo 圆角、按钮变体、字号区间），补充了
> 圆角/字号/语义色/裸按钮的硬约束、全部业务 class 清单与例外清单；同步清理了 `src/` 中的违例点。

---

## 0. 触发场景

修改或新增以下任意内容前，先读完本文：

- `src/features/workbench/components/**/*.tsx`
- `src/shared/components/**/*.tsx`
- `src/style.css`
- 任何包含 `className=` 的 React 文件

修改后必须通过 `src/test/design-system.test.ts` 的静态审计（禁止项检查）以及 `npm run check` / `npm test`。

---

## 1. 设计体系总则

### 1.1 跟随宿主，而不是自造主题

插件运行在 Youth Desktop 中，颜色、圆角、字体、阴影、明暗、主题（default / mono / sand / forest / bee / mint / parchment 等）全部由宿主决定：

- 宿主在根节点写 `[data-theme]`、`[data-mode="dark|light"]` 和语义 CSS 变量。
- 插件不得维护独立的蓝色主色或独立明暗色板；仅允许用 `light-dark()` 混合宿主中性 token（`--card` / `--foreground`）来生成中性台阶。
- 插件样式只消费宿主语义 token：`--background`、`--foreground`、`--card`、`--popover`、`--primary`、`--primary-foreground`、`--secondary`、`--muted`、`--muted-foreground`、`--accent`、`--accent-foreground`、`--destructive`、`--border`、`--input`、`--ring`、`--chart-1..5`、`--radius`、`--shadow-*`。
- 宿主切换主题/明暗时，插件不需要重新计算颜色：所有 class 与 `--vt-*` 变量直接引用宿主 token，自动跟随变化。

### 1.2 复用宿主 UI 包

- 按钮：`src/shared/components/button.tsx` 基于 `@vetta-org/ui` 的 `Button` 包装，保留插件语义 `data-variant="primary|secondary|ghost|soft"`，视觉颜色由 `.vt-root` 下的语义规则覆盖到宿主 token。
- 输入框：`TextInput` / `TextArea` / `SelectInput` / `Switch` / `Field` 统一从 `@vetta-org/ui` 的 `Input` 与 `shared/components/field.tsx` 包装而来，再用 `.vt-field` 统一内嵌槽皮肤。
- class 合并优先使用 `cn`（来自 `@vetta-org/ui`）。
- 禁止在插件中复制宿主已实现的按钮/输入框/弹层基础样式；组件库缺少的东西在 `src/shared/components/` 建包装，而不是分叉一套独立皮肤。

### 1.3 视图作用域

插件只注册活动栏 tab（`viral-topic`），不再注册工作区视图、页头插槽或宿主侧栏联动。界面为紧凑模式 `vt-compact`：顶栏左右 8px、主体左右/底 8px，Logo 24px、标题 13px，与宿主设计体系一致。

`compact` 仍保留为组件 props 的兼容开关（测试与旧调用可传），但唯一注册入口固定传 `compact`。

---

## 2. 颜色令牌

### 2.1 唯一合法来源

定义在 `src/style.css` 的 `.vt-root`，全部从宿主 token 派生：

参考对象：宿主 `open-youth` 的 **Coral(sand) 主题**色彩 token 体系（`apps/desktop/src/renderer/shared/theme/themes/sand.ts`）：中性灰表面 + 明确的明度阶梯，不用阴影制造层级。插件的每一阶都用同一个公式从宿主 `card` 混入 `foreground` 得到：暗色向上提亮、浅色向下压深，因此在 default / mono / coral 与 深/浅 模式下对比步保持一致。

| 用途 | 令牌 | 来源 |
| --- | --- | --- |
| 画布底（顶栏、两栏间隙） | `--vt-canvas` | `var(--background)` |
| 纸面（左右两栏共用） | `--vt-surface` | `var(--card)` |
| 卡片 / KPI / 列表容器（纸面上一阶） | `--vt-raised` | 浅 `color-mix(card 95%, foreground 5%)`；暗 `color-mix(card 92%, foreground 8%)` |
| 内嵌槽 / 输入框 / 标签轨道（再一阶） | `--vt-inset` | 浅 `color-mix(card 90%, foreground 10%)`；暗 `color-mix(card 85%, foreground 15%)` |
| 深槽 / 进度轨道 / 教程底轨 | `--vt-well` | 浅 `color-mix(card 86%, foreground 14%)`；暗 `color-mix(card 78%, foreground 22%)` |
| 浮层（弹窗 / 菜单 / toast） | `--vt-popover` | 浅 `var(--popover)`；暗 `var(--vt-raised)` |
| 悬停水痕 | `--vt-wash` / `--vt-wash-strong` | `foreground` 6% / 10% |
| 主文字 / 次文字 / 弱文字 | `--vt-ink` / `--vt-ink-soft` / `--vt-ink-faint` | `foreground` / `color-mix(foreground 80%, card)` / `muted-foreground` |
| 细线 / 必要线 / 强调线 | `--vt-line-soft` / `--vt-line` / `--vt-line-strong` | `color-mix(border 58%, transparent)` / `border` / `color-mix(border 70%, foreground)` |
| 主强调色 | `--vt-accent` / `--vt-accent-strong` / `--vt-accent-ink` | `var(--primary)` |
| 强调底色 | `--vt-accent-soft` | `color-mix(primary 14%, card)` |
| 装饰辅助色 | `--vt-accent-warm` / `--vt-accent-pink` / `--vt-accent-violet` | `chart-1` / `chart-5` / `chart-2` |
| 阴影 | `--vt-shadow-pop`（仅弹层） | 宿主阴影 token `var(--shadow-xl)`；`--vt-shadow-raise` / `--vt-shadow-sheet` 恒为 `none`；不写死 `rgba()` |

Tailwind 语义类直接使用宿主映射：`bg-background`、`bg-card`、`bg-primary`、`text-primary`、`text-primary-foreground`、`bg-primary/10`、`text-foreground`、`text-muted-foreground`、`bg-muted/xx`、`border-border`、`border-primary`、`ring-ring/xx`、`accent-[var(--primary)]`。

### 2.2 严禁

- 任何 `backdrop-filter` / `backdrop-blur` / 毛玻璃。
- 自创主色 hex（如 `#1638ff`、`#2f55ff`、`#8fa2ff`、`#eef1ff`、`#161d45`）；新增颜色必须先加语义令牌并写进本节表格。
- `light-dark()` 只允许混合宿主中性 token 的明暗台阶；主色/状态色必须直接引用宿主 token。
- 插件 CSS 通过 `tailwind.config.js` 的 `important: true` 输出重要声明：宿主把插件 CSS 包在 `@layer vetta-plugins.*` 中，普通工具类会被宿主 base 层（h1/button 等 reset）压掉，统一 important 才能保证字号、圆角、间距等真实生效。
- 手写业务规则必须全部写在 `src/style.css` 的 `@layer utilities { … }` 内，并且声明统一带 `!important`：宿主把插件 CSS 包进 `vetta-plugins`（最早一层），宿主 preflight / base 层里的 `button { background: transparent }`、`* { margin: 0; padding: 0; border: 0 }` 会压掉插件里的普通声明；同时同文件 Tailwind 工具类也是 `!important`，只有同层 + important 才能稳定生效（0.2.57 之前 `bg-card`/`rounded-xl`/`vt-platform-stat` 背景丢失的根因）。
- 卡片底色用 `@theme inline` 把 Tailwind 的 `--color-card` 映射到 `var(--vt-raised)`、`--color-popover` 映射到 `var(--vt-popover)`：`.bg-card` 工具类自身即输出 `--vt-raised`，不再靠高特异性 `!important` 覆盖它，`hover:bg-[var(--vt-wash)]` 等交互态工具类可以正常生效。
- 所有可点击元素（tab、分段控件、列表行、小图标按钮、图层操作、开关、summary）都必须有 hover 反馈：优先用宿主 `--vt-wash` / `--vt-accent` 或相邻一阶底色，不改变布局尺寸。
- 平台品牌色只用于平台图标/平台名（`platform-icon.tsx`、`intro-hero` 平台徽章）。
- 用户生成的图文画布内容色、模板预览示意色、平台图标品牌色例外；它们属于内容，不是界面主题。

### 2.3 语义色白名单

语义色只允许下表四种写法（**必须成对给出 dark 变体**，不能只写亮色）：

| 语义 | 背景 | 文字 |
| --- | --- | --- |
| 成功/运行 | `emerald-500/12` | `text-emerald-600 dark:text-emerald-400` |
| 警告/收藏 | `amber-500/15` | `text-amber-700 dark:text-amber-400`（纯图标星号可用 `text-amber-500`） |
| 错误 | `red-500/10` + `red-500/30`（toast 边框） | `text-red-600 dark:text-red-400` |
| 危险操作 | `bg-red-500/10` | `text-red-500 dark:text-red-400`（按钮/行内删除） |

`text-emerald-600`、`text-red-600` 不带 dark 变体的写法为违例（亮色可读、暗色对比不足）。

主色底（`bg-primary`）上的文字一律用 `text-primary-foreground`，不得写 `text-white`——宿主主题切换后 primary
可能是浅色，写死白色会失去对比；只有绑定在图片/深色 scrim（`bg-black/*`、灯箱）上的内容例外。

### 2.4 业务 class 清单（`src/style.css`）

以下 class 由样式表统一承载，tsx 只负责挂类名，不得在组件里复制同样的声明：

| class | 作用 |
| --- | --- |
| `.vt-root` / `.vt-compact` | 根作用域与紧凑模式；`.vt-root` 是全部规则的作用域前缀 |
| `.vt-masthead` / `.vt-masthead-brand` / `.vt-masthead-title` / `.vt-masthead-sub` / `.vt-masthead-actions` | 48px 顶栏 |
| `.vt-rail-card` / `.vt-rail-foot` / `.vt-sheet` | 左侧配置栏与右侧主纸面（同为 `--vt-surface`） |
| `.vt-workbench-body` / `.vt-body-wide` / `.vt-workbench-stack` | 主体布局：宽屏 grid，窄屏纵向堆叠 |
| `.vt-tabs` | 分段槽 / 标签轨道（轨道 `--vt-inset`，选中 `--vt-surface` + 强调色文字 + `font-bold`） |
| `.vt-kpi` | KPI 卡片（`--vt-raised`，无投影） |
| `.vt-platform-stat` | 平台统计块（`--vt-inset`，hover / `data-active` 换档） |
| `.vt-field` / `.vt-field-label` | 输入控件内嵌槽皮肤与字段标签 |
| `.vt-pill` | 胶囊按钮（`soft` 变体下为实心强调色） |
| `.vt-pop` / `.vt-toast` / `.vt-anchored-pop` | 弹层表面、投影与锚定尺寸（`--vt-pop-w` / `--vt-pop-max-h`） |
| `.vt-model-dialog` / `.vt-model-trigger` / `.vt-model-control` / `.vt-model-menu` / `.vt-model-option` / `.vt-model-row` | 模型设置弹窗与选择器 |
| `.vt-flow-card` / `.vt-flow-bar` / `.vt-flow-dot` | 进度卡片 |
| `.vt-tut-flow` / `.vt-tut-track` / `.vt-tut-node` / `.vt-tut-icon` | 使用教程流程动画 |
| `.vt-topic-row` / `.vt-topic-action-label` | 选题行与窄宽度操作标签收起 |
| `.vt-carousel-root` / `.vt-editor-*` / `.vt-film-item` / `.vt-page-selected` / `.vt-page-frame` / `.vt-block-handle` / `.vt-canvas-gen` | 图文画布编辑器 |
| `.vt-btn` | 插件按钮基类钩子（当宿主样式需要覆盖时使用） |

---

## 3. 卡片、层次与阴影

- **纯底色分层（参考宿主 Coral 主题）**：层级只靠中性底色明度差表达——`canvas(background)` → `surface(card，左右两栏共用)` → `raised(卡片)` → `inset(内嵌槽/表单/标签轨道)` → `well(深槽/进度轨道)`。卡片、KPI、按钮都不使用投影；hover 只换一档底色。
- **左右两栏同 token**：左侧配置栏 `.vt-rail-card` 与右侧主纸面 `.vt-sheet` 都使用 `--vt-surface`（`var(--card)`）+ `1px solid var(--vt-line-soft)` + 10px 圆角，不再一栏用 popover、另一栏用 card，避免左灰右黑。
- **一致性规则**：每一阶 = `color-mix(in oklab, var(--card) X%, var(--foreground) Y%)`；暗色 Y 使表面逐级提亮，浅色 Y 使表面逐级压深。基础层级不允许对单个组件临时调色；hover / active 等交互态可在所属一阶上再混 `foreground`（如 `article:hover`、`.vt-platform-stat[data-active]`）或在 `--vt-raised`/`--vt-inset` 两阶间切换。
- **同阶底色不得嵌套（控件可见性）**：`--vt-inset` 容器内不得再放同样取 `--vt-inset` 的控件——`.vt-field`、`variant="secondary"` 按钮、`bg-[var(--vt-inset)]` 的标签按钮都会与容器同色而“消失”。卡片用 `bg-card`（raised），其内控件用 inset；若容器本身是 inset（如方案块、导出条），外层改用 `--vt-surface`，让控件回到 inset 一阶。表单字段一律用 `Field` 包裹（标签 12px + 控件间距），长文本（台词、字幕、提示词）用 `TextArea` 换行，不得用单行 `TextInput` 截断。
- **工具类落地**：卡片统一写 `rounded-xl bg-card p-4`（无 `border-*`、无 `shadow-*`；`@theme inline` 已把 `--color-card` 映射到 `var(--vt-raised)`，所以 `.bg-card` 自身输出 `--vt-raised`，hover 工具类不被压掉）；卡片内分区写 `rounded-xl bg-[var(--vt-inset)] p-3`；分段槽/标签轨道写 `.vt-tabs`（底 `--vt-inset`），选中项用 `--vt-surface` 底 + 强调色文字 + 内敛 1px 细线 + `font-bold`，不靠投影；弹层叠 `vt-pop` 取得唯一的 `--vt-shadow-pop`。
- **图文画布结构**：48px 顶栏（关闭图标 + 可内联改名标题/副标题「N 页 · 画幅 · 自动保存」+ 翻页 + 撤销重做 + 画幅 + 缩放组 + 导出）；三栏网格（胶片栏：页头「页面 N + 新增/复制」、带序号徽章的当前页卡片、底部上移/下移/删除操作条；舞台：`--vt-canvas` 底 + 状态条 + 选中块 8 个控制点；属性栏：tab + 选中元素摘要 + 内容）；底部 32px 状态栏显示保存提示、操作提示与导出格式；面板用 `--vt-surface`，区块间用 `--vt-line-soft` 细线分隔。
- **图文画布自适应**：编辑器根节点 `z-[120]` 盖过顶栏并在自身上做 `container-type: inline-size`；顶栏控件在窄宽度下换行而不横向挤出/裁切（≤860px 隐藏「图文画布」徽章）；≤1040px 收窄胶片栏/属性栏，≤860px 隐藏胶片栏并改用顶栏翻页（上一页/页码/下一页/添加新页面）；舞台尺寸变化（含容器查询切换侧栏）由 ResizeObserver 重新 fit 页面比例；AI 修改面板限定在舞台列内、`max-h` 内滚动、底栏可换行，不得盖到胶片栏或属性栏；进度条只在舞台顶部显示一份。
- **布局**：宽屏左右分栏由 `.vt-workbench-body.vt-body-wide` 网格承载（侧栏宽度走 `--vt-sidebar-w`），不得用内联 `display`/`gridTemplateColumns`——会被层内 `!important` 的 flex 规则压掉；窄屏用 `.vt-workbench-stack`（样式表里的纵向 flex）而不是内联 `flexDirection`；侧栏底部保持单行（开始搜集 + 更多），点击「更多」展开操作列表；教程流程连线位于节点卡片垂直中线并置于节点之下，只在卡片间隙可见。
- **弹层 / 弹窗**：只有真正悬浮在内容之上的菜单、弹窗、toast 使用 `--vt-shadow-pop`；`.vt-pop` 同时设置 `background: var(--vt-popover)`（浅色 `var(--popover)`、暗色 `--vt-raised`），且不清除 `border`，保留 toast 的语义边框；toast 用 `.vt-toast` 仅借投影、不改语义底色；图片灯箱用 `.vt-pop[data-vt-pop-dark]` 保持深色 scrim。Portal 挂到 `document.body` 时必须保留 `[data-vetta-plugin-root]` 外层 + `.vt-root` 内层的双层结构，保证 `@scope` 业务样式生效。
- **宿主 ModelPicker 弹层**：模型设置弹窗带 `data-slot="dialog-content"` 且 `overflow: visible`，宿主 Popover 会以该弹窗为 portal 容器，落回 `.vt-root` 作用域内（`.vt-root [data-slot="popover-content"]` 统一纸面皮肤与 `z-index: 2147000002`），不会再落到遮罩层下面或屏幕底部。
- **禁止**：`border-2/4`、装饰性 `ring-2`（仅 focus ring 例外）、`rounded-3xl`、大面积 `gradient`、`hover:border-*`/`hover:ring-*` 自定义阴影、以及卡片/按钮上的 `shadow-*` 工具类。主按钮纯色。
- **输入框**：`.vt-field` 使用 `--vt-inset` 底、静止透明边；hover 显示 `--vt-line`，focus 使用 `--vt-accent` 边 + `ring-ring/20`。

### 阴影表

| 场景 | 取值 |
| --- | --- |
| 普通卡片 / 侧栏 | 无（`--vt-shadow-raise: none`） |
| 主纸面 | 无（`--vt-shadow-sheet: none`） |
| 弹层 / 弹窗 / toast | `--vt-shadow-pop`（仅此一处） |

---

## 4. 圆角

| 元素 | 圆角 | 令牌 |
| --- | --- | --- |
| 主纸面 `.vt-sheet` | `10px` | `--vt-radius-sheet` |
| 普通卡片 / 面板 / 侧栏 / 弹层 | `10px` | `--vt-radius-panel` |
| 输入框 / 按钮 / 小控件 / 内嵌槽 | `6px` | `--vt-radius-control` |
| 小徽章 / 小图标容器 / 色块 | `4px` | `--vt-radius-tile` |
| chip / 胶囊按钮 / 开关 | `999px` | 直接写 `rounded-full` |
| 根容器 / 宿主面板四角 | 不设置圆角 | — |

Tailwind 的 `rounded-3xl/2xl/xl` 在 `.vt-root` 内统一落到 `10px`，`rounded-lg/md` 落到 `6px`，`rounded` 落到 `4px`。**禁止新增任意像素圆角**（`rounded-[8px]`、`rounded-[10px]` 等）；确需显式令牌时写 `rounded-[var(--vt-radius-*)]`。

---

## 5. 间距与密度

| 容器 | 间距 |
| --- | --- |
| 工作台主体 `.vt-workbench-body` | `padding: 4px 8px 8px 8px`，`gap: 8px`（宽屏 grid 由分隔条承担间隙，`gap: 0`） |
| 内页容器 | `px-5 py-4`、`gap-4` |
| 活动栏紧凑顶栏 `.vt-compact .vt-masthead` | 左右各 `8px`，与主体左边缘对齐 |
| 标准卡片 | `p-4` 或 `px-3.5 py-3` |
| 紧凑列表项 | `px-3 py-2` |
| 侧栏卡片 | `px-4 py-4`，底部槽 `px-4 py-3` |
| 弹层菜单项 | `px-2.5 py-1.5` |

间距阶梯：`4 / 8 / 12 / 16 / 20 / 24px`；默认主节奏是 **8px**。自适应网格用 `grid-cols-[repeat(auto-fit,minmax(min(100%,Npx),1fr))]` 或 `flex flex-wrap`。侧栏宽度 272px 默认，可拖拽 232–440px（宽度值写 `localStorage` 的 `vt-sidebar-width`）。

---

## 6. 字体与字号

| 用途 | 字号 / 字重 |
| --- | --- |
| 顶栏标题 | 13px / 700（副标题 11px / 400 `--vt-ink-faint`） |
| 页面标题 | 20–22px / 800（`text-[20px] font-extrabold tracking-tight`） |
| 首页 Hero 主标题 | `clamp(22px, 2.6vw, 32px)` / 800（仅 `intro-hero` 允许） |
| 分区标题 | 15px / 700（`text-[15px] font-bold`），卡片标题 14px / 700 |
| 正文 | 12.5px / 400（`text-[12.5px]`） |
| 辅助说明 | 11–12px / 400 `muted-foreground` |
| 极小徽章/画布状态 | 11px / 600–800（**不得低于 11px**） |
| 数字 / KPI | 等宽或 700，使用 `font-mono` 时仅用于编号/数值 |

字体族跟随宿主 `--font-sans` / `--font-mono` 回退链，不引入第三套字体。**最小字号 11px**（`text-[10px]` / `text-[10.5px]` 为违例）；输入控件统一 12.5px（紧凑控件最低 12px），正文 12–13px，分区标题 14–15px。

---

## 7. 图标与 Logo

- 顶栏 Logo：`24px`（`size-6`），圆角 `4px`（`--vt-radius-tile`），与右侧操作图标比例协调，四周保留 8px 外边距体系。
- 顶栏操作图标：16px（`size-4`），按钮高度 28px。
- 彩色 Solar 图标仅用于语义动作；错误/成功/警告使用语义色白名单。
- 弹窗图标固定在标题左侧，20px（`size-5`）；关闭按钮用标准 icon button。
- 图标不得贴边：顶栏、卡片、弹窗统一使用 8px 边距体系。

---

## 8. 布局与响应式

- 活动栏 tab：
  - 内联 `WorkbenchTopbar`，`initiallyVisible: false`，只入池不上栏。
  - `containerWidth` 不小于 620 才显示按钮文字；小于 380 隐藏顶栏标题；更窄时 icon-only，操作区可横向滚动。
  - 主体容器宽度 ≥ 860 走 `.vt-body-wide` 三栏（侧栏 / 6px 分隔条 / 纸面），否则走 `.vt-workbench-stack` 纵向堆叠。
- 弹层：
  - 历史记录/模型设置浮层：Portal 到 body，按触发按钮 `getBoundingClientRect()` 计算 fixed 位置，自动夹在视口内、超过剩余高度时内部滚动；窗口 resize 关闭。
  - 模型设置弹窗：带 `data-slot="dialog-content"`，宿主 `ModelPicker` 的 Popover 以该弹窗为 portal 容器渲染（留在插件作用域内），弹窗本身 `overflow: visible`，确保模型选择面板紧跟触发器、不被遮罩盖住或掉到屏幕底部。
  - 顶栏所有弹层（历史记录 / 模型 / 使用教程）统一锚定在触发按钮正下方：右缘对齐按钮、夹在视口内，`.vt-anchored-pop` 用 `--vt-pop-w` / `--vt-pop-max-h` 控制尺寸，不做居中遮罩弹窗。
  - 教程/模板规范/素材预览/封面预览：Portal 到 body，`z-index: 2147000000`，容器保留插件作用域。
- 图文画布容器查询断点：≤1040px 收窄胶片栏/属性栏；≤860px 隐藏胶片栏；≤620px 属性栏收窄至 184px。
- 视口 `< 700px` 时教程流程改为 2 列，避免文字在小弹窗里溢出。
- 动画必须尊重 `prefers-reduced-motion: reduce`（`vt-tut-*`、`vt-canvas-gen` 已降级）。

---

## 9. 组件与交互纪律

- `Button`：统一使用 `src/shared/components/button.tsx`，变体仅 `primary | secondary | ghost | soft`，尺寸仅 `sm | md | icon`。
- **裸 `<button>` 规则**：只有以下三类允许直接写 `<button>`：
  1. 纯文本链接式按钮（`text-primary hover:underline`）；
  2. tab / 分段控件（必须位于 `.vt-tabs` 容器内，选中态交给 `.vt-tabs` 规则）；
  3. 整行可点击的列表项 / 菜单项（必须带 `hover:bg-[var(--vt-wash)]` 或相邻一阶底色，且不承担「主操作」语义）。
  主操作、次要操作、图标按钮（含关闭 ×）一律用 `Button`。
- `TextInput` / `TextArea` / `SelectInput` / `Switch` / `Field`：统一从 `shared/components/field.tsx` 使用。
- 弹窗：统一 `role="dialog" aria-modal="true"`，Portal + 作用域包装；关闭按钮带 `aria-label`。
- 图标按钮必须有 `title` 与 `aria-label`。
- 选中 / 禁用 / 悬停 / 焦点四态齐全：hover 用 `--vt-wash` 或相邻一阶；disabled 用 `disabled:opacity-45`/`35` + `disabled:cursor-not-allowed`；全局 `:focus-visible` 由 `style.css` 统一 1px 轮廓。
- **操作层级（一屏一个主按钮）**：同一操作组最多一个 `primary`；批量/轻强调动作（如「全部生成」「生成此镜图」）用 `soft`；常规次要动作用 `secondary`；行内/低权重动作用 `ghost`。同一屏里 primary + soft 同时出现时，primary 必须是文案里写明「首选」的那一个。
- **逐镜卡片字段排布**：字段一律 `Field` 包裹，网格统一用 `minmax(min(100%,220px),1fr)`，同一张卡片内只用一个断点，避免两行字段列宽错位；长文本（画面提示词 / 台词 / 字幕）用 `TextArea`，短句（运镜 / 声音）用 `TextInput` 并给占位提示；时长秒数隐藏原生数字步进箭头（`input[type=number]` 全局规则）；上移/下移/删除收在卡片头右侧，用 `size="icon"` 图标按钮 + `title` / `aria-label`。
- 禁止：`ui.tsx` / `utils.tsx` 这类职责混杂的容器文件；组件按 feature/shared 目录归类，一个文件一个主组件。

---

## 10. 状态与错误处理

- 外部输入与持久化数据在领域层校验；UI 不假设可选字段存在。
- 异步操作显式展示 loading / error / 成功 toast；失败不得伪造成功结果。
- 不隐藏或吞掉关键错误；调试日志只在开发阶段保留。
- 错误/成功提示必须用第 2.3 节的语义色白名单（含 dark 变体）。

---

## 11. 提交前 Checklist

- [ ] 没有新增 `#` 硬编码界面主色；颜色来自宿主 token 或白名单语义色
- [ ] 语义色都带 `dark:` 变体（`text-emerald-600 dark:text-emerald-400` 等）
- [ ] `light-dark()` 仅用于宿主中性 token 的明暗台阶；主色/语义色直接跟随宿主；切主题后层级清晰
- [ ] 按钮/输入框复用 `@vetta-org/ui` 或 `shared/components` 包装；没有新增裸 `<button>` 承担主操作
- [ ] 工作区视图已移除，插件只注册活动栏 tab
- [ ] 所有 Portal 弹窗保留 `[data-vetta-plugin-root]` + `.vt-root` 双层结构
- [ ] 窄宽度（活动栏最小宽度 / 860px / 620px / 700px）下弹层不溢出、不贴底、文字不溢出容器
- [ ] 活动栏顶栏与主体左右边距一致（8px）
- [ ] 圆角符合 10/6/4px 体系；没有 `rounded-3xl`；没有 `rounded-[Npx]` 任意像素值
- [ ] 字号 ≥ 11px；没有 `text-[10px]` / `text-[10.5px]`
- [ ] 左侧配置栏与右侧主纸面都使用 `--vt-surface`（同为 `var(--card)`），左右底色一致
- [ ] 卡片/侧栏/按钮没有 `shadow-*` 工具类或 `border`；层级靠 `--vt-raised` / `--vt-inset` / `--vt-well` 明度台阶；只有弹层 / toast / 弹窗用 `--vt-shadow-pop`
- [ ] 没有同阶嵌套：`--vt-inset` 容器内没有 `.vt-field` / `secondary` 按钮 / inset 背景标签；字段使用 `Field`，长文本用 `TextArea`
- [ ] 所有 tab / 分段控件使用 `.vt-tabs`（轨道 `--vt-inset`，选中项 `--vt-surface` + 强调色文字 + `font-bold`）
- [ ] `src/style.css` 的业务规则全部位于 `@layer utilities { … }`；卡片 `bg-card` 实际渲染为 `--vt-raised` 且圆角为 10px
- [ ] 所有可点击控件/列表行/图标按钮都有 hover 反馈；`--vt-model-row` 之间用容器 `gap-2` 分隔
- [ ] 模型设置弹窗保留 `data-slot="dialog-content"` 与 `overflow: visible`，文本模型选择面板出现在弹窗内、触发器正下方而不被遮罩盖住
- [ ] `src/test/design-system.test.ts` 通过（静态审计）
- [ ] `npm run check`、`npm test`、`node scripts/marketplace.mjs check` 与构建通过

---

## 12. 已知例外

- `src/domain/carousel.ts` 中的图文画布预设配色是用户内容的主题模板，不属于界面主题。
- `src/features/workbench/components/template-cover.tsx` 的模板示意色、`bg-[#10162b]` 底、`border-white/20` 与 `shadow-lg` 属于模板缩略图内容，不是界面皮肤。
- `src/shared/components/platform-icon.tsx` 与 `intro-hero.tsx` 里的平台品牌色只用于平台图标/平台名徽章。
- `intro-hero.tsx` 的 Hero 横幅图自带深色渐变遮罩（`bg-[linear-gradient(...)]`、`drop-shadow`）与 `text-white`，绑定在图片内容上，不属于界面明暗主题。
- `src/reference/generic-template-html.generated.ts` 导出 HTML 里的配色是交付模板自身设计，不随宿主主题切换。
- 图文画布舞台内的元素颜色、`input[type=color]` 取色器与预览画板由用户内容决定。

---

## 13. 变更记录

- v19（2026-12-20）：修复复刻面板渲染旧记录时 (plan.analysis.unique ?? []).join 报错：AI 解析与画布展示统一把 analysis 的 structure/unique/reusable、keep/swap 归一为字符串数组，firstImpression/hook 安全转文本，shots 非数组时按空数组处理，兼容历史遗留的不规范方案数据。
- v18（2026-12-20）：统一提示弹窗位置到右下角（移除底部居中重复提示，toast 改为右下角无边框纸面浮层）；插件图标改回随包分发的本地相对路径（agent/skills/viral-topic-distill/assets/icon.png），避免依赖外网 CDN 导致宿主对话引用胶囊图标裂图。
- v17（2026-12-20）：复刻生成结果单条时媒体（图片/视频）顶部满铺、文字与操作按钮在下方，多条保持自适应矩阵；操作文案统一为「下载」；浏览器合成修复：真实视频镜头改为进入该镜头时从头实时播放取帧（不再同步 seek 导致只剩静态首帧），静态图片默认保持静止不做推近动画（仅镜头显式设置 motion 时才运动）。
- v16（2026-12-20）：媒体模型自动降级：选中的宿主图片/视频提供方返回未登录/无权限/不可用时，自动尝试其它已配置模型并保留错误码，全部失败时提示已尝试数量并可切换模型；修复宿主模型已配置却提示未登录的问题；工作台宽屏网格增加 minmax(0,1fr) 行约束与内部滚动，主纸面可滚动到底部不被裁切并增加底部留白；插件面板文字统一允许鼠标选择复制（按钮/标签页等控件除外）。
- v15（2026-12-20）：修复 FFmpeg 导出失败：去掉传给 execFile 的 filter 参数引号，改为逐镜先统一转码为同参数 H.264 MP4 片段再 concat 合并音频，兼容图片/视频混合素材；浏览器合成改为定时器逐帧绘制并增加 MediaRecorder 编码降级、错误捕获与超时保护，避免点击后无响应或后台挂起；复刻生成结果单条时满铺横向展示、多条自动矩阵布局；工作台分区 Tab 恢复显示真实计数（复刻记录数、选题数、素材数、模板数）；取消生成时通过取消等待器立即结束画布 AI 请求，修复模板库按钮卡在「正在插件内生成」。
- v14（2026-12-20）：国内平台采集优先级改造（ADR 0005）：先检测已安装桌面客户端（微信视频号 / 抖音 / 小红书 / Bilibili）并优先通过系统辅助功能操作已打开客户端搜索，其次使用宿主浏览器持久登录态（按平台分开 profile，检测登录墙/验证码并停止），再公开页面/API 直连，Bing 公开索引保持最后一级；桌面端与浏览器机器访问共用节流（同平台 5 分钟冷却、每轮最多 2 次）与随机延迟；不可用/未登录/权限缺失等原因写入调用记录；侧栏新增「小红书登录 / 抖音登录 / B 站登录」按钮打开宿主浏览器持久登录窗口；新增 browser.interact、browser.profile.persist 权限与 osascript 命令声明。
- v13（2026-12-20）：底部状态栏生成进度改为可点击，最小化后可点击状态栏进度再次展开进度卡片；移除左侧胶片栏头部冗余的新增页面/复制当前页按钮（保留下方操作条与底部状态栏入口）；顶部标题输入框按标题文字长度自动测量宽度（上限 460px），长标题可完整显示；移除复刻 Tab 旁会误导的历史数量徽标。
- v12（2026-12-20）：图文画布图标统一为黑白单色 Lucide 线性图标（currentColor），裁剪焦点九宫格等手绘符号替换为真实图标；AI 修改发送后在底部状态栏显示进度条与已用时，画布生成/配图任务也在底部状态栏同步显示实时百分比进度。
- v11（2026-12-20）：修复历史记录打开生成过的复刻记录时素材丢失（生成素材/方案/连贯性/音频同步写回当前历史记录并落盘）；搜集历史打开时重置旧封面/洞察/日志状态；修复收藏面板「收起」跳回首页的问题（记住工作台入口）；历史记录关闭按钮移到最右侧并补齐总数；模板库支持用户导入/导出模板（JSON 单模板/数组/模板包，校验必填字段、导入落盘、支持删除与检索，内置模板不被覆盖）；图文画布及全插件图标切换为 Lucide 真实线性图标集，移除手绘字符按钮；顶栏重复分页/新增页按钮已移除。
- v10（2026-12-20）：宿主浏览器兜底节流与 Bing 爆款排序：浏览器兜底降为直连/Bing 之后的最后一级，同平台 5 分钟冷却 + 每轮最多 2 次；Bing 多查询扩展、互动量信号提取（heat）与严格内容 URL 过滤；搜集结果指标卡新增「搜集到的选题」并统一高亮；爆款素材卡片单条满铺、多条 auto-fit 自适应；画布 AI 输入框统一无边框聚焦样式并移除底部提示文字；编辑态选中文字时显示浮动快捷工具条；底部适应窗口/水平居中按钮改用 Solar 图标并给出状态提示；画布按钮图标统一替换为真实 Solar Bold Duotone 图标；移除顶栏重复的分页与新增页按钮。见 ADR 0004。
- v9（2026-12-20）：生成进度支持最小化到顶部「生成中 xx%」按钮后台继续；AI 修改弹窗改为宿主风格紧凑输入框（预设收敛到「预设」按钮弹层、按选中文字/图片/整页动态扩展、Tab 回填推荐、发送/取消按钮 hover 展开文字、删除多余说明、占位符提示）；快捷工具条恢复多行换行并限制在画布宽度内避免被两侧面板遮挡，高度实测保证不遮文本框；全局顶栏新增教程按钮与画布使用教程弹窗；顶栏标题去掉固定窄宽并自动取封面首句、可点击编辑，页数与自动保存统一收到底部状态栏并移除底部快捷键提示。
- v8（2026-12-20）：插件图标改用可公开访问的 HTTPS 地址（宿主对话框引用胶囊可正常显示，活动栏图标失败回退内置 Logo）；采集稳定性修复：流水线关键词从整句请求清洗为短主题词、B 站匿名 Cookie + HTML/浏览器/Bing 多级兜底、小红书/抖音直连失败改走浏览器与 Bing 公开索引、海外平台网络错误映射为开启 VPN/代理提示（ADR 0003）；「最近交付文件」改为表格式文件清单并内嵌本次生成媒体预览，复刻面板导出按钮改为分组卡片布局。
- v7（2026-12-20）：图文画布交互改进：快捷工具条测量真实高度并单行不换行，优先放选区上方、上下都放不下时贴页面上方悬浮，不再遮挡选中内容；切换画幅时把各页内容等比缩放居中适配新画布（不裁切/溢出）；底部状态栏重构为紧凑信息（保存状态、选中摘要、画布尺寸）+ 缩放（− / 百分比切 100% / + / 适应 / 水平居中）与翻页快捷按钮；移除画布内浮动的长元数据条并精简右侧属性面板长文案；修复卡片头部图标换行跑到标题上方的问题；新增 `viral_pipeline` 一句话全流程工具与「最近交付文件」卡片。
- v6（2026-12-20）：图文画布再次对齐：新增解析参考图并排对比（只读、可开关、窄宽自动隐藏）、图片裁剪对齐模式（拖动调整焦点 + 填充方式 + 完成工具条 + 重置）、文档已有图片一键替换与拖拽图片文件替换、文字字距/不透明度/文字色与底色快捷、页面背景快捷、图片不透明度；字库角色清单与工具映射见 references。
- v5（2026-12-20）：图文画布新增选区浮动快捷工具条（`.vt-pop` 纸面、贴近选区上方/空间不足转下方、不随画布缩放、不占布局；文字含字号/加粗/对齐/色块/样式复制粘贴，图片含适配/缩放/预览，整页含添加与 AI 重排）；八个控制点全部可拖动缩放；快捷键补齐 Enter 改字、`+/-/0` 缩放、`Alt+↑↓` 图层、`PgUp/PgDn` 翻页、`Alt+C/V` 样式；顶栏按组加分隔线与紧凑缩放组。见 ADR `adr-0002-carousel-editor-quick-toolbar-and-controls.md`。
- v4（2026-12-20）：复刻逐镜卡片视觉修正（统一字段网格断点、声音并入运镜行、占位提示、操作层级：生成此镜图 soft / 重写 ghost / 批量生成 soft、移动删除改图标按钮、时长数字隐藏步进箭头、复刻指令改 Field 包裹）；选题列表主按钮改为「交给 AI 出选题」；头部标题行窄宽度换行不再裁切；主色底文字统一 `text-primary-foreground` 并补静态审计。
- v3（2026-12-20）：补充「同阶底色不得嵌套」与字段排版规则（复刻逐镜头卡片：卡片底改 `bg-card`，字段改 `Field` + `TextArea` 换行，秒数/删除操作并入卡片头，导出与配音面板改 `--vt-surface` 让 inset 按钮可见）；新增复刻镜头卡片 UI 回归测试。
- v2（2026-12-20）：校正 `.vt-workbench-body` 间距 6px→8px、Logo 圆角 5px→4px、移除未使用的 `dark` 按钮变体、Hero 标题字号区间；补充语义色 dark 变体硬约束、圆角/字号禁用任意像素值、裸 `<button>` 三类例外、业务 class 清单、容器查询断点、reduced-motion；新增静态审计测试；同步修复 `src/` 下的违例点。
- v1：初版。
