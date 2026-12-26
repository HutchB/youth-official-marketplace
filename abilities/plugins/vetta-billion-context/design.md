# Billion Context UI 设计规范

> 修改 `src/features/**`、`src/shared/components/**`、`src/style.css` 前必读。
> 单一事实源：宿主主题 token + `src/style.css` 中 `.bc-root` 的语义变量。
> 本插件有四个界面：工作区概览（workspace view）、能力详情页状态条（ability detail slot）、
> 对话底部 turn 卡（turn card），以及由本地服务提供、在系统浏览器打开的「完整面板」。
> 前三个在宿主内共用同一套 token、组件、间距与图标；浏览器完整面板见第 10 节。

---

## 0. 触发场景

- 修改 `src/features/workspace/**`、`src/features/service/**`、`src/features/activity/**`、
  `src/features/providers/**`、`src/features/conversation/**`、`src/shared/**`、`src/style.css`
- 修改任何含 `className=` 的 TSX
- 修改代理配置与对话可见性（`compress.visibilityMarkers`、turn card）

---

## 1. 总则

### 1.1 跟随宿主，不自造主题

插件运行在 Youth Desktop 中，颜色、字体、圆角、明暗、主题（default / mono / sand / forest 等）
全部由宿主决定。插件只消费宿主语义 token：`--background`、`--foreground`、`--card`、`--popover`、
`--primary`、`--primary-foreground`、`--muted-foreground`、`--destructive`、`--border`、`--radius`、`--font-*`。

- 中性层级用 `light-dark(color-mix(card, foreground))` 从宿主 token 派生，不写任何 hex。
- 主色/状态色直接引用宿主 token（`--primary`、`--destructive`）或语义色白名单。
- 不维护独立明暗色板；切主题时所有界面自动跟随。

### 1.2 视图作用域

所有界面根节点带 `.bc-root`，令牌定义在 `.bc-root` 下，由宿主 `@scope ([data-vetta-plugin-root="vetta-billion-context"])` 隔离。
Tailwind 只导入 `theme` + `utilities`，**不导入 preflight**，避免污染宿主。

### 1.3 对话界面的边界（重要）

billion-context 代理在执行压缩、解压、检索、状态查询与吸收等操作后会向 assistant 文本流注入可见性
标记。宿主没有插件级文本块渲染钩子，只按 GFM Markdown 渲染 assistant 文本，因此本插件做三件事：

1. 在生成的代理配置中写 `compress.visibilityMarkers: true`（上游默认值），保留会话中途的过程反馈；
2. 在服务打包阶段（`scripts/acp-marker-format.mjs`，见 ADR 0001）把标记重写成引用块提示行：
   `> **[ACP]** \`compress\` · Compressed …` / `> **[ACP]** \`compress\` · **FAILED** · …` /
   `> **[ACP]** acp_status result:`。宿主会渲染成左侧主色细线 + 次级文字的旁注，操作名用行内代码胶囊，
   不再使用 emoji 图标；`[ACP]` 契约、`acp_status result:` 与 `[acp-status]` 报告体、旧 emoji 行解析均保持兼容；
3. 注册 `turn card`（`registerTurnCard`，作用域 `conversation` / `project`），在消息列表底部用一张
   无边框大圆角 bento 面板呈现：左侧主卡突出净节省 Token（42px 主色数字、累计节省与压缩次数、
   右下淡压缩图标水印），右侧 2×2 辅助读数（压缩次数、缓存命中带 4px 进度条、请求总数、对话数量）；
   头部有运行中胶囊、服务商接管说明与胶囊「打开面板 →」按钮；尚无流量时显示空闲提示。
   卡片铺满宿主底部容器内容宽度（不自己加 `px-*` 或 `max-w-*`），左右边缘与对话消息列对齐；
   容器窄于 560px 时 bento 收为单列。

---

## 2. 颜色令牌

定义在 `src/style.css` 的 `.bc-root`，全部派生自宿主 token：

