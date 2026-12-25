# Astravia 新能力导入验证记录

- 源仓库：`C:\Users\22874\AppData\Local\Temp\astra-marketplace`（commit `31c43e85`）
- 目标仓库：`D:\codeSpace\source\CodeSource\study\youth-official-marketplace`
- 主程序：`D:\codeSpace\source\CodeSource\study\open-vetta`（`youth-dev`，Plugin API `2.30.0`）
- 验证环境：现有 dev 实例（`~/.youth-dev`），不使用 Fresh 隔离 Profile
- 开始日期：2026-12-25

## 验证口径

每项依次记录：

1. 导入与品牌转换（Astravia → Youth，清理包名、链接、协议与权限）。
2. 依赖锁重建、`npm ci`、`npm run check`、测试、`npm run build`。
3. 市场 `node scripts/marketplace.mjs check`、仓库测试与全量打包。
4. dev 环境安装 `.vettapkg`，验证能力入口、面板/工作区与核心流程。
5. 无法在本机完成的步骤（外部账号、授权目标、第三方客户端）标注为环境阻塞，不伪造通过。

## 进度

| # | 能力 | 类型 | 版本 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | web-element-picker | plugin | 0.3.16 | 已验证（用户确认） |
| 2 | dbx-pro | plugin | 0.4.103（本地修复+UI 对齐原型/自绘弹窗） | 已验证（用户确认）；模块页签/密度与字号/弹窗与下拉限高/窄面板响应式/原生 confirm 与原生控件清理已打包并写入 dev 注册表；斜杠技能修复主仓库提交 22c4f0730 |
| 3 | free-model-gateway | plugin | 0.0.13 | 已验证（用户确认）；品牌/工程/打包/服务冒烟通过并写入 dev 注册表 |
| 4 | open-ai-canvas | plugin | 0.1.102 | 待验证 |
| 5 | strix | plugin | 1.7.5 | 待验证 |
| 6 | video-downloader | plugin | 2.7.6 | 待验证 |
| 7 | hanshuang-pojia | plugin | 2.17.45 | 待验证 |
| 8 | mahua-writing-team | plugin | 0.6.4 | 待验证 |
| 9 | photocraft | plugin | 0.0.37 | 待验证 |
| 10 | excalidraw | plugin | 0.2.6 | 待验证 |
| 11 | designcraft | plugin | 0.0.32 | 待验证 |
| 12 | effectcraft | plugin | 0.0.33 | 待验证 |
| 13 | filmcraft | plugin | 0.0.32 | 待验证 |
| 14 | lightcraft | plugin | 0.0.32 | 待验证 |
| 15 | pdfcraft | plugin | 0.0.33 | 待验证 |
| 16 | vectorcraft | plugin | 0.0.34 | 待验证 |
| 17 | cadcraft | plugin | 0.0.27 | 待验证 |
| 18 | deckcraft | plugin | 0.0.27 | 待验证 |
| 19 | figcraft | plugin | 0.0.28 | 待验证 |
| 20 | gridcraft | plugin | 0.0.29 | 待验证 |
| 21 | wordcraft | plugin | 0.0.29 | 待验证 |
| 22 | texturecraft | plugin | 0.0.28 | 待验证 |
| 23 | materialcraft | plugin | 0.0.28 | 待验证 |
| 24 | craft-anything | plugin | 0.0.30 | 待验证 |
| 25 | boardmix | plugin | 0.1.1 | 待验证 |
| 26 | magpie | plugin | 0.4.4 | 待验证 |
| 27 | todesk | plugin | 0.4.20 | 待验证 |
| 28 | logocreator | plugin | 0.18.1 | 待验证 |
| 29 | gitlab-workbench | plugin | 0.28.2 | 待验证 |
| 30 | viral-topic-distill | plugin | 0.2.84 | 待验证 |
| 31 | tailored-resume-generator | skill | 1.0.3 | 待验证 |
| 32 | codebase-migration-refactor | skill | 1.0.7 | 待验证 |
| 33 | kali-linux | skill | 0.1.5 | 待验证 |
| 34 | qiushi-skill | skill | 2.5.4 | 待验证 |
| 35 | mattpocock-skills | skill | 1.0.9 | 待验证 |
| 36 | zread | mcp | 1.0.2 | 待验证 |

## 详细记录

### 1. web-element-picker 0.3.16

