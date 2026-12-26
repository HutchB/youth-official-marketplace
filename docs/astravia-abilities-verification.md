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
| 3 | free-model-gateway | plugin | 0.0.15 | 已验证（用户确认 0.0.13；0.0.14 升级通过运行时/迁移冒烟与 dev 实测）；已按上游 v3.2.6 升级并写入 dev；0.0.15 详情页新增工作台入口（中英文实测） |
| 4 | open-ai-canvas | plugin | 0.1.103 | 已验证（用户确认 2026-12-26）；底层按上游 v1.9.2 升级、工作台改版、能力详情入口、总览停止/重启控制与闪烁修复完成，103/103 单测与市场打包通过 |
| 5 | strix | plugin | 1.7.5 | 已安装到 dev，待用户实测确认；品牌/协议转换、496/496 单测、服务冒烟与 CORS/运行期资源打包修复通过 |
| 6 | video-downloader | plugin | 2.7.8（上游更新） | 已安装到 dev 并实测（含真实 1080P 下载），待用户确认；186/186 单测、市场 89/89、Windows 打包修复与 canonical artifact 通过 |
| 7 | hanshuang-pojia | plugin | 2.17.45 | 已按用户要求导入并写入 dev，1027/1027 单测、市场 119/119 与打包通过，待用户实测（第 7 节） |
| 8 | mahua-writing-team | plugin | 0.6.4 | 已安装到 dev 并实测面板/详情，待用户确认；277/277 单测、市场 90/90、CRLF 修复与 canonical artifact 通过 |
| 9 | photocraft | plugin | 0.0.38（上游更新） | 已导入/构建/打包/写入 dev，卡片与标签实测，编辑器操作待用户实测 |
| 10 | excalidraw | plugin | 0.2.7（上游更新） | 已导入/构建/打包/写入 dev，卡片与标签实测，画布交互待用户实测 |
| 11 | designcraft | plugin | 0.0.33（上游更新） | 已导入/构建/打包/写入 dev，卡片与标签实测，编辑器操作待用户实测 |
| 12 | effectcraft | plugin | 0.0.34（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 13 | filmcraft | plugin | 0.0.33（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 14 | lightcraft | plugin | 0.0.33（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 15 | pdfcraft | plugin | 0.0.34（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 16 | vectorcraft | plugin | 0.0.34 | 同 craft 家族批量验证（见第 9–24 节） |
| 17 | cadcraft | plugin | 0.0.28（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 18 | deckcraft | plugin | 0.0.28（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 19 | figcraft | plugin | 0.0.29（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 20 | gridcraft | plugin | 0.0.30（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 21 | wordcraft | plugin | 0.0.30（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 22 | texturecraft | plugin | 0.0.29（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 23 | materialcraft | plugin | 0.0.29（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 24 | craft-anything | plugin | 0.0.31（上游更新） | 同 craft 家族批量验证（见第 9–24 节） |
| 25 | boardmix | plugin | 0.1.1 | 已导入并写入 dev（95/95 单测），登录后使用待用户实测 |
| 26 | magpie | plugin | 0.4.5 | 已导入并写入 dev（147 通过/4 跳过），详情页新增工作台入口（中英文实测）；需本机 magpie 进程的用例待用户实测 |
| 27 | todesk | plugin | 0.4.21 | 已导入并写入 dev（100/100 单测），详情页新增工作台入口（中英文实测）；真实远控待用户实测 |
| 28 | logocreator | plugin | 0.18.1 | 已导入并修复 showcase 文案预算与 catalog 路径（289/289），AI 生图线待用户实测 |
| 29 | gitlab-workbench | plugin | 0.28.3 | 已导入并写入 dev（214/214），详情页新增工作台入口（中英文实测）；命令未授权 toast 噪音与真实实例连接待用户处理 |
| 30 | viral-topic-distill | plugin | 0.2.84 | 已导入并降级 shell.open-external-app 权限对齐 SDK（160/160），抓取流程待用户实测 |
| 31 | tailored-resume-generator | skill | 1.0.4 | 已导入并写入 dev 技能清单；名称/简介随宿主语言显示（简历定制 / Resume Tailoring），效果待用户会话试用 |
| 32 | codebase-migration-refactor | skill | 1.0.8 | 已导入并写入 dev 技能清单；名称/简介随宿主语言显示（代码库迁移与重构 / Codebase Migration and Refactoring），效果待用户会话试用 |
| 33 | kali-linux | skill | 0.1.6 | 已导入并写入 dev 技能清单；标题保留专名 Kali Linux，简介随宿主语言切换（授权目标前提下使用） |
| 34 | qiushi-skill | skill | 2.5.5 | 已导入并写入 dev 技能清单；名称/简介随宿主语言显示（求是方法论 / Qiushi Methodology） |
| 35 | mattpocock-skills | skill | 1.1.1（上游更新 + 双语元数据） | 已导入并写入 dev 技能清单；名称/简介随宿主语言显示（Pocock 工程流 / Matt Pocock Engineering Workflows） |
| 36 | zread | mcp | 1.0.2 | 已导入并登记目录；连接需用户粘贴 Z.ai API Key（凭据阻塞，见第 36 节） |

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

### 3. free-model-gateway 0.0.15（上游 v3.2.6）

- 结论：**0.0.13 已由用户确认；本轮按上游最新 release 升级到 0.0.14 并写入 dev，代码/测试/构建/迁移冒烟/dev 实测通过，随本轮验证记录提交。**
- 路径：`abilities/plugins/free-model-gateway`
- 上游与版本：
  - 上游地址：`https://github.com/Ebony-Vinyl/dsh-our-free-model`
  - 最新 release/tag：`v3.2.6`；上一版内嵌 standalone 为 `v2.1.0`（`/health` 报 `0.1.0`）。
  - 从 v3.2.6 的 `scripts/pack-standalone.mjs` `standaloneSourceFiles()` 导出 standalone 整树（481 文件，14,804,680 bytes）重建 `public/ofm-server.zip`（483 entries，4,732,296 bytes），保留插件 `boot.mjs` 清理陈旧 `service.lock` 后 `import("./packages/standalone/cli.mjs")` 的包装器。
  - 同步更新 `plugin.json`（version `0.0.14`、`runtime.version 3.2.6`、五平台 artifact sha256 `cab20e04bb670b7e5eee6018b4be143fd15325d48e59540de8f5fc46be72d786`）、`package.json` / `ability.json` / `README` / 双语 detail / locales / controller 测试 fixture；市场 catalog 描述同步更新。
- 工程验证与打包：
  - `npm run check` 通过；`npm test` **44/44 通过**；`npm run build` 通过。
  - canonical artifact `.marketplace-build/artifacts/free-model-gateway-0.0.14.vettapkg`：22 entries，sha256 `f1afb7135a481f82514180560159721353cf650749e34e08a6045d08156f1f19`。
- 运行时冒烟与迁移：
  - 使用 v3.2.6 standalone 启动临时服务：`GET /health` 返回 `{"ok":true,"service":"our-free-model-standalone","product":"standalone","version":"3.2.6",...}`；以服务自生成的 `forwardKey` 带 Bearer 请求 `/v1/models` 返回 200（迁移副本 24 个模型，dev 当前 25 个模型）。
  - 使用旧 dev 数据副本迁移：保留旧 `settings.json` 中 `forwardKey` 与配置，v3.2.6 正常读取并返回模型列表；验证 Windows 强杀残留 `service.lock` 可由 `boot.mjs` 自愈。