| 用途 | 令牌 | 来源 |
| --- | --- | --- |
| 画布底 | `--bc-canvas` | `var(--background)` |
| 纸面（面板卡片） | `--bc-surface` | `var(--card)` |
| 抬升卡片 / KPI 瓦片 | `--bc-raised` | 浅 `color-mix(card 95%, foreground 5%)`；暗 `color-mix(card 92%, foreground 8%)` |
| 内嵌槽 / 状态胶囊 / 输入轨 | `--bc-inset` | 浅 `color-mix(card 90%, foreground 10%)`；暗 `color-mix(card 85%, foreground 15%)` |
| 深槽 / 进度轨道 | `--bc-well` | 浅 `color-mix(card 86%, foreground 14%)`；暗 `color-mix(card 78%, foreground 22%)` |
| 浮层 | `--bc-popover` | 浅 `var(--popover)`；暗 `var(--bc-raised)` |
| 悬停水痕 | `--bc-wash` | `color-mix(foreground 6%, transparent)` |
| 主文字 / 弱文字 | `--bc-ink` / `--bc-ink-faint` | `var(--foreground)` / `var(--muted-foreground)` |
| 细线 | `--bc-line-soft` | `color-mix(border 58%, transparent)` |
| 主强调色 | `--bc-accent` | `var(--primary)` |
| 强调底 | `--bc-accent-soft` | `color-mix(primary 12%, card)` |
| 圆角 | `--bc-radius-panel` / `--bc-radius-control` / `--bc-radius-tile` | `10px` / `6px` / `4px` |
| 阴影 | `--bc-shadow-pop` | `var(--shadow-xl)`（仅弹层） |

### 2.1 严禁

- `backdrop-filter` / 毛玻璃 / 大面积渐变。
- 硬编码 hex 主色；需要新颜色先在此表登记。
- 卡片/按钮使用 `shadow-*` 工具类或 `border` 装饰；层级靠底色台阶。
- 装饰性 `ring-2`、`border-2`、`rounded-3xl`、任意像素圆角。
- 字号小于 `11px`（`text-[10px]`、`text-[10.5px]` 违例）。

### 2.2 语义色白名单

| 语义 | 文字 | 底 |
| --- | --- | --- |
| 运行/成功 | `text-emerald-600 dark:text-emerald-400` | `bg-emerald-500/12` |
| 警告/直连 | `text-amber-600 dark:text-amber-400` | `bg-amber-500/12` |
| 失败/错误 | `text-red-600 dark:text-red-400` 或 `text-destructive` | `bg-red-500/10` |

主色底文字一律 `text-primary-foreground`，不写 `text-white`。

### 2.3 业务 class（`src/style.css` 的 `@layer utilities`，声明带 `!important`）

| class | 作用 |
| --- | --- |
| `.bc-root` | 根作用域与全部语义变量 |
| `.bc-panel` | 纸面面板：`--bc-surface` 底 + `10px` 圆角 + `--bc-line-soft` 细线 |
| `.bc-tile` | 抬升瓦片：`--bc-raised` 底 + `10px` 圆角 |
| `.bc-inset` | 内嵌槽：`--bc-inset` 底 + `6px` 圆角 |
| `.bc-stripes` | 会话条中已压缩部分的斜纹填充 |
| `.bc-focus` | 统一 `:focus-visible` 1px 强调色轮廓 |
| `.bc-link` | 行内链接：强调色 + hover 下划线 |

---

## 3. 层次与卡片

- 纯底色分层，无投影：`canvas` → `surface`（面板 `.bc-panel`）→ `raised`（瓦片 `.bc-tile` / 统计块）→ `inset`（胶囊、内嵌槽）→ `well`（进度轨道）。
- 同阶不嵌套：`--bc-inset` 内不再放 inset 底色控件；面板用 `--bc-surface`，内部瓦片用 `--bc-raised`，瓦片内控件用 `--bc-inset`。
- 一屏一个焦点：概览活动统计里「已节省 Token」是唯一的强调位置（强调色大数字），其余数字退后一档。
- 唯一阴影：弹层/toast 才用 `--bc-shadow-pop`。