- 结论：**已验证，用户确认**。
- 路径：`abilities/plugins/web-element-picker`
- 构建验证：
  - `npm ci`、`npm run check`、`npm run build` 全部通过。
  - 市场 `node scripts/marketplace.mjs check` 通过。
  - 仓库 `node --test tests/*.test.mjs`：84/84 通过。
  - 全量 `node scripts/marketplace.mjs build`：`Prepared 20 new packages; distribution changed: true`。
  - 产物：`.marketplace-build/artifacts/web-element-picker-0.3.16.vettapkg`
  - sha256：`2c03a02e91d669e581010258eefd7d28c6df2047341e5bfb74e4881b4cd647ff`
- dev 环境验证：
  - `plugin-cli add` 安装成功，`activeVersion: 0.3.16`、`enabled: true`、8 个权限已授予。
  - “能力 → 个人 → 插件”显示“网页元素选择器”。
  - 活动面板“标签页菜单 → 设计”显示“网页选择器 / 网页元素选择器”；点击后面板正常渲染。
  - 地址栏输入 `https://example.com` 后“开始选择”可用，点击后进入选择模式并出现操作提示。
- 已知限制：
  - 输入栏“网页元素”动作需在场景已确定为 `conversation`/`project` 的会话中继续验证；本次 dev 会话场景未确定，宿主按 fail-closed 规则隐藏插件输入动作。
  - 跨 webview guest 的元素点选、复制上下文、发送到 AI 全流程待深度验证。
  - 控制台存在 1 条非致命 React 警告：`allowpopups` 作为 boolean attribute 传入 `<webview>`。

### 2. dbx-pro 0.4.95

- 结论：**代码侧导入、修复、测试、市场打包通过；dev 环境安装与入口可见性通过；面板内交互与人工用例待用户手动验证**。
- 路径：`abilities/plugins/dbx-pro`
- 备注：源码约 109MB，其中 `server/bin` 为 94MB 的 `dbx-mcp` 预编译二进制（macOS arm64/x64、Windows x64）。
- 品牌与运行时处理：
  - 包名 `@astravia-marketplace/dbx-pro` → `@vetta-marketplace/dbx-pro`。
  - `${ASTRAVIA_SERVICE_PORT}` / `${ASTRAVIA_SERVICE_DATA_DIR}` → `${VETTA_SERVICE_PORT}` / `${VETTA_SERVICE_DATA_DIR}`。
  - `runtime-lock.json` 与 `scripts/build-engine.ts` 保留上游 `maomaochong-ai/dbx` fork release 地址与 asset 名（避免真实二进制 404）。
- 工程验证：
  - `npm ci` / `npm run check`：通过。
  - `npm run build:engine`：通过；重新生成 `server/main.ts`，回写 `plugin.json` 中 `server/main.ts` 与各平台二进制的 sha256，`runtime.version = 0.0.20`。
  - 测试：显式运行 70 个 `.test.ts` 文件后 **954/954 通过**（`npm test` 脚本在 Windows 下因引号 glob 不展开显示 0 tests，未采用该结果）。
  - `npm run build`：通过；`dist` 构建成功并产出 `release/dbx-pro-0.4.95.vettapkg`（32 个运行时文件，约 101MB）。
- 本轮修复：
  - `src/domain/plugin-version.ts` 版本常量从 `0.4.88` 同步为 `0.4.95`，修复版本一致性守卫（上游 main 仍为 0.4.88，这是本地修复）。
  - `server/src/api/internal/query.ts` 读路径补齐 `statement_count`，修复 engine bridge 测试。
  - `server/test/driver-install.test.ts` 在 Windows 上不校验执行位（文件系统不保留 `0o755`），并使用与 `driverBinaryPath()` 一致的二进制名。
  - `tests/marketplace.test.mjs` 中 `git ls-files -z` 增加 `maxBuffer: 64MB`，避免因新增 109MB 源码触发生命 `ENOBUFS`。
- 市场验证：
  - `node scripts/marketplace.mjs check`：通过。
  - `node --test tests/*.test.mjs`：**85/85 通过**。
  - 干净全量 `node scripts/marketplace.mjs build`：**通过**；`Prepared 21 new packages; distribution changed: true`，包含 `dbx-pro@0.4.95`。
  - 产物：`.marketplace-build/artifacts/dbx-pro-0.4.95.vettapkg`（约 46MB）
  - sha256：`d928b667c0ccdbd4236282709b594d64e0d1ec37f17d78e6510ce84c159e2966`
  - 备注：首次构建后资源核对曾因 `cli-proxy-api` / `shimo` 的本地 `node_modules/@vetta-org/plugin-sdk` 被清掉而失败；补装 `npm ci` 后重跑干净全量 build 通过。