- dev 安装与实测：
  - canonical artifact 解包到 `~/.youth-dev/plugins/free-model-gateway/versions/0.0.14`，同步 `plugins-manifest.json` 与 `abilities.json`；5 个权限已授予。
  - dev Desktop 重启后详情页显示版本 `0.0.14`、上游仓库链接 `https://github.com/Ebony-Vinyl/dsh-our-free-model`；工作台实测显示“运行中”、服务地址 `http://127.0.0.1:52883`、已同步模型 `25`，控制台 0 错误。
  - 进程路径确认：`~/.youth-dev/plugin-services/free-model-gateway/ofm-gateway/runtime/versions/3.2.6/server/boot.mjs`；`/health` 返回版本 `3.2.6`；带本地密钥 `/v1/models` 返回 25 个模型。
  - 0.0.13 历史记录：此前已完成 Astravia→Youth 品牌/包名/权限/协议转换，`npm test` 44/44、market test 86/86 通过，用户确认 0.0.13 可用。
- 用户确认：0.0.13 已确认；0.0.14 升级已完成运行时/迁移冒烟与 dev 实测，随本轮 open-ai-canvas 验证记录一并提交。
- 详情页工作台入口（0.0.15）：`ui.slot.ability-detail` 注册 `free-model-gateway-workbench-entry`，按钮调用 `ctx.ui.openWorkspaceView("gateway")`；中英文实测详情卡片按钮均可打开 `#/workspace/free-model-gateway/gateway`。

### 4. open-ai-canvas 0.1.103（上游 v1.9.2）

- 结论：**底层已从 Astravia 的 1.9.0 载荷切换为上游 `ddcat-ai/open-ai-canvas` 最新 v1.9.2；工作台总览改版、能力详情工作台入口、总览停止/重启控制、CORS/状态广播闪烁修复均完成并通过测试；用户已实测确认。**
- 路径：`abilities/plugins/open-ai-canvas`
- 能力说明：开源 AI 画布“影策”的 Youth 插件版。插件前端提供侧栏工作区、活动面板画布页签、输入栏开关、会话顶栏按钮、工具调用卡片与能力详情入口；宿主托管 `host-node` 服务（`server/boot.mjs`）本地拉起画布 Go 后端与前端；文本模型经 `/bridge/v1` 桥接，画布图片/视频模型登记为宿主媒体 Provider；随包附带 45 个 MCP 工具、30 个创作技能与 4 位专家/1 支团队 Agent 配置。
- 上游与载荷升级（v1.9.0 → v1.9.2）：
  - 画布上游：`https://github.com/ddcat-ai/open-ai-canvas`，最新 release `v1.9.2`，commit `ff1211f762c9922e5b7ea89e7da69243be1e4c11`。
  - 不再跟随 Astravia 的 1.9.0 载荷，按上游 v1.9.2 源码本地构建 win32-x64 后端/前端与 Agent 运行时：
    - 后端 Go 使用 SQLite（CGO），使用便携 WinLibs MinGW gcc 构建；上游克隆在 Windows `core.autocrlf=true` 下会把内嵌许可文件转成 CRLF，导致后端启动时“电商技能许可校验失败”，将 tracked 文本文件统一为 LF 后重构建通过。
    - 前端 `web` 使用 Bun 构建；`backend/agent-runtime/pi` 使用 `npm ci --omit=dev --ignore-scripts`；使用插件 `scripts/build-service-zip.mjs --backend/--agent-runtime/--payload` 组装。
  - 产物与校验：
    - `payload-1.9.2-win32-x64.zip`（234MB，2632 entries，sha256 `50e3175ec5f0bc1811a3f8a1a43d1ea51107d60dcc129026c6318ec679336600`）
    - `agent-runtime-0.0.1-win32-x64.zip`（66MB，15597 entries，sha256 `634b7eb9948801cf1bdc388dbd56f7524ce68e54868517a212399cc458cf226d`）
    - `payload-manifest.json`：`payloadVersion 1.9.2`、`upstream v1.9.2`、commit `ff1211f7…`、win32-x64 payload/agent sha 与 bytes。
  - 真实 shim 冒烟与旧数据迁移：使用 1.9.2 载荷启动 `server/boot.mjs` 成功；旧 dev DB 副本自动从 schema 120 迁移到 121（`yingce` schema 5），`/__canvas/state` 返回 `payloadVersion=1.9.2`、`canvasVersion=v1.9.2`、`canvasCommit=ff1211f7…`、`ready=true`、`backend=true`。
- CORS 与“信息闪烁”根因修复：
  - 根因一（用户日志）：插件渲染进程源 `http://127.0.0.1:3020` 请求 shim 的 `/bridge/media/jobs` 触发 Authorization 预检、`/__canvas/agent/events` 建立 EventSource，但 shim 无 OPTIONS 应答与 `Access-Control-Allow-Origin`，浏览器每 1.5–2 秒拦截/重连，日志持续报 CORS 错误且页面闪烁。
  - 修复：新增 `server/src/http/cors-headers.ts`，仅允许 `null`、`file/app/vetta://`、loopback `http(s)://127.0.0.1|localhost|[::1][:port]`；在 `stable-origin-binding.ts` 的 HTTP 入口对 `/bridge/*`、`/__canvas/*` 统一加 ACAO/Allow-Methods/Allow-Headers/Max-Age/Vary，OPTIONS 返回 204；外部 Origin 不获许可。
  - 根因二（实测定位的请求风暴）：宿主 `captureOutput` 会把服务每次 stdout/stderr 片段广播成同 phase 的 `SERVICE_STATUS`；旧 `handleStatusChange` 每次都 `confirmReady()/applyReady()`，反复探测并触发 `/__canvas/state`、`/__canvas/features`、`/__canvas/update-check`、`/__canvas/agent/policy` 与模型同步；请求又让后端产生日志，形成反馈环（修复前实测 10 秒内约 260 次 state、130 次 features/update-check/agent-policy，状态反复更新）。
  - 修复：`handleStatusChange` 仅在 `state.phase !== "running"` 时走 `confirmReady()`；`confirmReady()` 并发去重；`applyReady()` 仅在首次进入 running 时触发同步/拉取；`stateValueEqual` 对对象字段按内容比较避免无效通知；`BridgeExecutor` 上报模型后回调 `probeState()` 刷新读数；shim `POST /bridge/models` 同步更新 `lastPollAt`，首屏无需等待 `/bridge/jobs` 长轮询即显示桥在线。
  - 回归测试：新增 `src/test/cors-headers.test.ts`（4 项）、`src/test/runtime-status-broadcast.test.ts`（3 项，日志广播不发起请求、applyReady 幂等、停止复位桥状态）、`src/test/bridge-executor.test.ts`（1 项，服务更换后重新上报模型）；`scripts/verify-web-hosting.mjs` 增加预检/外部 Origin/SSE CORS 断言；`scripts/verify-bridge.mjs` 增加“上报模型即视为执行者在线”断言。