---

## 4. 圆角

| 元素 | 圆角 |
| --- | --- |
| 面板 / 卡片 | 10px（`rounded-xl` → `--bc-radius-panel`） |
| 对话 turn 卡（无边框 bento） | 面板 20px / 主卡与读数块 14px / 图标底块 12px |
| 按钮 / 瓦片内小控件 / 会话条目 | 6px（`rounded-lg` / `rounded-md`） |
| 图标底块 / 徽章色块 | 4px（`rounded`） |
| 开关 / 状态胶囊 / 进度条 | `rounded-full` |

---

## 5. 间距与密度

- 页面容器：`max-w-5xl mx-auto px-6 py-8 space-y-6`；面板内 `p-5`；瓦片 `p-3.5`。
- 列表行：`px-3 py-3`，行间 `space-y-1`，hover 用 `--bc-wash`。
- 间距阶梯：4 / 8 / 12 / 16 / 20 / 24px，主节奏 8px。
- 响应式：宽屏 `lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]` 左右分栏，窄屏堆叠；网格用 `minmax(0,1fr)` 防溢出。

---

## 6. 字体与字号

- 跟随宿主 `--font-sans` / `--font-mono`，不引入第三套字体。
- 页面标题 15px / 600；分区标题 14px / 600；正文 12.5px / 400；辅助 11–12px；数字用 `tabular-nums`（KPI 可用 `font-semibold`）。
- 最小字号 11px；KPI 主数字 26px / 700，次数字 20px / 600。

---

## 7. 图标

- 全部使用 Solar 线性图标（`@iconify/tailwind4` + `@iconify-json/solar`，`icon-[solar--*-linear]`），
  集中封装在 `src/shared/components/icon.tsx` 的 `Icon` 组件，业务组件不写裸 class。
- 尺寸：按钮内 14px，列表/标题前 16px，空态/区块图标 20px。
- 图标只作语义提示，不放装饰性插画；同屏同类图标风格一致。

---

## 8. 组件与交互纪律

- 按钮统一使用 `src/shared/components/button.tsx`：`primary | secondary | ghost`，`icon` 为方形图标按钮；
  同屏只允许一个 `primary`。图标按钮必须带 `aria-label` 与 `title`。
- 开关统一使用 `src/shared/components/toggle.tsx`（`role="switch"`）。
- 列表行 hover 必须换一档底色或水痕，不改变尺寸；disabled 用 `opacity-50` + `cursor-not-allowed`。
- 所有交互控件有 `:focus-visible` 轮廓（`.bc-focus`）。
- 对话 turn 卡：无边框大圆角 bento 面板（头部身份/状态/胶囊按钮 + 左侧主指标卡 + 右侧 2×2 读数）；不属于压缩状态时返回 `null`，不占位。

---

## 9. 状态与错误

- 服务状态用 `StatusDot`（good / warning / bad / idle，过渡态为旋转器）+ 文字，不只靠颜色。
- 服务失败、加载失败、切换失败一律用 `role="alert"` + 错误文案（语义色白名单）。
- 空状态用内嵌槽 `.bc-inset` + 一句说明 + 引导，不画假数据。

---

## 10. 浏览器完整面板（服务自带 UI）

「打开完整面板」与上游行为一致：取 `context.services.connection("proxy")` 的 `baseUrl`，
用 `context.ui.openExternal(baseUrl + "/")` 在系统浏览器打开本地服务自己的界面，不再注册宿主内
`dashboard` 工作区视图。面板的路由、数据接口、状态与按钮事件全部沿用厂商页面；插件只增强展示外壳，
不替换 vendor 功能、id、hash 路由（`#/overview` 等）或表单逻辑。