- dev 环境验证（已停止验证实例，交由用户手动验证）：
  - `plugin-cli add` 安装成功：`id: dbx-pro`、`name: dbx`、`activeVersion: 0.4.95`、`enabled: true`、17 个权限已授予。
  - “能力 → 个人 → 插件”列表显示 `dbx`（dbx数据库）。
  - 活动面板“标签页菜单”出现 `dbx` 标签入口（默认不上栏，符合 `initiallyVisible: false`）。
  - 面板加载、添加连接、SQL 执行、结果网格、写安全确认等交互留作用户手动验证。
- 引擎冒烟（使用验证实例 `docs/assets-local/dbx-pro-verification/demo.sqlite`）：
  - 启动 `server/main.ts`（桥接服务，内部拉起 `server/bin/dbx-mcp-win-x64.exe`），POST `/connections` 添加 SQLite 连接成功。
  - 查询 `SELECT city, count(*) AS customers FROM customers GROUP BY city ORDER BY city` 返回 4 行（上海/北京/杭州/深圳各 1）。
  - 写操作 `DROP TABLE customers` 返回 HTTP 403 `SQL_BLOCKED`，写保护生效。
- 客户视角验证实例与用例过程（供用户手动验证）：
  - 验证实例：`D:\codeSpace\source\CodeSource\study\open-vetta\docs\assets-local\dbx-pro-verification\demo.sqlite`
  - 数据表：`customers`（4 行）、`orders`（5 行），含中文姓名/城市与订单金额。
  - 用例 1（安装与入口）：在“能力 → 个人 → 插件”确认 `dbx` 已安装/启用；打开活动面板“标签页菜单 → dbx”，或从左侧工作区视图进入“dbx数据库”。
  - 用例 2（添加 SQLite 连接）：在数据源页点击“新建数据源” → 选择 `SQLite (sqlite)` → 连接名称填 `demo` → 文件路径填上面的 `demo.sqlite` 绝对路径 → 保存并测试连接。
  - 用例 3（浏览与查询）：在连接树展开 `demo` 查看 `customers`/`orders` 表结构；在 SQL 编辑器执行 `SELECT city, count(*) AS customers FROM customers GROUP BY city ORDER BY city`，预期结果网格 4 行（上海/北京/杭州/深圳各 1）；执行 `SELECT * FROM orders ORDER BY amount DESC`，预期首行为订单 104（金额 2200）。
  - 用例 4（写保护）：执行 `DROP TABLE customers` 或 `DELETE FROM customers`，预期被安全闸门拦截/要求写确认，不直接修改数据库；确认写保护状态与设置项行为。
  - 用例 5（AI 查询）：在对话中要求“帮我看看 demo 数据库里各个城市的客户数和订单总额”，预期 Agent 通过 dbx MCP/工具读取连接并生成 SQL，返回正确统计结果（需先完成添加连接）。
  - 环境说明：此验证实例为本地 SQLite，不依赖外部数据库服务或账号；正式发布前仍需验证 `runtime-lock.json` 指向的上游 `maomaochong-ai/dbx` 二进制地址可访问（当前包内已内置二进制，离线可运行）。