- 页面重设计与能力详情入口：
  - 工作台总览：`canvas-view.tsx` / `canvas-run-panel.tsx` / `style.css` 重构为办公友好的 B 端信息层级：`max-w-64rem` 顶部品牌+页签、单滚动正文、实心卡片/细边框/轻投影并使用宿主 `Button` 设计系统（移除旧玻璃胶囊样式覆写）；首屏 hero 主操作卡（运行状态、版本、打开画布/重启/停止、进度、稳定 origin 复制）、4 个指标卡（服务状态/宿主文本模型/智能体工具/运行时版本）、左侧“开始使用”4 步清单、右侧“会话与协作”（画布会话/智能体操控/最近工作流）与“版本与更新”；页签文案改为“总览 / 模型衔接 / 能力与工具 / 运行诊断”；locale 中英文各 560 键同步更新。
  - 能力详情入口：新增 `src/features/ability-detail/ability-workbench-entry.tsx`；`src/index.tsx` 注册 `ctx.ui.registerAbilityDetailSlot({ id: "open-ai-canvas:workbench-entry", abilityId: "open-ai-canvas", component })`，详情页显示“打开影策工作台”卡片、入口说明与主按钮，点击调用 `ctx.ui.openWorkspaceView(VIEW_ID)` 直达 `/workspace/open-ai-canvas/open-ai-canvas-view`，未安装/未启用时禁用；`plugin.json` 新增 `ui.slot.ability-detail` 权限（共 18 项），`scripts/check-permissions.mjs` 守卫，`detail.json` / `detail.zh.json` 同步更新文案与入口说明。
  - 服务启停与生命周期：运行中总览主操作卡提供“打开画布 / 重启 / 停止”三个动作（停止也可在“运行诊断”底部操作区找到）；停止调用 `controller.stop()`（宿主 `services.stop`），停后状态回 `idle`、清空桥在线与模型读数。启动含义：宿主以受管 `host-node` 拉起随包 `server/boot.mjs` shim 子进程，shim 再拉起画布 `yingce-backend.exe` 并在本机回环端口承载 Web 前端，不是另装一个桌面程序；插件只是 UI 控制台与模型桥。停用/卸载/重载插件或退出 Youth 时由宿主插件生命周期 `stopServices` / `stopAll` 终止服务进程，无需先手点停止；本轮另修复停止再启动后 `BridgeExecutor` 缓存旧 token/模型上报标记导致新 shim 模型清单为空的问题（`resetServiceState()` 重新握手与上报）。
  - 新增测试：`ability-workbench-entry.test.tsx` 2 项、`canvas-overview.test.tsx` 2 项（idle 启动、running 打开/停止/重启/版本/完成态）、`runtime-status-broadcast.test.ts` 3 项（含停止后状态与桥读数复位）、`bridge-executor.test.ts` 1 项（服务更换后重新上报模型）。
- 工程验证与产物：
  - `npm run check` 通过；`npm run test:unit` **103/103 通过**（19 个 Vitest 文件）；`npm test` **全部 20 段通过**（含 `verify:workflow` 19/19、`verify:bridge` 27/27、`verify:web-hosting` 20/20、`verify:payload-sources` 23/23、`verify:origin` 24/24、`verify:mcp-tools` 74/74、`verify:agent-overlay` 93/93、`verify:tool-registry` 9/9、文案 560 键与权限 18 项检查）。
  - `npm run build` 通过；`server/boot.mjs` 与 `dist/assets/runtime/boot.mjs` 更新为 `runtime.version 0.2.69`、sha256 `8f0014ab9f67f387ef7265a872b1dfb86b07d82e4ad9ed144e3c20e581005a53`（五平台一致）；`release/open-ai-canvas-0.1.103.vettapkg` 262 runtime files。
  - canonical artifact `.marketplace-build/artifacts/open-ai-canvas-0.1.103.vettapkg`：205 entries，sha256 `fd5f11698ff26a2b706015e401e7ae00bc8a5b9db0ccfebc6cc7a0c571a18c85`。
  - 市场 `node scripts/marketplace.mjs check` 通过；`node --test tests/*.test.mjs` **87/87 通过**。
- dev 安装与实测：
  - canonical artifact 解包到 `~/.youth-dev/plugins/open-ai-canvas/versions/0.1.103`（保留 0.1.102 版本目录），同步 `plugins-manifest.json`（`activeVersion=0.1.103`、18 个权限全授予、locales 投影、`serviceProviders` 指向 runtime 0.2.69）与 `abilities.json`；预置 `runtime/1.9.2`、`runtime/agent-1.9.2` 与 `payload-manifest.json`（仅 win32-x64，本地复用不联网），并在 `plugin-services/.../runtime/versions/0.2.69/server/boot.mjs` 写入新 shim。
  - 实测流程：扩展中心 → 个人 → 影策点击“查看详情” → 出现“打开影策工作台”卡片 → 点击“打开工作台”跳转 `#/workspace/open-ai-canvas/open-ai-canvas-view` → 点击“启动画布”启动服务；页面显示“运行中 / v1.9.2 / 宿主文本模型 33 / 桥在线 / 智能体工具 45 / 运行时版本 v1.9.2”，标签页切换正常；10 秒网络监听仅 `/bridge/media/jobs` 7 次，控制台错误 0、失败请求 0、5 秒 DOM 变更 0。
  - 停止/启动复测：点击总览“停止”后页面变为“已停止 / 桥离线 / 宿主文本模型 0”，`http://127.0.0.1:47810` 端口关闭；再点“启动画布”恢复“运行中 / 桥在线 / 33”，桥模型重新上报成功（停止瞬间 SSE/feature 请求出现预期的一次性连接中断日志，不属于 CORS 错误）。
  - 截图存证（ignored）：`docs/assets-local/canvas-workspace-1.9.2-final.png`。
  - 0.1.102 历史记录：此前已完成 Astravia→Youth 品牌/包名协议/权限/依赖锁转换与 Windows 假后端适配，91/91 单测、20 段 npm test、market test 87/87 与 0.1.102 打包通过；本轮保留该历史基线并按上述内容升级。
- 已知发布前置：
  - Youth 市场仓库尚未上传五平台 1.9.2 载荷 + agent zip 与 `payload-manifest.json`；本地 dev 仅预置 win32-x64，正式发布前需触发 `.github/workflows/build-canvas-payloads.yml` 或手工上传 5 平台资产与清单到 Release；否则新装用户首次启动会报 `payload-unreachable`。
  - `plugin.json` 中 runtime version 0.2.69 对应的 shim 已同步五平台 sha；发布前需随 `open-ai-canvas-0.1.103.vettapkg` 一起上传。
- 用户确认：2026-12-26 实测 open-ai-canvas 0.1.103 通过（含工作台入口、页面改版、停止/重新启动与模型桥恢复）；当前累计已验证 4/36 项（web-element-picker、dbx-pro、free-model-gateway、open-ai-canvas），其余 32 项待逐项验证。

### 5. strix 1.7.5

- 结论：**已从 Astravia 源码导入并完成 Youth 品牌/协议/宿主适配；构建、496 项单测、服务冒烟、市场测试与 dev 实测通过，待用户实测确认。**
- 路径：`abilities/plugins/strix`
- 能力说明：上游 `usestrix/strix` 的 Youth 插件版。插件界面复刻 Strix TUI（活动面板标签页 + 输入栏胶囊）；本地 `strix-bridge` 服务提供 40 个 `strix_*` MCP 工具、沙箱（Docker 优先，未就绪时降级本机执行）、75 篇 / 11 类随包技能库、发现问题/计划/覆盖/笔记/威胁模型台账与 SARIF/Markdown 报告；模型由宿主会话承担，不需要第二份 API Key。
- 导入与 Youth 品牌/协议转换：
  - 包名 `@astravia-marketplace/strix` → `@vetta-marketplace/strix`；`@astravia-org/*` → `@vetta-org/*`（plugin-sdk / plugin-vite / plugin-cli）；Vite 使用 `vettaPluginFederation`；移除旧锁文件并重新生成 Youth 依赖锁。
  - 协议/环境：`ASTRAVIA_SERVICE_*` → `VETTA_SERVICE_*`（plugin.json 与 service/runtime/scripts）；`astravia-plugin://` → `vetta-plugin://`；数据目录回退 `~/.astravia` → `~/.youth`；容器名前缀 `astravia-strix-` → `youth-strix-`；CSS/测试类名前缀 `astra-strix-*` → `youth-strix-*`；浏览器验证根属性 `data-astravia-plugin-root` → `data-vetta-plugin-root`；技能 frontmatter `astravia.presentation` → `vetta.presentation`。
  - 展示与目录：`README.md` / `AGENTS.md` / `detail.json` / `detail.zh.json` / 双语 locales 中的 Astravia 改为 Youth；详情与技能简介的“26 个工具”更正为实际的 40 个，详情模型说明改为“跟随宿主对话模型”；`plugin.json` author 与市场目录 author 设为 `Youth`（保留 Apache-2.0 与上游仓库/文档归属）；新增 `.vetta/marketplace.source.json` 条目：`strix` 1.7.5、`minAppVersion 0.5.60`、分类 Security、双语详情。
  - 测试适配：`test/tool-presentation.test.ts` 不再硬依赖本机 `D:/open-source-projects/strix/...`，仅在存在上游源码或设置 `STRIX_UPSTREAM_REGISTRY` 时执行上游渲染器数量对照，其余家族映射/展开规则断言保留；其余 493 项原有测试与 3 项新增 CORS 测试全部通过。