- **双层注入**：`service/web-ui-theme.css` 与 `service/web-ui-enhance.js` 由 `scripts/build-service.mjs`
  在构建期注入厂商 chunk。CSS 插在 `<style>${WEB_STYLES}</style>` 之后（`data-bili-web-theme="true"`）；
  JS 插在 `<script>${WEB_CLIENT}</script>` 之后（`data-bili-web-enhance="true"`）。两者都不得包含
  反引号、`${` 或 `</script`（CSS 还必须不含反斜杠），避免破坏厂商模板字符串；`replace` 使用函数 replacer。
- **设计语言**：与回合卡片共用宿主令牌派生的 `--bc-*` 体系。默认深色，可通过顶栏分段按钮切换浅色，
  主题写入 `localStorage['bili-browser-theme']`，也支持 URL 查询 `?theme=light|dark`。字体只用宿主默认无衬线栈，
  图标为内联的 Solar linear sprite。
- **外壳结构**：`service/web-ui-enhance.js` 在原页面加载后构造 `.bc-app`（226px 粘性侧栏 + `.bc-main`）：
  侧栏分「工作台 / 诊断与说明」两组导航、运行状态与本地地址复制；主区 `.bc-topbar` 显示页面标题、副标题、
  刷新、语言切换与明暗切换。原 `.topbar` 的导航节点被移动而不是克隆，保留既有 click 监听；`data-i18n` 放在
  内层 `.nav-text` 上供厂商翻译逻辑重写；`.active` 与 `aria-current` 由用户点击和 hashchange 同步。
- **卡片与统计**：无边框圆角卡片，层级来自底色台阶；总览统计采用 hero（净节省）+ 自适应瓦片，同行等高、
  末行卡片拉伸填满；协议/系统信息并排，最近会话占满整行。会话筛选工具栏移入页面流。日志与配置中的开关
  统一为胶囊 Switch，只作用于 `#quick-fields` 与 `#page-logs`，不改 handoff 文档里的只读复选框。
- **嵌入态**：`body.embed` 只应用主题变量与既有 `.embed` 规则，不构造侧栏外壳。
- **响应式**：≤ 980px 外壳收为单列，导航变为顶部胶囊；≤ 760px 统计瓦片改为两列，hero 独占一行，
  详情与工具区单列；≤ 520px 收紧字号与内边距。所有宽度下不允许横向溢出。
- **验证**：`npm run build:service` 后启动压缩包内服务，访问 `/__bili/` 用无头 Chrome 截图检查
  1280 / 900 / 760 宽度、深/浅主题，并用 CDP 测量 `scrollWidth === innerWidth`、点击导航/主题/刷新确认状态。
- **提交前**：`test/package-contract.test.ts` 会检查主题与外壳增强脚本确实注入、厂商逻辑仍在、脚本与 CSS
  无模板字符。

---

## 11. 提交前检查

- [ ] 无 `#` 硬编码主色；语义色带 dark 变体
- [ ] 无 `shadow-*` / `border` 卡片；层级来自底色台阶
- [ ] 圆角遵循第 4 节：常规 10/6/4px 或 `rounded-full`，turn card bento 用 20/14/12px
- [ ] 字号 ≥ 11px；数字 `tabular-nums`
- [ ] 图标全部从 `Icon`（Solar）取
- [ ] 界面根节点带 `.bc-root`
- [ ] `compress.visibilityMarkers: true` 生效，服务包内标记已重写为 Markdown 引用块且旧 emoji 行仍可解析；turn card 仅在服务 ready 且至少一个服务商开启时显示，有流量时展示主卡 + 四项读数、无流量时展示空闲提示
- [ ] `npm run check`、`npm test`、`node scripts/marketplace.mjs check` 通过

---

## 12. 变更记录