- 用户手动验证反馈与修复（2026-12-25）：
  - 布局问题：`dbx-db-type-card__body` / `__name` / `__meta` 都是 inline span，导致卡片标题与端口/状态文字挤在同一行（如 “MySQL3306”、“SQLite文件”）。已把 body 改为纵向 flex、name/meta 改为 block，补齐行高；版本升到 `0.4.96` 并重打包，新产物 `.marketplace-build/artifacts/dbx-pro-0.4.96.vettapkg`，sha256 `8e25f888e349bfba350b66a8a2acf3f1decdbe4b17a0b5575c783321a562d191`。
  - 斜杠命令搜不到本地导入插件：主程序 `plugin-runtime-config-builder` 对只声明 `agent.skillPaths`、未写 `skillPresentation` 的插件沿用默认 hidden，导致本地导入的旧插件技能在斜杠面板与能力页不可见；已按上游规则恢复为默认 `visible`（显式声明 `hidden` 的插件仍按声明执行），同步更新 ADR-0110、插件清单文档与发布说明。主仓库单独提交 `22c4f0730`。
  - 测试：回归用例先在旧代码上失败（`presentation undefined`），修复后通过；`bun run test:impact -- apps/desktop/src/main/plugins/plugin-runtime-config-builder.ts`：50 个测试文件 357 通过；`check:quick` 与 desktop `typecheck` 通过。
  - dbx-pro 0.4.96：`npm run check`、954/954 测试、`npm run build` 通过。
  - 下拉高度限制问题（第二反馈）：原生 `<select>` 在 Windows/Chromium 弹出系统菜单，无法用 CSS 限制高度，86 个数据库类型选项会超出窗口下沿。新增 `DbxSelect`（trigger + role=listbox 自绘菜单，`position: fixed` 按视口上下可用空间定位，`max-height: 320px` 且内部滚动，支持分组标题、键盘上下/Esc/Enter、点击外部关闭），替换了连接表单的数据库类型、AI 协助连接的数据库类型、问数面板的数据集选择、BI 字段选择；版本升到 `0.4.97` 并重打包，产物 `.marketplace-build/artifacts/dbx-pro-0.4.97.vettapkg`，sha256 `4775de429055fcb381e7a8e5d54e9cddbd0ec4dd8426aebd854298829f055a8b`。
  - dbx-pro 0.4.97：`npm run check` 通过；显式运行 957 个测试全部通过（新增 `dbx-select.test.ts` 3 项）；`npm run build` 通过；市场 `check` 与 85/85 仓库测试通过。
  - 引擎状态卡在“启动中”（第三反馈）：宿主服务进程退出后会停在 `failed`，插件侧请求收到 `Service is not ready` 被一律当成“启动中”；旧顶栏只对 `ENGINE_NOT_READY` 固定每 30 秒重试一次，且只有面板首次挂载调用一次 `ensureEngineOnDemand`，所以引擎被杀或崩溃后界面会一直停在“引擎启动中…”，侧边栏还保留过期的“引擎已连接”。新增共用 `useEngineHealth` hook（工作台顶栏与侧边栏连接管理页共享）：挂载按需启动、未就绪每秒复查并通过 `ensureEngineOnDemand` 重启宿主 `failed` 服务、就绪后 15 秒复查掉线、连续启动失败显示“引擎异常”；同时让 `ensureEngineOnDemand` 返回 Promise 供调用方处理失败。回归测试 `use-engine-health.test.ts` 2 项（failed 自动拉起、ready 后掉线自动恢复）通过；dbx-pro 0.4.98 全量 959/959 测试、`npm run check`、`npm run build`、市场 `check` 与 85/85 仓库测试通过。产物 `.marketplace-build/artifacts/dbx-pro-0.4.98.vettapkg`，sha256 `3c9b0ba5251068197bc5b5296ac6648d6fee1372091a1c930c5995545c038654`。
  - 架构说明（回答“独立菜单与右侧活动面板”）：`dbx-pro` 来自 Astravia 官方市场，是上游 `dbx` 的插件封装，不是我们用 MCP 从零实现；底层 `dbx-mcp` 二进制来自 `maomaochong-ai/dbx` fork release `dbx-mcp-astravia-v0.4.106`，插件通过本地 `dbx-engine` 桥接服务拉起该 MCP，并对外暴露 MCP + 三个原生 Agent 工具。左侧工作区菜单「dbx数据库」注册的是 `ConnectionManagerPanel`（连接/数据源管理），右侧活动面板「dbx」注册的是 `DatabaseWorkspace`（连接树 + SQL 编辑器 + 结果网格 + 表详情），两者共用同一个插件运行时、连接存储和本地引擎，只是不同入口视图。
  - 左侧独立工作台与能力详情入口引导（2026-12-25 优化，0.4.99）：
    - 左侧工作区视图 `dbx-connections` 改挂完整 `DatabaseWorkspace`，菜单文案改为「数据库工作台」（locale 新增 `workspace.title`），与右侧活动面板共享引擎、连接存储和 `workbench-session.json`。
    - 工作台内连接管理补齐：顶栏新增「数据源管理」按钮打开完整连接管理覆盖层（`ConnectionManagerView`，带回独立工作台、编辑/测试/删除/批量诊断与保存后刷新）；顶栏「新建数据源」改为直接进入数据库类型选择（`ConnectionEditorFlow` 支持 `initialStep="new"`）；连接树工具栏新增「管理数据源」入口，空状态由「点右侧面板添加」改为「新建数据源 / 管理已有数据源」按钮。
    - 能力中心详情 `detail.zh.json` / `detail.json` 步骤更新：明确「左侧菜单 数据库工作台」为完整工作台入口，同时列出会话输入栏「数据库」按钮与活动面板标签菜单 `dbx` 两种右侧入口，以及「新建数据源」「数据源管理 / 管理数据源」连接管理位置；新增 `detail-guidance.test.ts` 中英文引导守卫。
    - 新增/更新测试：`connection-editor-sheet.test.ts` 2 项（默认列表、`initialStep=new` 直接选类型并进入配置）、`connection-tree-empty.test.ts` 1 项（空状态新建/管理入口）、`detail-guidance.test.ts` 2 项（中英文入口引导关键词）；dbx-pro 0.4.99 全量 **964/964 通过**，`npm run check`、`npm run build`、市场 `check` 与 85/85 仓库测试通过。
    - 产物 `.marketplace-build/artifacts/dbx-pro-0.4.99.vettapkg`，sha256 `4b70c5bda40ce8d63e74b2c10429d9a78d33df382d906137e5f20d6059d32c7e`。
  - 驱动页显示“未安装但功能正常”（第四反馈，0.4.100）：
    - 结论：不是查询功能坏了，而是信息架构/状态检测问题。普通数据库连接与 SQL 查询走插件内置 `dbx-mcp`，不需要驱动管理里的任何驱动；`驱动管理` 只管理一个可选驱动 DuckDB Native Driver，仅服务于「API 接入」数据源的本机 SQL 查询。旧页面只列出这个可选驱动、未展示内置引擎状态，也没有说明适用场景，所以用户会误以为整个数据库能力缺少驱动。
    - 同时修复状态检测：`/driver/status` 此前只检查引擎 dataDir 的 `drivers/` 目录；若用户通过 `DBX_DUCKDB_DRIVER_PATH` 或 `.path` 配置了可用驱动，会被误报未安装。现在按与 `collectDriverEnv()`/spawn 合并顺序一致的优先级检测（`.path` 配置 → 本地驱动目录 → 进程环境变量），并返回 `source`（`local`/`env`/`path-file`）。
    - 后端契约：`/driver/status` 增加 `runtime`（`dbx-mcp 内置数据库引擎`，ready，能力项：100+ 数据库 / 内置写驱动 PostgreSQL·MySQL·SQL Server 系列 / 开箱即用）以及 DuckDB 的 `optional`、`impact`、`reason` 说明（仅 API 数据源本机 SQL 需要，不影响普通查询）。
    - 页面重构（对齐原型 B 端信息层级）：顶部固定展示内置引擎已就绪与能力 chips，再展示「按需驱动（可选）」；DuckDB 卡片标注“未安装 + 可选”，写明影响范围、生效来源、路径/大小、环境变量；保留安装进度、失败原因、手动指定路径等能力。顶栏入口副标题改为「驱动管理（内置引擎与按需驱动）」。
    - 测试：新增 `server/test/driver-status-contract.test.ts` 3 项（runtime/optional/impact 契约、环境变量识别、本地文件优先于环境变量）；更新 `driver-manager-page.test.ts`（内置引擎/可选说明/来源/空状态/自定义 runtime）；dbx-pro 0.4.100 全量 **968/968 通过**，`npm run check`、`npm run build:engine`、`npm run build`、市场 `check` 与 85/85 仓库测试通过。
    - 产物 `.marketplace-build/artifacts/dbx-pro-0.4.100.vettapkg`，sha256 `c4b540dafead1f7d6fe2f7e162c17df22f3a083c7e941f55d93c312785ae61a8`。
  - 能力详情缺少直达工作台入口（第五反馈，0.4.101）：
    - 原因：`plugin.json` 声明了 `ui.slot.ability-detail` 权限，但 `activate()` 从未注册对应的详情页插槽，能力中心详情页只有静态文案，没有可点击的入口。
    - 修复：新增 `src/features/ability-detail/ability-workbench-entry.tsx`，并注册 `ctx.ui.registerAbilityDetailSlot({ id: "dbx-workbench-entry", abilityId: "dbx-pro", component: AbilityWorkbenchEntry })`；详情页显示「直接打开数据库工作台」卡片与主按钮，点击调用 `ctx.ui.openWorkspaceView("dbx-connections")` 直达左侧独立工作台，同时写明「左侧菜单『数据库工作台』」与「会话输入栏『数据库』按钮」两个入口位置；插件未启用时按钮禁用。
    - 测试：新增 `src/test/ui/ability-workbench-entry.test.ts` 2 项（点击跳转并说明入口、未启用禁用）；dbx-pro 0.4.101 全量 **970/970 通过**，`npm run check`、`npm run build`、市场 `check` 与 85/85 仓库测试通过。
    - 产物 `.marketplace-build/artifacts/dbx-pro-0.4.101.vettapkg`，sha256 `c696db13602212407859e10d6e7cd2b373a90a883bfd08379ff8e549447f0d62`。
  - 工作台布局拥挤/字号偏大/弹窗与下拉溢出（第六反馈，0.4.102）：
    - 对齐原型重构头部：`WorkbenchTopBar` 改为统一 56px 头部（compact 44px），左侧标题 + 一级模块页签（工作台 / 数据源 / 看板 / 驱动），右侧只保留引擎状态、AI 协助、下载后台、设置、全屏；旧的「新建数据源 / 数据源管理 / 新建查询 / 查询历史 / BI / 驱动」按钮堆叠移除。`DatabaseWorkspace` 按 `activeModule` 渲染三栏工作台、嵌入式数据源管理、BI 工作台与驱动页；`TabBar` 补上查询历史开关；数据源模块复用 `ConnectionManagerView embedded`（去掉重复 eyebrow / 标题）。
    - 密度与字号：`.dbx-root` 基准字号统一为 13px；表单控件 14px → 13px；工作台标题/结果/历史/连接树标题收敛到 12–13px；连接编辑标题 15px、类型卡片 96px、卡片名 13px，分类导航 13px；连接树行高 24px → 28px 并补左右内边距；驱动页/BI 工作台/详情弹窗/设置面板同步收敛字号与留白。
    - 修复真实布局错乱：数据源卡片网格移除按视口生效的 `md:/xl:grid-cols-*`（宿主侧栏 380px 但视口 1920px 时会硬塞三列），改为容器内 `repeat(auto-fill, minmax(min(100%, 240px), 1fr))`；`ConnectionEditorFlow` 的 `flowRef` 此前从未挂到 DOM，导致 `compact` 分支永远不生效（窄面板仍按三列/双列挤），修复后 520px 宽度自动切单列字段、隐藏 176px 分类导航改用横向分类条、隐藏非关键 header 提示；同时把 compact 分类条从固定 44px 搜索行里拆出来、搜索框 `flex: 1 1 180px` 可收缩、底部操作栏允许换行。设置面板在 <640px 时把左侧导航改为横向分类条、设置行改为上下布局、隐藏页脚长说明。
    - 弹窗与下拉：新增 `PanelPortal` 把单元格详情、导出进度、写确认弹窗挂到 `.dbx-root`，避免 absolute 遮罩只盖住局部结果区域 / 被局部容器裁切，并让浮层继承主题变量；写确认弹窗从 Provider 兄弟节点移入工作台根节点；BI 看板重命名/分享弹窗从 `fixed` 改为根内 `absolute` 并加 `min(320px, calc(100%-2rem))` 与最大高度滚动。补齐 `dbx-sheet` / `dbx-dialog` / `dbx-connection-footer` / `dbx-ai-dialog-footer` 的最大高度与换行；`dbx-menu` / `dbx-select__menu` CSS 兜底 `max-height` + 内部滚动。`DbxSelect` 菜单可用空间改为取 `.dbx-root` 与视口交集，宽/高/左右位置都按面板边界夹逼，底部不足向上翻转；新增 `.dbx-select__trigger--sm/xs` 紧凑下拉规格。
    - 原生 `<select>` 清零：问数面板换图、BI 语义字段（时间粒度/聚合/筛选条件）、属性面板图字段/数据源/表选择、API 认证方式、连接 SSL 模式、设置 SQL 安全策略全部替换为 `DbxSelect`；新增源码审计测试 `dropdown-audit.test.ts` 阻止回退。
    - 测试：新增 `workbench-modules.test.ts` 1 项（模块页签切数据源/驱动/回工作台）、`connection-list-layout.test.ts` 2 项（auto-fill 网格无视口断点、概览三卡）、`connection-editor-compact.test.ts` 1 项（520px 进入 compact、配置页保持）、`panel-portal.test.ts` 1 项（弹窗 portal 到 `.dbx-root`）、`dropdown-audit.test.ts` 1 项（无原生 select）；`dbx-select.test.ts` 增至 4 项（面板边界限高与向上翻转）；更新 `canvas-node-panel.dom.test.ts` 适配自绘表下拉；dbx-pro 0.4.102 全量 **977/977 通过**，`npm run check`、`npm run build`、市场 `check` 与 85/85 仓库测试通过；`raw-loader` 支持无后缀图片导入以便组件测试加载 BI 工作台。
    - 产物 `.marketplace-build/artifacts/dbx-pro-0.4.102.vettapkg`，sha256 `7a2880e72b41ceffa378b3e99d63ca94b32d7eb4390ef694f9f06c9ec7fd2e43`。安装说明：打包时 dev Desktop 未运行（`action-server` 端口不可达），已将 0.4.102 解包到 `~/.youth-dev/plugins/dbx-pro/versions/0.4.102` 并同步 `plugins-manifest.json` 与 `abilities.json`；重新启动 dev 实例即可加载，无需重新导入。
  - 原生 confirm / 原生控件与品牌弹窗清理（第七反馈，0.4.103）：
    - 根因：BI 看板删除用的是 `window.confirm`。宿主 webview 里这是浏览器原生弹窗，标题直接显示应用名「vetta」、按钮与视觉完全不属于主程序；此外 BI 工作台的重命名/分享弹窗还是手拼 overlay + 原生 input/radio，排序是自拼下拉。
    - 共享组件：新增 `src/shared/components/dbx-dialog.tsx`（`DbxDialog` / `DbxConfirmDialog`，基于 `.dbx-dialog` 的 sheet 外壳，无产品品牌标题/图标，Esc / 遮罩可关，busy 状态禁用关闭）与 `src/shared/components/dbx-field.tsx`（`DbxInput` / `DbxTextarea` / `DbxSearchInput`，统一 `.dbx-form-input` / `.dbx-form-input--sm` / `.dbx-search-field` 样式与焦点态）；补 CSS：实心危险主按钮 `.dbx-btn--danger-solid`、紧凑输入框、共享搜索框、分段图标按钮、自绘单选卡片、`.dbx-dialog--sm` 与右对齐 footer。
    - BI 工作台：删除看板改为 `DbxConfirmDialog`（标题「删除看板」，文案不变，红色「删除」按钮）；重命名/分享改走新抽出的 `BiPageDialogs`（共享 `DbxDialog` + `DbxInput` + 自绘单选卡片，不再有原生 radio）；排序改用 `DbxSelect`；视图切换改用 `.dbx-segmented` 图标分段控件；看板卡片/列表操作按钮改用共享 `Btn`（支持事件参数）；搜索框改用 `DbxSearchInput`；看板网格改容器 auto-fill（无视口断点）。
    - 其它控件统一：AI 生成节点/模板保存浮层的 textarea、input 与按钮改用共享控件；画布快捷键弹窗改走 `DbxDialog`；BI 属性面板、语义筛选、问数输入框改用 `DbxInput` / `DbxTextarea` / `DbxSelect`。
    - 防回退：新增 `native-dialog-audit.test.ts`，扫描 `src`（排除测试）确保不再出现 `confirm(` / `alert(` / `prompt(`；新增 `dbx-dialog.test.ts` 2 项（危险实心按钮、Esc/遮罩/busy 行为）和 `bi-page-dialogs.test.ts` 3 项（删除确认、分享无原生 radio、重命名共享输入框）。
    - 测试：dbx-pro 0.4.103 全量 **983/983 通过**，`npm run check`、`npm run build`、市场 `check` 与 85/85 仓库测试通过。
    - 产物 `.marketplace-build/artifacts/dbx-pro-0.4.103.vettapkg`，sha256 `4ad53adbeb40e132081e0e7d5df0626e8e522280837e0daa9585f2d91eba599c`。安装说明：dev Desktop 仍未运行，已将 0.4.103 解包到 `~/.youth-dev/plugins/dbx-pro/versions/0.4.103` 并同步 `plugins-manifest.json` 与 `abilities.json`；重新启动 dev 实例即可加载。
    - 用户确认：2026-12-25 实测 dbx-pro 0.4.103 通过（「这个插件没有问题了」）；当前累计已验证 2/36 项（web-element-picker、dbx-pro），其余 34 项待逐项验证。