- 本轮修复（宿主适配）：
  - **CORS 缺失导致面板显示“桥接服务没有起来 — Failed to fetch”**：strix 服务原先不返回 `Access-Control-Allow-Origin` 与 OPTIONS 应答，渲染进程跨源访问 `/api/state`、`/api/tool` 和 `/api/events`（EventSource）全部被浏览器拦截。新增 `src/service/cors-headers.ts`：只放行 `null`、`file/app/vetta/vetta-plugin://` 与 loopback `http(s)://127.0.0.1|localhost|[::1][:port]`，返回 ACAO / Allow-Methods / Allow-Headers（Content-Type, Authorization）/ Max-Age / Vary；`main.ts` 在所有路由前写入 CORS 头并对 OPTIONS 返回 204；外部 Origin 不获许可。新增 `test/service-cors.test.ts` 3 项，`scripts/check-service.mjs` 增加真实服务预检、带 Origin 的 `/api/state` 与外部 Origin 拒绝断言。
  - **宿主服务运行时只安装声明的产物文件，随包技能库/locales/plugin.json 未进入服务 runtime 目录**：原先只声明 `dist/service/main.mjs` 单文件，导致服务侧 `skills=0`、团队花名册/新鲜度读不到随包资源。改为构建确定性 `dist/service-runtime.zip`（100 entries，424.7 kB，包含 `dist/service/main.mjs`、`plugin.json` 运行期快照、`agent/`、`locales/`），`plugin.json` 服务声明改为 `archive: zip`、`destination: service-root`、入口 `service-root/dist/service/main.mjs`；`src/runtime.ts` 将 zip 产物映射到包内 `dist/service-runtime.zip` 并发送到宿主安装；服务 `readVersion` 按安装目录第三层读取 `.runtime.json`，健康检查版本从 0.0.0 修正为 0.5.0；`scripts/build-service.mjs` / `stamp-service.mjs` 同步生成与校验 zip 及五平台摘要（zip sha256 `7f97abbb05ee3c1982c10b05c8ac7a1830bd83e9fe315600ba3cd4621e64f0ff`）。
- 工程验证与打包：
  - `npm run typecheck` 通过；`npm test` **496/496 通过**（77 个测试文件）；`npm run check:service` 通过（`service ok: tools=40 docker=false skills=true`）；`npm run check` 通过；`npm run build` 通过。
  - 市场 `node scripts/marketplace.mjs check` 通过；`node --test tests/*.test.mjs` **88/88 通过**（新增 strix 身份/双语展示/资源核对）。
  - canonical artifact `.marketplace-build/artifacts/strix-1.7.5.vettapkg`：121 entries，946,375 bytes，sha256 `f5dff921f260b9ba44bd794367ecf20c2b08ef923075b58b74484fc5748dbb77`。
- dev 安装与实测：
  - canonical artifact 解包到 `~/.youth-dev/plugins/strix/versions/1.7.5`，同步 `plugins-manifest.json`（`activeVersion=1.7.5`、8 个声明权限全部授予、en/zh locales、moduleFederation `strix`、agent 配置与 serviceProviders）与 `abilities.json`；重启 dev Electron 后服务自动安装到 `~/.youth-dev/plugin-services/strix/strix-bridge/runtime/versions/0.5.0/service-root/dist/service/main.mjs`。
  - 服务实测：`/api/health/ready` 返回 `{ready:true,version:"0.5.0"}`；`/api/state` 返回 `capabilities: {tools:40, skills:75, skillCategories:11, skillSource:"bundled"}`，环境 `mode:"host"`、`docker.ready:false`，`origin` 保持本机回环；MCP `initialize` / `tools/list` 返回 40 个工具（`strix_environment` … `strix_scope`）。
  - 团队与新鲜度：`strix_team_roster` 解析为“Strix 团队”及中文成员名（罗盘/探针/楔子/天平）；`strix_update_check` 显示服务产物与盖章一致、技能库来源 `2026-11-15`、本地镜像尚未拉取。
  - CORS 实测：`OPTIONS /api/tool`（Origin `http://127.0.0.1:3020`）返回 204 + ACAO + Allow-Headers `Content-Type, Authorization`；带 Origin 的 `/api/state` 返回 ACAO；外部 Origin `https://evil.example` 不返回 ACAO。
  - UI 实测：扩展中心 → 个人显示 Strix 卡片（版本 1.7.5、作者 Youth、Apache-2.0、上游仓库/文档链接与权限列表）；活动面板“标签页菜单 → Strix”打开 Strix 标签，启动页显示词标、模型 `glm-5.3-flash`、执行环境“自动 · 没有容器，跑在本机”、`工具面 40 个 · 已接到本会话`、`桥接就绪 · 工具在本机执行 · v1.7.5`、团队四名成员与免责声明；刷新环境后控制台 0 错误、无 `Failed to fetch`。
  - 截图存证（ignored）：`docs/assets-local/strix-tab-launch.png`。
- 环境限制与待人工验证：
  - 本机 Docker daemon 未运行（`docker=false`），只验证了 host 降级模式；容器沙箱、真实沙箱镜像拉取与授权目标渗透扫描未执行（需要 Docker 与明确授权的测试目标）。
  - 当前 dev 宿主创建/打开会话时报 `Sandbox is unavailable on win32 (probe_timeout)`（宿主 Windows 沙箱探测超时，与本插件无关），因此输入栏 Strix 胶囊在 conversation/project 场景的激活与“在面板里发消息 → 宿主对话执行”链路尚未在真实会话中复测；宿主在新会话场景（scenario=null）按 fail-closed 隐藏插件输入动作，符合宿主既有规则。
- 用户确认：待用户实测 strix 1.7.5 后更新；当前累计已验证 4/36 项（web-element-picker、dbx-pro、free-model-gateway、open-ai-canvas），第 5 项待确认。

### 6. video-downloader 2.7.6