- v1（2026-12-21）：首版。确立宿主 token 派生体系、纯底色层级、Solar 图标封装、对话可见性策略（关闭原始标记 + turn card）。
- v2（2026-12-21）：「打开完整面板」一度改为插件内 `dashboard` 工作区视图，含摘要焦点块、8 项统计瓦片、按协议分布与全部对话列表；turn card 铺满对话列并补充事实胶囊。
- v3（2026-12-21）：对齐上游，「打开完整面板」改为在系统浏览器打开服务自己的完整面板，移除宿主内 `dashboard` 视图与相关源码/文案；通过 `service/web-ui-theme.css` 在构建期注入浏览器面板视觉主题（明暗令牌、粘性顶栏、胶囊导航、卡片/统计瓦片/表格/按钮/输入框/日志/响应式）。
- v4（2026-12-21）：恢复上游的对话中途可见性标记（`compress.visibilityMarkers: true`）；重做 turn card 为状态头 + 主高亮净节省瓦片 + 压缩次数 / 缓存命中 / 请求数，附空闲提示与窄列自适应。
- v5（2026-12-21）：turn card 改为无边框 bento（主指标卡 + 2×2 读数，对话数量独立成项）；ACP 标记在服务构建期重写为 Markdown 引用块提示行，去掉 emoji 图标并保持旧标记解析兼容（ADR 0001）。
- v6（2026-12-21）：浏览器完整面板落地新版设计：默认深色可切浅色、宿主字体与 Solar linear 图标、无边框 bento 卡片与自适应统计布局、胶囊导航/开关；新增 `service/web-ui-enhance.js` 构建期外壳增强，修复打包后 vendor 源文件路径与响应式溢出（`main` 嵌套选择器、`replace` 函数 replacer），ACP 标记补丁修复重复函数边界导致的启动语法错误。
- v7（2026-12-21）：修复插件升级后服务运行时摘要变化、旧进程仍存活时点击「安装并启动」报 `Stop the service before installing its runtime` 的问题——安装前先停止旧服务，并在宿主拒绝时停服重试一次；重启服务改走统一的停服 + 安装/启动流程。浏览器面板设计稿移入被忽略的 `ui-mock/`。
- v8（2026-12-21）：浏览器完整面板按截图反馈整体改造——侧栏改 `position: fixed` 不再随页面滚动；会话表 13 列设默认列宽并 `min-width: 1264px` 横向滚动而非挤压（表头吸顶），用户拖拽过列宽则保留；所有 `select` 统一 `appearance: none` + 自绘箭头消除原生箭头越界；配置页 `#quick-fields` 逐行分类为开关/字段/多行/提示/设置块并统一卡片内边距与间距；接入页客户端卡改 `grid auto-fit minmax(400px,1fr)` 两列对齐；日志页筛选栏拆为主行 + 状态操作行；版本页 4 项 `kv` 改横向瓦片；博客页重排为日期胶囊 + 标题/副标题 + 圆形箭头的富列表；修复 `decorateLogs` 在 MutationObserver 下重复包裹导致的 2500px 空白。
- v9（2026-12-22）：浏览器面板细节收尾——顶栏 `.bc-topbar` 改 `position: sticky` 固定内容区面包屑（标题/副标题/刷新/主题切换）；会话表禁用列宽拖动（`.col-resize` 隐藏，重置已有 `.columns-resized` 宽度），13 列改为固定宽度 + 内容换行，不再横向滚动；会话筛选工具栏「重置筛选/刷新」贴右对齐；配置页数值步进行归入 `.bc-set-num`（标签左对齐、步进器右对齐），说明行与标签同一左缩进，字段描述占整行；计费单价行铺满卡片宽度；博客列表行增加卡内间距与圆角分隔、徽标不再被裁切。
- v10（2026-12-22）：按 grilling 结论落地四项——配置页加固定锚点条（基础设置 / 压缩与上下文 / 路由与网络 / 摘要服务 / 计费单价 / 原始 JSON）与三个分区标题，`--bc-topbar-h` 由顶栏实测高度写入；接入页客户端卡片强制等宽两列、代码块不折行横向滚动、复制按钮固定在代码块右上；日志框行不折行横向滚动、字号 12px / 行高 1.65；强调色收敛为仅主按钮、当前导航项与 KPI 大数字，次级按钮、芯片、复制等悬停改中性底色。