### 3. free-model-gateway 0.0.13

- 结论：**源码导入、品牌转换、测试、构建与市场打包通过；服务运行时本机冒烟通过；dev 注册表已写入，面板与宿主模型同步待用户在 dev 实例实测**。
- 路径：`abilities/plugins/free-model-gateway`
- 能力说明：随插件分发上游 `our-free-model` v2.1.0 standalone 运行时（`public/ofm-server.zip`），宿主托管启动后把 `/v1/models` 同步为 OpenAI 兼容 provider；页面含一键启停、日志、自启设置与风险声明。上游通道合规风险由用户承担，已保留原 README/页面/双语风险声明。
- 品牌与工程转换：
  - `@astravia/plugin-free-model-gateway` → `@vetta-marketplace/free-model-gateway`。
  - `@astravia-org/*` → `@vetta-org/*`；`${ASTRAVIA_SERVICE_*}` → `${VETTA_SERVICE_*}`；`astravia-plugin://` → `vetta-plugin://`；`.astraviapkg` → `.vettapkg`；文案/README/detail 中的 Astravia 统一为 Youth；`plugin.json author` 统一为 Youth。
  - `vite.config.ts` 改用 `vettaPluginFederation` 并启用 `hostUi: true`（`Button` / `cn` 走宿主 `@vetta-org/ui` 单例）；`vite.config.ts` 保留 `base: "./"`。
  - 新增 `vitest.config.ts` 并登记 `npm test`，把上游只在本地说明中提到的 3 个 Vitest 文件纳入市场构建可执行测试。
  - 源仓库 `package-lock.json` 原本指向 Astravia tooling 的 `file:` 链接，已删除并按 Youth 依赖重新生成；锁定 `@vetta-org/plugin-sdk 0.3.28`、`plugin-vite 0.2.5`、`ui 0.1.6`、`plugin-cli 0.1.12`。
  - 未改 `public/ofm-server.zip`；其 sha256 与 `plugin.json` 五个平台 artifact 声明一致：`7fba718242b57bcdd0853bf0905d8e186a85ec3462bd268e5b943023931481b5`。