- 结论：**已从 Astravia 源码导入并完成 Youth 品牌/协议/宿主适配；186 项单测、市场测试、canonical 打包与 dev 实测（含真实 Bilibili 1080P 下载）通过。**
- 路径：`abilities/plugins/video-downloader`
- 能力说明：面板式视频下载器。一个链接输入框 + 逐清晰度列表（封装格式、体积、是否需要 ffmpeg 合并）+ 可取消/重试的队列，引擎为随包分发的 `yt-dlp`（pinned `2026.08.19`），运行时按需取 `ffmpeg`；服务是 `host-node` 托管服务，Agent 侧通过 6 个 `video_*` MCP 工具驱动同一引擎。
- 导入与 Youth 品牌/协议转换：
  - 包名 `@astravia-marketplace/video-downloader(-service)` → `@vetta-marketplace/*`；`@astravia-org/*` → `@vetta-org/*`（plugin-sdk / plugin-vite / plugin-cli）；删除上游锁文件后重建 Youth 依赖锁（root 220 + service 54 包）。
  - 协议/环境：`ASTRAVIA_SERVICE_*` → `VETTA_SERVICE_*`；`ASTRAVIA_DOWNLOADS_DIR` → `VETTA_DOWNLOADS_DIR`（默认目录 `Downloads/Youth Video`）；`ASTRAVIA_YTDLP` / `ASTRAVIA_PYTHON` → `VETTA_YTDLP` / `VETTA_PYTHON`；注入页面的全局前缀 `__astravia*` → `__vetta*`；`.astraviapkg` → `.vettapkg`；数据目录回退 `.astravia` → `.youth`；`plugin.json` author 与目录条目 author 设为 `Youth`；`LICENSE` 版权行改为 Youth 并把 attribution 段落从上游误写的 `lux` 修正为实际的 `yt-dlp`（engine 本体不入包、保留其 MIT 归属）；`README.md` 中已不存在的 sidebar 工作台入口描述同步删除（代码只注册活动标签 + 输入动作）。
  - 目录：新增 `.vetta/marketplace.source.json` 条目 `video-downloader` 2.7.6、分类 Media、`minAppVersion 0.5.59`、双语详情与标签。
- 工程修复（Windows/宿主适配）：
  - `service/src/test/ytdlp.test.ts` 三处 POSIX/平台假设：cookie 文件 0600 / 目录 0700 / 引擎二进制 0755 的 mode 断言在 `win32` 跳过；`ytdlpReleasePath` 期望改为跟随 `ytdlpBinaryName()`（Windows 下是 `yt-dlp.exe`）。
  - `scripts/package-service.mjs` 打包压缩原本硬编码 `python3`，Windows 下 `spawnSync python3 ENOENT` 直接让 `npm run build` 失败；新增 `pythonExecutable()` 解析：优先 `VETTA_PYTHON`，再按平台尝试 `python` / `python3` / `py`，全部不可用时报可操作错误。
- 工程验证与打包：
  - `npm run check` 通过（root `tsc` + service `tsc`）；`npm test` **186/186 通过**（root 90 + service 96，修复后全绿）；`npm run build` 通过（Vite 构建内嵌 service zip payload，21 个运行期文件）。
  - 市场 `node scripts/marketplace.mjs check` 通过；`node --test tests/*.test.mjs` **89/89 通过**（含 video-downloader 身份/资源核对）。
  - canonical artifact `.marketplace-build/artifacts/video-downloader-2.7.6.vettapkg`：346,427 bytes，sha256 `9fd6cef77faea01755b763689cd0aca0ff2e5cba58c04465f0c59f6d9af72026`。
- dev 安装与实测（`~/.youth-dev`）：
  - artifact 解包到 `plugins/video-downloader/versions/2.7.6`，写入 `plugins-manifest.json`（11 项权限全部授予、en/zh locales、agent.mcpServers 指向服务 `/mcp`）与 `abilities.json`；重启 dev Electron 后激活日志 `runtime loaded 2.7.6`。
  - 服务自装自启：宿主按声明把内嵌 zip 解包到 `plugin-services/video-downloader/video-downloader/runtime/versions/2.7.0/service/`，进程监听 127.0.0.1；`/health` 返回 `{status:ok, ytdlp:{available:true, version:2026.08.19, source:bundled}, ffmpeg:{available:true, source:path}}`，下载目录 `C:\Users\22874\Downloads\Youth Video`；`/mcp` `initialize` + `tools/list` 返回 6 个工具（`video_probe/video_download/video_tasks/video_cancel/video_reveal/video_engine_status`）。
  - 能力中心：个人页出现「视频下载器」卡片，详情页显示 已启用 / 作者 Youth / 版本 2.7.6 / 权限配置，以及插件自绘的 ability-detail 状态槽——`下载引擎 yt-dlp 2026.08.19`、`ffmpeg N-120061-gcfd1f81e7d` 与“画面与声音分开的清晰度可以在保存前合并”，数据来自健康检查。
  - 会话流程（真实下载）：打开既有会话 → 活动面板「+」添加「视频下载器」标签 → 面板显示 就绪 + 下载/适配器/设置页签；先粘贴直链 MP4，适配器正确报“该链接暂不支持解析”并给出 Page Sniffer 兜底（iframe 被 target 拒绝属预期边界）；再粘贴 `b23.tv` Bilibili MV 链接，**解析出 15 个清晰度（1080P 66.6MB 需 ffmpeg 合并 / 三档音频 m4a）**；点「一键复刻」把解析结果发进宿主对话，Agent 经 MCP `video_resolve → video_download → video_tasks` 完成任务，队列显示「已保存 · BiliBili · 1080P · MP4 · 66.6 MB」，`Downloads/Youth Video/【官方 MV】Never Gonna Give You Up - Rick Astley.mp4`（75,234,071 bytes，音视频已合并）落盘，Agent 侧随后用 ffprobe 复核并整理了可复用步骤。
  - 截图存证（ignored）：`docs/assets-local/video-downloader-detail.png`、`docs/assets-local/video-downloader-panel-download.png`。
- 环境限制与待人工验证：
  - 直链 MP4 的 Page Sniffer 兜底依赖宿主 offscreen iframe 加载目标页，测试站点拒绝嵌帧时显示 `ERR_FAILED`，属宿主 capture 边界而非插件缺陷；受签名 API 保护的站点（如抖音）按设计报 `site_blocked`/`auth_required`，需要用户用 `cookieBrowser` 设置提供真实会话后才能下载，本次未验证登录态。
  - 输入栏胶囊（`open-downloads`）在本次使用的「项目工作区会话」里未出现在胶囊行（同屏的 计划/目标 模式胶囊也未出现，宿主在该形态下只保留 + 菜单入口）；活动标签与 Agent 工具链路已实测可用，胶囊点击行为留待用户在普通会话里复核。
  - 顺带发现（与本插件无关）：open-ai-canvas 的顶栏 header-action 以动态 `useAction` 注册，宿主把原始 `%name%` 写进了 `aria-label`（可见内容正常），属 canvas 侧 a11y 小问题，待 canvas 后续一并修。
- 用户确认：待用户实测 video-downloader 2.7.6 后更新；当前我方自验累计 6/36 项。

### 7. hanshuang-pojia 2.17.45（寒霜破甲）

- 结论：**已按用户明确要求导入，完成 Youth 品牌/协议转换、构建、1027/1027 单测、市场 119/119 测试、canonical 打包与 dev 实测。** 上游技能库（含完整逆向/授权测试手册）按原样保留；仅限已授权样本与合法安全研究使用。
- 路径：`abilities/plugins/hanshuang-pojia`（1,171 文件 / 14MB 源码，无托管服务）
- 能力说明：离线静态逆向体检工作台——识别 APK/AAB/IPA/DEX/ELF/PE/Mach-O 与压缩包，输出清单/权限/导出组件/原生加固/敏感信息/风险评分，并带 340 份随包文档与 31 个案件；活动面板标签 + 输入动作，Agent 侧 35 个工具。上游参考 `newliver666/apk-reverse`（MIT）等通用逆向资料。
- 导入与 Youth 品牌/协议转换：
  - 包名 `@astravia-marketplace/hanshuang-pojia` → `@vetta-marketplace/hanshuang-pojia`；`@astravia-org/*` → `@vetta-org/*`；`plugin.json` author → Youth；目录新增 `.vetta/marketplace.source.json` 条目（2.17.45、minAppVersion 0.5.60、分类与双语详情取自上游目录并去品牌化）。
  - 转换覆盖 164 个文件（`astravia`→`youth` 等），并同步重命名源码文件 `src/domain/inject/astravia-block.ts`→`youth-block.ts`、`src/tools/env/install-astravia.ts`→`install-youth.ts`（工具名 `install_astravia`→`install_youth`）；994 个文本文件 CRLF→LF。
  - 生成物同步：`node scripts/sync-icons.mjs`（按已装 `@iconify-json/solar` 1.2.18 重新生成 54 个图标）、`node scripts/sync-skill-library.mjs`（171 文件 / 2,479,685 bytes，sha256 `0bdf60af…`）、`sync-docs`（346 文档索引）、`sync:templates`；`verify:generated` 全项通过。
  - 测试适配：`tools.test.ts` 期望列表按排序规则把 `install_toolchain` 放在 `install_youth` 前；`skill-library.test.ts` 的字节数与清单摘要随品牌转换后的字节更新。
- 工程验证：`npm run check` 通过；`npm test` **1027/1027**（104 文件）；`npm run build` 通过；`verify:generated` 通过；市场 check 与 `node --test` **119/119** 通过；canonical artifact `hanshuang-pojia-2.17.45.vettapkg` 3,738,917 bytes，sha256 `03a05789e4a44ab7fabd3a5287e0a011a8363330bcb1bf48228977989965a29b`（366 runtime files）。
- dev 安装与实测：artifact 解包到 `plugins/hanshuang-pojia/versions/2.17.45` 并写入注册表/台账（17 项权限全部授予，17 个声明命令待用户在权限配置中逐项开启）；重启 dev Electron 后插件激活日志显示 `activity tab registered`；扩展中心个人页出现「Hanshuang Pojia / 寒霜破甲」卡片，详情抽屉显示 2.17.45、17 项权限、17 个可运行命令、来源与 Apache-2.0；截图存证 `docs/assets-local/hanshuang-detail.png`。
- 环境限制与待人工验证：本机未安装 radare2/jadx/apktool/frida 等外部工具链（插件按设计不捆绑，仅在已有这些命令时调用）；静态解析基础能力与 340 份随包文档可离线使用，真实样本的深度反汇编/脱壳/动态插桩需用户按需开启对应命令并准备工具链；所有逆向操作仅限已授权样本。
- 用户确认：待用户实测 hanshuang-pojia 2.17.45；当前 36 项已全部导入（35 项写入 dev + zread 待填 Key）。

### 8. mahua-writing-team 0.6.4

- 结论：**已导入并完成 Youth 品牌/协议适配；277/277 单测、市场 90/90 测试、canonical 打包与 dev 实测（卡片/双语详情/活动面板书架）通过。**
- 路径：`abilities/plugins/mahua-writing-team`
- 能力说明：多智能体小说工作室——架构师/写作/编辑/裁定四个 agent（`agent/agents/*.md`）+ `mahua-studio` 团队 + 长篇连续性技能 + 确定性进度引擎（章节/弧/卷状态机），面板开在活动标签，回合卡片接在会话流上；写作模型跟随宿主对话模型。
- 导入与 Youth 品牌/协议转换：包名 `@astravia-marketplace/*` → `@vetta-marketplace/*`；`@astravia-org/*` → `@vetta-org/*`（sdk/vite/cli）；`astravia-plugin` CLI 脚本名 → `vetta-plugin`；`plugin.json` author → Youth；目录新增 `.vetta/marketplace.source.json` 条目（0.6.4、分类 Efficiency、双语 name/description/tags、`minAppVersion 0.5.59`）。全文扫描无 Astravia 残留。
- 工程修复（Windows 适配）：
  - 上游源码 173 个文本文件带 CRLF；`manifest-guards` 对 `agent/skills/*/SKILL.md` 的 frontmatter 正则按 `^---\n` 匹配直接失败，风格语料回归（`ai-flavor-regression`）的段落切分依赖 `\n{2,}`，CRLF 下 `\r\n\r\n` 切不开段落导致 5 个用例误报。统一规范为 LF 后全部恢复——规则与阈值本身未改。
- 工程验证与打包：`npm run check`（tsc）通过；`npm test` **277/277**；`npm run build`（reference library 生成 + Vite）通过；市场 check 与 `node --test` **90/90**；canonical artifact `mahua-writing-team-0.6.4.vettapkg` sha256 `8acbe396a45ab4bed3ed964a213f1af7d96353f672a7b7315724904b93aef55e`（51 runtime files）。
- dev 安装与实测：artifact 解包写入 `plugins/mahua-writing-team/versions/0.6.4` 与注册表/台账；重启 dev Electron 后：扩展中心个人页出现「麻花小说网」卡片（插件 7）；详情抽屉显示双语 hero/工作台说明、凭证校验边界说明、对开源项目 `ainovel-cli` 的参考来源标注、0.6.4、14 项权限清单（含 Hook/系统提示词/回合卡片）；会话活动面板「可添加插件面板」出现「麻花小说网」，添加后标签打开**书架空态**（“书架还是空的。开一本新书，剩下的交给工作室。”），“本次会话 0 条事件” 计数正常。
  - 截图存证（ignored）：`docs/assets-local/mahua-detail.png`、`docs/assets-local/mahua-tab-bookshelf.png`。
- 环境限制与待人工验证：四 agent 真实开书→分章写作→编辑打分→裁定链路需要消耗宿主对话模型额度的长时间运行，本轮未启动整本书流程；留待用户在 dev 里以一本书稿实测（面板已就绪）。
- 用户确认：待用户实测 mahua 0.6.4 后更新；当前我方自验累计 7/36 项（第 7 项按内容边界暂缓，待决策）。

### 9–24. Photocraft 与 craft 家族（photocraft 0.0.37、designcraft 0.0.32、effectcraft 0.0.33、filmcraft 0.0.32、lightcraft 0.0.32、pdfcraft 0.0.33、vectorcraft 0.0.34、cadcraft 0.0.27、deckcraft 0.0.27、figcraft 0.0.28、gridcraft 0.0.29、wordcraft 0.0.29、texturecraft 0.0.28、materialcraft 0.0.28、craft-anything 0.0.30）

- 结论：**15 个同模板插件已全部导入、转换、构建、打包并写入 dev；扩展中心卡片/双语详情/活动面板标签池实测通过，编辑器深度操作留待用户实测。**
- 能力形态：每个插件把各自上游官方发布的 Web 编辑器（`payload/manifest.json` 钉住 release + commit + sha256，运行时下载校验后随包分发 `web/`）装进活动面板：photocraft 图层/蒙版/文字/PSD、designcraft 版面与对页、effectcraft 关键帧动效、filmcraft 时间线剪辑、lightcraft 照片库与 RAW、pdfcraft PDF 重排、vectorcraft 矢量、cadcraft 制图、deckcraft 幻灯、figcraft 界面原型、gridcraft 表格、wordcraft 文档、texturecraft 3D 贴图、materialcraft 程序化材质、craft-anything 拆解重建任意目标；上游归属与许可证保留在详情 links/payload manifest 中（MIT OR Apache-2.0）。
- 导入与转换：`@astravia/plugin-*` → `@vetta-marketplace/<slug>`；`@astravia-org/*` → `@vetta-org/*`；catalog 条目自上游镜像后把“inside Astravia”等品牌文案改写为 Youth、author 置 Youth、`source.path` 指向本仓路径；`minAppVersion` 统一 0.5.59。逐仓全文扫描无 Astravia 残留；CRLF→LF 统一（每仓 16–28 文件，避免上游 CRLF 触发与 mahua 同类的解析问题）。
- 工程修复（打包链）：
  - `scripts/stage-plugin-release.py` 的 `RUNTIME_DIRS` 增加 `web`：craft 插件的运行期本体就是上游站点目录，不随包分发则面板必然白屏。
  - 各插件先跑 `node scripts/build-craft-web.mjs`（下载上游 release 并核对 sha256 与上游 SHA256SUMS），`web/` 按 upstream 惯例保持不入库（各 `.gitignore` 增加 `dist/`、`web/`）。