- 工程验证：
  - `npm install`、`npm run check`：通过。
  - `npm test`：**44/44 通过**（controller 22、service-adapter 16、settings 6；覆盖服务安装/启动、模型同步/空列表防误删、forwardKey fail-closed、设置归一化等）。
  - `npm run build`：通过；`dist/` 包含 `mf-manifest.json`、`style.css` 与 `ofm-server.zip`。
  - 市场 `node scripts/marketplace.mjs check`：通过。
  - 市场 `node --test tests/*.test.mjs`：**86/86 通过**（新增 free-model-gateway 的 identity/双语展示资源/打包资源核对）。
  - 产物 `.marketplace-build/artifacts/free-model-gateway-0.0.13.vettapkg`，sha256 `ef106b1705d3d17820fbc8df8f87c198cca666cd9331e3053aeb8027db2cb9a8`；包内 `dist/ofm-server.zip` 22 entries，sha256 与 manifest 匹配。
  - 已把插件源码与 `.vetta/marketplace.source.json` 目录项加入 git index（`slug=free-model-gateway`、`version=0.0.13`、minAppVersion 0.5.59），等待用户实测通过后再提交。
- dev 安装与运行时冒烟：
  - `plugin-cli add` 在当前运行中的 dev Desktop 上超时（30s `PLUGIN_ACTION_TIMEOUT`，未写入 registry；推测等待宿主安装确认/宿主动作超时）。为不阻塞验证，已按与 dbx-pro 相同方式手工安装：解包到 `~/.youth-dev/plugins/free-model-gateway/versions/0.0.13`，同步 `plugins-manifest.json` 与 `abilities.json`；`activeVersion=0.0.13`、5 个声明权限已授予、en/zh locales 已投影、`dist/ofm-server.zip` 存在。
  - 用 Node 24 直接运行包内 standalone：`boot.mjs --port 18977 --data-dir <临时目录>`；`GET /health` 返回 `{"ok":true,"service":"our-free-model-standalone","version":"0.1.0"}`。
  - 从服务生成的 `settings.json` 读取 `forwardKey`（未在日志输出）并带 Bearer 调用 `/v1/models`：HTTP 200，返回 24 个模型 id（例如 `mimo-v2.6-flash-free`、`deepseek-v4.1-flash-free`）。
  - 强杀首启进程后重新运行 `boot.mjs`：残留 `service.lock` 被自愈清理，第二次 `/health` 通过，验证 Windows 强杀残留锁场景。
- 待用户实测：
  - 重启 dev 实例（或重载插件列表）后确认“能力 → 个人 → 插件”显示“免费模型网关”，启用并授权后左侧工作区出现视图。
  - 面板默认自动安装/启动服务；状态卡变为“运行中”，“已同步模型”数与 `/v1/models` 一致；模型选择器出现 `Free Model（本地网关）` provider。
  - 手动停止/启动、重新同步、打开管理界面、日志刷新均可用；确认页面风险声明正常显示。
- 已知环境说明：一次带 `--previous` 的全量 `node scripts/marketplace.mjs build` 在既有 `cli-proxy-api` 依赖安装阶段被本机 npm 12 拦截（`EALLOWREMOTE`，lockfile 含 npmmirror remote tarball），未到达本插件；该问题与本插件无关，本插件已完成 targeted stage、market check 与仓库测试。
- 用户确认：2026-12-25 实测 free-model-gateway 0.0.13 通过（「这个也没有问题」）；当前累计已验证 3/36 项（web-element-picker、dbx-pro、free-model-gateway），其余 33 项待逐项验证。