- 工程验证：22 仓 `npm install`/`tsc check`/`vite build` 全部通过（craft 每仓 web 下载校验成功）；无测试脚本的不强造测试，模板行为由宿主加载与上游站点自身质量兜底。市场 check 通过，`node --test` **118/118**（含每个插件“包身份与双语展示资源与目录一致”的逐仓断言）。
- dev 实测：22 个 canonical artifact 全部写入 `~/.youth-dev`；重启 dev Electron 后扩展中心个人页“插件 29”，22 张新卡片与双语描述齐全；会话活动面板“可添加插件面板”列出全部 22 个标签。Photocraft 标签实际添加并激活（`aria-selected=true`，上游编辑器 WASM 启动中）；启动期 Electron 日志无任何 craft 相关 error。
  - 已知噪音（非本批引入的 bug）：gitlab-workbench 激活后会探测 `glab`/`git`，命令未授权时每次都发“命令已禁用”toast，节奏偏吵，记入 gitlab 条目待后续降噪。
- 环境限制与待人工验证：craft 编辑器均为重型 WASM 应用，自动验证止步于“标签可添加、可激活、启动无错”；图层编辑、渲染导出等真实操作请用户在 dev 里逐个点开确认。

### 10. excalidraw 0.2.6

- 结论：**已导入、转换、构建、打包并写入 dev；卡片/详情/标签池实测通过。**
- 形态：官方 Excalidraw 手绘白板运行在活动面板，9 项权限（fs/storage/agent.tools 等），无服务进程。转换同上（包名、SDK 前缀、author、catalog 镜像），构建通过。
- 环境限制：画布交互（拖拽、连线、导出 PNG）留待用户实测。

### 25. boardmix 0.1.1

- 结论：**已导入并验证。** Boardmix 官方白板嵌入侧板，登录态在 Boardmix 侧；`npm test` **95/95**，构建/打包/市场测试通过，dev 卡片与标签池实测通过。需要用户登录 Boardmix 后才能画，自动化未做登录。

### 26. magpie 0.4.5

- 结论：**已导入并验证。** 把本机 magpie 网关接进 Youth（读模型目录、发布为 Youth 模型）；`npm test` **147 通过 / 4 跳过**（跳过项为需要本机 magpie 进程的集成用例），其余全链路通过；dev 卡片实测通过。本机未运行 magpie，连接后的模型同步留待用户实测。

- 详情页工作台入口（0.4.5）：注册 `magpie-workbench-entry`，点击打开 `#/workspace/magpie/gateway`；中英文实测通过。

### 27. todesk 0.4.21

- 结论：**已导入并验证。** ToDesk 设备码远程连接面板；`npm test` **100/100**，全链路通过；dev 卡片实测通过（面板显示“ToDesk 远程控制”）。真实远控需要第二台设备与 ToDesk 网络，未自动验证。

- 详情页工作台入口（0.4.21）：注册 `todesk-workbench-entry`，点击打开 `#/workspace/todesk/console`；中英文实测通过。

### 28. logocreator 0.18.1

- 结论：**已导入并验证；对上游文案与测试路径做了两处修正。**
  - `detail.json`/`detail.zh.json` 的 showcase 演示对话超出该插件自带的 `showcase-fit` 预算（EN 回复宽度 442.86 > 298、双语长度差 43 ≥ 24）：按测试定义的约束把两条助手回复与英文提问改短，修正后 **289/289** 通过。
  - `src/test/manifest.test.ts` 读 `.youth/marketplace.source.json`（品牌转换把上游 `.astravia` 改成了 `.youth`），本仓目录是 `.vetta`，已改为 `.vetta/marketplace.source.json`。
- dev 卡片实测通过。矢量引擎离线可用；AI 生图线需要宿主模型，未自动验证。

### 29. gitlab-workbench 0.28.3

- 结论：**已导入并验证。** 跨 GitLab 实例的 MR 工作台；`npm test` **214/214**，全链路通过；dev 卡片与标签池实测通过。
- 已知问题：激活即探测 `glab`/`git`，命令权限未授予时连续弹“命令已禁用”toast（见第 9–24 节噪音说明），建议后续在插件内静默降级——属上游行为，未在本轮改动。
- 连接真实 GitLab 实例需要用户令牌，未自动验证。

- 详情页工作台入口（0.28.3）：注册 `gitlab-workbench-workbench-entry`，点击打开 `#/workspace/gitlab-workbench/gitlab`；中英文实测通过；同时新增 `ui.slot.ability-detail` 权限并通过 214/214 单测。

### 30. viral-topic-distill 0.2.84

- 结论：**已导入并验证；为对齐宿主 SDK 做了一处权限降级。**
  - `plugin.json` 声明了 `shell.open-external-app`（宿主 2.30.0 新权限）：npm 上的 `@vetta-org/plugin-sdk@0.3.28` manifest schema 尚未包含它，`vite build` 直接校验失败。宿主仓库内 SDK 已支持、但市场仓无法引用工作区版本，故 manifest 暂不声明该权限，`plugin-deps.ts` 改为运行期可选探测（`ctxShell`/`permissionGranted` 辅助函数），缺权限时“用外部 App 打开素材”功能自动退化，不影响其余 19 项权限。`npm run check`/`npm test` **160/160**/`build` 全部恢复通过。
  - 另：上游源码 127 个 CRLF 文件统一 LF，修复 frontmatter/正文解析类误报。
- dev 卡片实测通过。选题抓取需要平台网络与模型额度，未自动验证。

### 31–35. Skill 五件（tailored-resume-generator 1.0.4、codebase-migration-refactor 1.0.8、kali-linux 0.1.6、qiushi-skill 2.5.5、mattpocock-skills 1.1.1）

- 结论：**全部导入、转换、登记目录并写入 dev 技能清单。**
- 转换：包内 Astravia 残留清零（brand 扫描通过）；catalog 新增 5 条 skill 条目（名称/双语描述/分类取自上游并去品牌化，author Youth）。dev 侧解包到 `~/.youth-dev/skills/<slug>` 并写 `skills-manifest.json` + `abilities.json`（`skill:<slug>`）。
- kali-linux（安全）说明：该技能是官方 Kali Linux 运行时的按需供给器（Windows 走 WSL2 发行版、macOS/Linux 走 kalilinux/kali-rolling 容器），自带 16 个场景手册与 270 条工具参考，明确“范围与破坏性操作由对话与用户决定、全部命令进审计日志”。保留导入；使用时仍应只针对已授权目标。
- 验证口径：skill 无可运行单测；验证 = frontmatter/路由结构完整（上游自带 README 与 references 相互引用在目录测试里核对）、市场 118/118、dev 技能清单落位。重启 dev Electron 后，扩展中心个人页「技能」计数 30，五个新技能（Resume Tailoring / Codebase Migration and Refactoring / Kali Linux / Qiushi Methodology / Matt Pocock Engineering Workflows）全部可见（截图 `docs/assets-local/dev-personal-abilities.png`）；触发效果需在真实会话里由用户试用（例如让 Agent 用 tailored-resume-generator 改一份简历）。
- 双语标题与简介（2026-12-26）：五份技能的 `ability.json` 补齐英文规范名与 `detail.i18n.zh`（简历定制、代码库迁移与重构、Kali Linux、求是方法论、Pocock 工程流）及中文简介；mattpocock 详情/技能库同步 39→38；版本各升一个 patch（1.0.4 / 1.0.8 / 0.1.6 / 2.5.5 / 1.1.1）以满足市场同版本技能不重发规则。宿主 `withLocalAbilityPresentation` 对已安装技能读取包内 `detail.i18n[locale]` 覆盖标题与简介（仅取当前语言译文，缺失则保留原条目显示名，避免 docx/xlsx/pdf 等 slug 级名称被覆盖），`useAbilitiesModel` 传入 `i18n.language`；中文模式实测显示「简历定制 / 代码库迁移与重构 / 求是方法论 / Kali Linux / Pocock 工程流」及中文简介，英文模式显示英文标题与简介。回归测试见 `local-ability-presentation.test.ts`。

### 36. zread 1.0.2（MCP）

- 结论：**已导入并登记目录；连接验证被凭据阻塞。**
- 形态：远程 HTTP MCP（`https://api.z.ai/api/mcp/zread/mcp`），单一必需参数 `Authorization`（`Bearer {value}`，secret 标记，helpUrl 指向 Z.ai 控制台），`browserAuth:false`。目录条目 type=mcp、分类 Development、author Youth；`node scripts/marketplace.mjs check` 与市场测试通过。
- 未做真实连接：需要用户的 Z.ai API Key（GLM Coding Plan），自动化不得读取或代填凭据；用户在“扩展中心 → MCP → Zread”里粘贴 Key 后即可让 Agent 查询任意公开 GitHub 仓库。


## 能力详情工作台入口与技能双语展示（2026-12-26，市场仓库 + 主仓库）

### 左侧菜单插件的能力详情「打开工作台」入口

为所有注册 `ui.slot.workspace-view` 的插件统一在能力详情页补充入口（`ui.slot.ability-detail`，卡片标题/说明/按钮由插件 `locales/en.json` / `locales/zh.json` 提供，跟随宿主语言；未安装或停用时按钮禁用）。入口与左侧菜单的 workspace-view 指向同一页面，用户从扩展中心详情可直接跳转，无需记住左侧入口名称。共更新 9 个插件并分别升 patch 版本、打包 canonical artifact 写入 dev：

| 插件 | 新版本 | 详情入口 id | 打开的工作区路由 |
| --- | --- | --- | --- |
| magpie | 0.4.5 | magpie-workbench-entry | `#/workspace/magpie/gateway` |
| todesk | 0.4.21 | todesk-workbench-entry | `#/workspace/todesk/console` |
| free-model-gateway | 0.0.15 | free-model-gateway-workbench-entry | `#/workspace/free-model-gateway/gateway` |
| gitlab-workbench | 0.28.3 | gitlab-workbench-workbench-entry | `#/workspace/gitlab-workbench/gitlab` |
| shimo-reader | 1.0.31 | shimo-reader-workbench-entry | `#/workspace/shimo-reader/reader` |
| gh-workbench | 0.3.2 | gh-workbench-workbench-entry | `#/workspace/gh-workbench/workbench` |
| ppt-toolbox | 0.4.13 | ppt-toolbox-workbench-entry | `#/workspace/ppt-toolbox/deckboard` |
| hongguo-player | 0.1.6 | hongguo-player-workbench-entry | `#/workspace/hongguo-player/console` |
| vetta-memory | 0.1.6 | vetta-memory-workbench-entry | `#/workspace/vetta-memory/memory` |

- 实现：每个插件新增 `src/ability-entry.tsx`，由 `activate` 注册 detail slot（`shimo` 的 bundle member 版本、`package.json`/`package-lock.json` 同步到 1.0.31；`hongguo-player` 模块级保存 disposable 并在 `deactivate` 释放；`gh/gitlab/vetta-memory/ppt` 在现有 disposables 中条件注册）。
- 验证：9 个插件 `tsc`、单元测试（magpie 147+4 skipped、todesk 100、free-model-gateway 44、gitlab 214、shimo 42、gh 83、ppt 51、hongguo 25、vetta-memory 58）与构建全部通过；市场 `check` 通过，`node --test tests/*.test.mjs` 119/119；canonical artifact 全部重打包并写入 dev。重启 dev Electron 后，扩展中心详情页逐个点击入口：中英文各 9/9 均显示正确标签且跳转到对应工作区路由；截图存证（ignored）`docs/assets-local/ability-workbench-entry-zh.png`。

### 已安装技能名称/简介跟随宿主语言

- 问题：新导入的 5 个技能在中文界面显示中文简介但标题为英文；本地技能名称来自 `skills-manifest.json` 的单语言 alias，不随宿主语言切换。
- 修复：五个技能包 `ability.json` 补齐英文规范名 + 中文 `detail.i18n.zh` 名称/简介，并同步 `SKILL.md`、目录与 dev 包版本（patch 升级，保证市场发布能识别变更）；宿主 `withLocalAbilityPresentation` 以 `detail.i18n[locale]` 覆盖已安装技能的 title/description，未命中译文时保持原显示名；`useAbilitiesModel` 依赖 `i18n.language`。
- 验证：宿主 `check:quick`、`test:impact`（37 文件 264 测试）通过；桌面 `tsc --noEmit` 无本次相关错误（仅历史 release/win-unpacked 预存报错）；dev 切换中文实测个人页显示「简历定制 / 代码库迁移与重构 / 求是方法论 / Kali Linux / Pocock 工程流」与中文简介，切回英文显示英文名/简介；截图 `docs/assets-local/skills-localized-zh.png`。


## 上游版本核查与更新（2026-12-26）

完整清单见 [`docs/astravia-upstream-inventory.md`](astravia-upstream-inventory.md)：逐项列出 36 项的底层开源产品/仓库、原 pin、上游最新版本与处理结果。本轮更新了 15 个插件（craft 14 个、excalidraw、video-downloader 含 yt-dlp 2026.12.12 与旧引擎替换缺陷修复）、1 个 skill（mattpocock-skills → v1.3.2 / 1.1.0）；vectorcraft 因上游 0.27.0 的 223MB wasm 超出 50MB 包上限保持 0.20.0；strix/mahua/viral-topic-distill 因是重实现或未记录上游 pin 列为人工评估；其余（free-model-gateway、open-ai-canvas、dbx engine、qiushi、kali-pentest、ffmpeg-static 等）已与上游一致或属专有/自研。


## 宿主注册问题修复（2026-12-26，主仓库）

- **插件动作动态文案未解析 i18n**：`PluginActionProbes` 对 `useAction()` 返回的 title/label/disabledReason/tooltip/menu/popover 标题统一走 `usePluginTextResolver`，`normalizePluginAction` 增加文案解析器并在截断前解析；顶栏 open-ai-canvas 按钮 aria-label 由 `%name%` 恢复为本地化名称（实测「Yingce」）。
- **未授权命令通知刷屏**：`createCommandApi` 对同一插件的「命令已禁用」通知加 60 秒冷却（`shouldNotifyCommandDisabled`）并使用 toast key 去重；文案改为「命令尚未授权」，不再误称用户已关闭；实测启动时 Magpie/ToDesk 各只弹一次。
- **「前往设置」跳错位置**：按钮改为「前往权限配置 / Open permission settings」，跳转 `/abilities?detail=plugin:<id>&permissions=true`；能力页支持 `permissions` 深链，`AbilityDetailView` 可直接打开该插件的「权限配置」舞台，关闭舞台时清理 URL 参数。新增回归测试覆盖解析、深链与通知节流。
