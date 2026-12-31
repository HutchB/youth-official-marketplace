# Marketplace 插件 SDK/构建工具基线审计

生成时间：2026-12-31T14:05:06.829Z

范围：`abilities/plugins/*` 共 50 支；本轮已升级并排除 20 支（cadcraft, craft-anything, designcraft, effectcraft, excalidraw, figcraft, filmcraft, gridcraft, lightcraft, mahua-writing-team, materialcraft, open-ai-canvas, pdfcraft, photocraft, ppt-toolbox, strix, texturecraft, vectorcraft, viral-topic-distill, wordcraft）；待审计/升级 30 支（含 hongguo-player 只审计）。

目标基线（npm 最新）：`@vetta-org/plugin-sdk ^0.3.33`、`@vetta-org/plugin-cli ^0.1.14`、`@vetta-org/plugin-vite ^0.2.8`、已声明 `@vetta-org/ui` 升 `^0.1.9`；`@vetta-org/theme-ui` 不自动跨 minor/major；`hongguo-player` 的 vendored SDK 不改。

## 待处理插件当前状态

| 插件 | ability/plugin/package 版本 | pluginApiVersion | sdk 范围 (lock) | cli 范围 (lock) | vite 范围 (lock) | ui 范围 (lock) | theme-ui 范围 (lock) | 关键 scripts |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| boardmix | 0.1.1/0.1.1/0.1.1 | ^2.0.0 | ^0.3.13 (0.3.28) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | - | - | build=vite build; check=tsc --noEmit; test=node node_modules/vitest/vitest.mjs run |
| build-apple-apps | 0.3.4/0.3.4/0.3.4 | ^2.0.0 | ^0.3.14 (0.3.14) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | - | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| cli-proxy-api | 1.11.4/1.11.4/1.11.4 | ^2.4.0 | ^0.3.14 (0.3.14) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | - | - | build=vite build; check=tsc --noEmit; test=node node_modules/vitest/vitest.mjs run |
| dbx-observatory | 0.2.0/0.2.0/0.2.0 | ^2.23.0 | ^0.3.29 (0.3.29) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | ^0.1.7 (0.1.7) | ^0.8.0 (0.8.0) | build=vite build; build:service=npm --prefix service ci --ignore-scripts && node scripts/build-service.mjs; check=tsc --noEmit; test=vitest run && npm --prefix service test; test:service=npm --prefix service test; validate=vetta-plugin validate |
| dbx-pro | 0.4.104/0.4.104/0.4.104 | ^2.0.0 | ^0.3.13 (0.3.27) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | - | - | build=vite build; build:engine=node --experimental-strip-types scripts/build-engine.ts --write; test=node --import ./src/test/support/dom-setup.ts --experimental-strip-types --test 'src/test/**/*.test.ts' 'server/test/**/*.test.ts'; check=tsc --noEmit |
| docker-console | 0.1.0/0.1.0/0.1.0 | ^2.23.0 | ^0.3.29 (0.3.29) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | ^0.1.7 (0.1.7) | ^0.8.0 (0.8.0) | build=vite build; check=tsc --noEmit; test=vitest run |
| ego | 0.1.2/0.1.2/0.1.2 | ^2.4.0 | ^0.3.14 (0.3.14) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | - | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| feishu | 1.0.10/1.0.10/1.0.10 | ^2.0.0 | ^0.3.14 (0.3.14) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | ^0.1.1 (0.1.1) | - | build=vite build |
| free-model-gateway | 0.0.15/0.0.15/0.0.15 | ^2.0.0 | ^0.3.13 (0.3.28) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | ^0.1.0 (0.1.6) | - | build=vite build; check=tsc --noEmit; test=vitest run |
| generation-speed | 0.3.28/0.3.28/0.3.28 | ^2.12.0 | ^0.3.17 (0.3.17) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | ^0.1.2 (0.1.2) | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| gh-workbench | 0.3.2/0.3.2/0.3.2 | ^2.4.0 | ^0.3.19 (0.3.19) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | ^0.1.2 (0.1.2) | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| gitlab-workbench | 0.28.3/0.28.3/0.28.3 | ^2.11.0 | ^0.3.13 (0.3.28) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | ^0.1.0 (0.1.6) | - | build=vite build; check=tsc --noEmit; test=node node_modules/vitest/vitest.mjs run |
| google-drive | 0.1.0/0.1.0/0.1.0 | ^2.23.0 | ^0.3.29 (0.3.29) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | ^0.1.7 (0.1.7) | ^0.8.0 (0.8.0) | build=vite build; check=tsc --noEmit; test=vitest run |
| hanshuang-pojia | 2.17.45/2.17.45/2.17.45 | ^2.0.0 | ^0.3.13 (0.3.28) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | - | - | check=tsc --noEmit; test=vitest run; build=vite build |
| hongguo-player | 0.1.6/0.1.6/0.1.6 | ^2.11.0 | file:./vendor/vetta-org-plugin-sdk-0.4.0.tgz (0.4.0) | - | ^0.2.4 (0.2.4) | - | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| logocreator | 0.18.2/0.18.2/0.18.2 | ^2.4.0 | ^0.3.13 (0.3.28) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | - | - | check=tsc --noEmit; build=tsc --noEmit && vite build; test=vitest run |
| magpie | 0.4.5/0.4.5/0.4.5 | ^2.0.0 | ^0.3.13 (0.3.28) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | ^0.1.0 (0.1.6) | - | build=vite build; check=tsc --noEmit; test=vitest run |
| rea | 1.0.1/1.0.1/1.0.1 | ^2.4.0 | ^0.3.14 (0.3.14) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | - | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| seo-geo-observatory | 0.1.2/0.1.2/0.1.2 | ^2.23.0 | ^0.3.29 (0.3.29) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | ^0.1.2 (0.1.7) | ^0.3.0 (0.3.1) | build=vite build; check=tsc --noEmit; validate=vetta-plugin validate; test=vitest run |
| side-chat | 0.2.3/0.2.3/0.2.3 | ^2.11.0 | ^0.3.19 (0.3.21) | ^0.1.7 (0.1.8) | ^0.2.4 (0.2.4) | ^0.1.2 (0.1.4) | ^0.3.0 (0.3.0) | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| todesk | 0.4.21/0.4.21/0.4.21 | ^2.4.0 | ^0.3.13 (0.3.28) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | - | - | build=vite build; check=tsc --noEmit; test=vitest run |
| vetta-billion-context | 0.2.10/0.2.10/0.2.10 | ^2.19.0 | ^0.3.24 (0.3.24) | ^0.1.7 (0.1.10) | ^0.2.4 (0.2.4) | - | - | build=vite build; build:service=node scripts/build-service.mjs; check=tsc --noEmit; test=node node_modules/vitest/vitest.mjs run |
| vetta-generative-ui | 0.2.5/0.2.5/0.2.5 | ^2.0.0 | ^0.3.14 (0.3.14) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | ^0.1.1 (0.1.1) | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| vetta-mail | 0.1.0/0.1.0/0.1.0 | ^2.23.0 | ^0.3.29 (0.3.29) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | ^0.1.7 (0.1.7) | ^0.8.0 (0.8.0) | build=vite build; build:service=npm --prefix service ci --ignore-scripts && node scripts/build-service.mjs; check=tsc --noEmit; test=vitest run; test:service=npm --prefix service test |
| vetta-memory | 0.1.6/0.1.6/0.1.6 | ^2.0.0 | ^0.3.14 (0.3.14) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | ^0.1.1 (0.1.1) | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| vetta-theme-pack | 1.6.0/1.6.0/1.6.0 | ^2.25.0 | ^0.3.30 (0.3.30) | ^0.1.13 (0.1.13) | ^0.2.6 (0.2.6) | - | - | build=vetta-plugin validate; check=vetta-plugin validate; validate=vetta-plugin validate |
| video-downloader | 2.7.8/2.7.8/2.7.8 | ^2.0.0 | ^0.3.13 (0.3.28) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | - | - | build=vite build; check=tsc --noEmit && npm --prefix service run check; test=node node_modules/vitest/vitest.mjs run && npm --prefix service test; pretest=npm --prefix service ci --ignore-scripts |
| web-access | 1.3.0/1.3.0/1.3.0 | ^2.4.0 | ^0.3.14 (0.3.14) | ^0.1.7 (0.1.7) | ^0.2.4 (0.2.4) | ^0.1.1 (0.1.1) | ^0.1.2 (0.1.2) | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |
| web-element-picker | 0.3.16/0.3.16/0.3.16 | ^2.0.0 | ^0.3.13 (0.3.27) | ^0.1.7 (0.1.12) | ^0.2.4 (0.2.5) | - | - | build:kernel=bun scripts/build-kernel.mjs; build=bun run build:kernel && vite build; check=tsc --noEmit |
| yongsi-mes | 0.3.0/0.3.0/0.3.0 | ^2.0.0 | ^0.3.24 (0.3.24) | ^0.1.7 (0.1.11) | ^0.2.4 (0.2.5) | - | - | build=vite build; check=tsc --noEmit; test=vitest run; validate=vetta-plugin validate |

## Lockfile 与 registry

- **boardmix**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **build-apple-apps**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **cli-proxy-api**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **dbx-observatory**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=0.3.0
- **dbx-pro**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **docker-console**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=0.3.0
- **ego**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **feishu**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **free-model-gateway**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **generation-speed**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **gh-workbench**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **gitlab-workbench**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **google-drive**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=0.3.0
- **hanshuang-pojia**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **hongguo-player**: lockfileVersion=3, resolved hosts=registry.npmjs.org, , theme-sdk=-
- **logocreator**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **magpie**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **rea**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **seo-geo-observatory**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=0.3.0
- **side-chat**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=0.3.0
- **todesk**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **vetta-billion-context**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **vetta-generative-ui**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **vetta-mail**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=0.3.0
- **vetta-memory**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **vetta-theme-pack**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **video-downloader**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **web-access**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=0.1.0
- **web-element-picker**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-
- **yongsi-mes**: lockfileVersion=3, resolved hosts=registry.npmjs.org, theme-sdk=-

---

# 升级与验证结果

更新时间：2026-12-31T14:28:21Z（工作区现场）

## 范围核实

- 现场实际盘点 `abilities/plugins/*` 共 **50** 支。
- 本轮已升级并排除 **20** 支：craft 家族 14 支（cadcraft、craft-anything、designcraft、effectcraft、figcraft、filmcraft、gridcraft、lightcraft、materialcraft、pdfcraft、photocraft、texturecraft、vectorcraft、wordcraft）、excalidraw、open-ai-canvas、strix、mahua-writing-team、viral-topic-distill、ppt-toolbox。
- 剩余 **30** 支：按任务清单 **29 支已升级**，`hongguo-player` 只审计；任务文字写“31 支”，现场逐目录核对后无其他落后且未升级的插件，50 支已全部归类（20+29+1）。
- 29 支统一改 `devDependencies`：
  - `@vetta-org/plugin-sdk`: `^0.3.33`（原 ^0.3.13/^0.3.14/^0.3.17/^0.3.19/^0.3.24/^0.3.29/^0.3.30）
  - `@vetta-org/plugin-cli`: `^0.1.14`（原 ^0.1.7/^0.1.13）
  - `@vetta-org/plugin-vite`: `^0.2.8`（原 ^0.2.4/^0.2.6）
  - 已声明 `@vetta-org/ui` 的 15 支：`^0.1.9`（原 ^0.1.0/^0.1.1/^0.1.2/^0.1.7）
  - `@vetta-org/theme-ui` 保持原范围（见下文例外与风险）
- 未改 `ability.json`、`plugin.json`、`package.json` version 字段、`.vetta/marketplace.source.json`、README、UI/文案/业务逻辑；未执行任何 git commit/push/add。

## 逐插件验证结果

所有 29 支均：`npm install --ignore-scripts --no-audit --no-fund` rc=0；`npm ci --ignore-scripts --no-audit --no-fund` 干净重装 rc=0（85–444 packages）；lock 中 `@vetta-org` 版本与 package.json/lock root 一致；全部 resolved 指向 `registry.npmjs.org`。

| 插件 | lock 实际（sdk / cli / vite / ui） | check | build | test（实际运行） | 备注 |
| --- | --- | --- | --- | --- | --- |
| boardmix | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 13 files / 95 tests | - |
| build-apple-apps | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 8 files / 57 tests | capability-sdk 0.1.3→0.2.5（SDK 传递） |
| cli-proxy-api | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 12 files / 99 tests | capability-sdk 0.1.3→0.2.5（SDK 传递） |
| dbx-observatory | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 根 2 files / 37 tests + service 3 files / 26 tests | theme-ui 保持 ^0.8.0 |
| dbx-pro | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 显式 85 个测试文件：983 passed / 0 failed；engine E2E 单文件重试 11/11 | `npm test` 在 Windows cmd 因单引号 glob 未展开仅运行 0 tests（既有脚本问题，未改）；首次全量 run 的 after 钩子 rmSync 临时目录 EPERM 抖动，重跑通过 |
| docker-console | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 9 files / 238 tests | theme-ui 保持 ^0.8.0 |
| ego | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 1 file / 4 tests | capability-sdk 0.1.3→0.2.5（SDK 传递） |
| feishu | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | -（无 check 脚本） | ✓ vite build | -（无 test 脚本） | - |
| free-model-gateway | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 3 files / 44 tests | - |
| generation-speed | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 9 files / 70 tests | capability-sdk 0.1.3→0.2.5（SDK 传递） |
| gh-workbench | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 7 files / 83 tests | capability-sdk 0.1.3→0.2.5（SDK 传递） |
| gitlab-workbench | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 29 files / 214 tests | - |
| google-drive | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 2 files / 34 tests | theme-ui 保持 ^0.8.0 |
| hanshuang-pojia | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 104 files / 1027 tests | - |
| logocreator | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc（修复后） | ✓ tsc + vite build | ✓ 40 files / 290 tests | 新 SDK 类型要求导致测试 mock 缺字段，仅补测试类型，见下节 |
| magpie | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 147 passed / 4 skipped（`test/live-gateway.test.ts` 1 file 4 tests skipped） | - |
| rea | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 6 files / 31 tests | lock 额外清理旧 optional peer 残留（react 19.1.1、jiti、lightningcss*、detect-libc，均 peer/optional 且未在 package.json 声明）；无行为影响 |
| seo-geo-observatory | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 8 files / 35 tests | theme-ui 保持 ^0.3.0（lock 0.3.1） |
| side-chat | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 3 files / 19 tests | theme-ui 保持 ^0.3.0（lock 0.3.0） |
| todesk | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 11 files / 100 tests | - |
| vetta-billion-context | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 7 files / 53 tests | - |
| vetta-generative-ui | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 4 files / 38 tests | capability-sdk 0.1.3→0.2.5（SDK 传递） |
| vetta-mail | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 3 files / 33 tests | theme-ui 保持 ^0.8.0；`test` 仅跑根 vitest，service 测试为独立脚本未在此命令内 |
| vetta-memory | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 6 files / 58 tests | capability-sdk 0.1.3→0.2.5（SDK 传递） |
| vetta-theme-pack | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ vetta-plugin validate | ✓ vetta-plugin validate | -（无 test 脚本） | - |
| video-downloader | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc + service check | ✓ vite build | ✓ 根 14 files / 90 tests + service 7 files / 97 tests | pretest `npm --prefix service ci --ignore-scripts` 通过 |
| web-access | 0.3.33 / 0.1.14 / 0.2.8 / 0.1.9 | ✓ tsc | ✓ vite build | ✓ 8 files / 72 tests | theme-ui 保持 ^0.1.2 |
| web-element-picker | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ bun build:kernel + vite build | -（无 test 脚本） | - |
| yongsi-mes | 0.3.33 / 0.1.14 / 0.2.8 / - | ✓ tsc | ✓ vite build | ✓ 11 files / 109 tests | - |
| hongguo-player（只审计） | vendored 0.4.0 / - / 0.2.4 / - | ✓ tsc | ✓ vite build | ✓ 4 files / 25 tests | 未改任何文件；`npm ci --dry-run` up to date |

汇总：**成功升级 29 支，失败/回退 0 支，阻塞 0 支；只审计 1 支（hongguo-player）**。

## 新 SDK 类型变化导致的最小修复（仅 logocreator）

`@vetta-org/plugin-sdk` 从旧版升到 `0.3.33` 后，`npm run check` 在 `logocreator` 的测试类型上失败（`tsc` 在 10 个测试文件报错，业务源码无报错）：

1. `PluginStorageApi` 新增必填成员 `onDidChange(listener): Disposable`；旧测试中的内存 storage mock 未实现。
2. `PluginHostBridge` 新增必填组件 `Conversation`、`ConversationMessages`、`ConversationComposer`；旧 `__setPluginHostBridge` mock 未提供。

确认生产代码（`src/` 排除 `test/`）未使用 `storage.onDidChange` 或这三个组件，因此只做**测试 double 的最小类型补齐**，不改变任何行为：
- 5 个 storage mock（`src/test/history-delete.test.ts`、`history-hydration.test.ts`、`history-store.test.ts`、`canvas-notes.test.ts`、`notes-handoff.test.ts`）增加 `onDidChange: () => ({ dispose: () => undefined })`。
- 5 个 host bridge mock（`src/test/canvas-notes-ui.test.tsx`、`image-card.test.tsx`、`panel-mount.test.tsx`、`panel-reveal.test.tsx`、`panel-image-path.test.tsx`）增加 `Conversation: () => null`、`ConversationMessages: () => null`、`ConversationComposer: () => null`。

修复后：`npm run check` ✓、`npm run build` ✓、`npm test` 40 files / 290 tests 全通过。无回退。

## 改动文件清单（本次任务全部改动）


每个已升级插件仅改 `package.json`（仅 `devDependencies` 范围行）与对应 `package-lock.json`：

- `abilities/plugins/boardmix/package.json`、`abilities/plugins/boardmix/package-lock.json`
- `abilities/plugins/build-apple-apps/package.json`、`abilities/plugins/build-apple-apps/package-lock.json`
- `abilities/plugins/cli-proxy-api/package.json`、`abilities/plugins/cli-proxy-api/package-lock.json`
- `abilities/plugins/dbx-observatory/package.json`、`abilities/plugins/dbx-observatory/package-lock.json`
- `abilities/plugins/dbx-pro/package.json`、`abilities/plugins/dbx-pro/package-lock.json`
- `abilities/plugins/docker-console/package.json`、`abilities/plugins/docker-console/package-lock.json`
- `abilities/plugins/ego/package.json`、`abilities/plugins/ego/package-lock.json`
- `abilities/plugins/feishu/package.json`、`abilities/plugins/feishu/package-lock.json`
- `abilities/plugins/free-model-gateway/package.json`、`abilities/plugins/free-model-gateway/package-lock.json`
- `abilities/plugins/generation-speed/package.json`、`abilities/plugins/generation-speed/package-lock.json`
- `abilities/plugins/gh-workbench/package.json`、`abilities/plugins/gh-workbench/package-lock.json`
- `abilities/plugins/gitlab-workbench/package.json`、`abilities/plugins/gitlab-workbench/package-lock.json`
- `abilities/plugins/google-drive/package.json`、`abilities/plugins/google-drive/package-lock.json`
- `abilities/plugins/hanshuang-pojia/package.json`、`abilities/plugins/hanshuang-pojia/package-lock.json`
- `abilities/plugins/logocreator/package.json`、`abilities/plugins/logocreator/package-lock.json`
- `abilities/plugins/magpie/package.json`、`abilities/plugins/magpie/package-lock.json`
- `abilities/plugins/rea/package.json`、`abilities/plugins/rea/package-lock.json`
- `abilities/plugins/seo-geo-observatory/package.json`、`abilities/plugins/seo-geo-observatory/package-lock.json`
- `abilities/plugins/side-chat/package.json`、`abilities/plugins/side-chat/package-lock.json`
- `abilities/plugins/todesk/package.json`、`abilities/plugins/todesk/package-lock.json`
- `abilities/plugins/vetta-billion-context/package.json`、`abilities/plugins/vetta-billion-context/package-lock.json`
- `abilities/plugins/vetta-generative-ui/package.json`、`abilities/plugins/vetta-generative-ui/package-lock.json`
- `abilities/plugins/vetta-mail/package.json`、`abilities/plugins/vetta-mail/package-lock.json`
- `abilities/plugins/vetta-memory/package.json`、`abilities/plugins/vetta-memory/package-lock.json`
- `abilities/plugins/vetta-theme-pack/package.json`、`abilities/plugins/vetta-theme-pack/package-lock.json`
- `abilities/plugins/video-downloader/package.json`、`abilities/plugins/video-downloader/package-lock.json`
- `abilities/plugins/web-access/package.json`、`abilities/plugins/web-access/package-lock.json`
- `abilities/plugins/web-element-picker/package.json`、`abilities/plugins/web-element-picker/package-lock.json`
- `abilities/plugins/yongsi-mes/package.json`、`abilities/plugins/yongsi-mes/package-lock.json`

额外的最小类型修复（仅 logocreator 测试，10 个文件）：

- `abilities/plugins/logocreator/src/test/canvas-notes-ui.test.tsx`
- `abilities/plugins/logocreator/src/test/canvas-notes.test.ts`
- `abilities/plugins/logocreator/src/test/history-delete.test.ts`
- `abilities/plugins/logocreator/src/test/history-hydration.test.ts`
- `abilities/plugins/logocreator/src/test/history-store.test.ts`
- `abilities/plugins/logocreator/src/test/image-card.test.tsx`
- `abilities/plugins/logocreator/src/test/notes-handoff.test.ts`
- `abilities/plugins/logocreator/src/test/panel-image-path.test.tsx`
- `abilities/plugins/logocreator/src/test/panel-mount.test.tsx`
- `abilities/plugins/logocreator/src/test/panel-reveal.test.tsx`

`hongguo-player` 无任何文件改动。构建产生的 `dist/`、`release/` 已被 `.gitignore` 忽略，工作区无新增未跟踪文件。

> 说明：工作区还出现了非本任务产生的并行改动（主会话进行中）：`.vetta/marketplace.source.json`、`.vetta/publish.json`、`AGENTS.md`、`abilities/plugins/dbx-pro/plugin.json`、`abilities/plugins/vectorcraft/{README.md,ability.json,package-lock.json,package.json,payload/manifest.json,plugin.json}`、`docs/astravia-upstream-inventory.md`、`scripts/stage-plugin-release.py`。这些均未由本任务修改或回退。

## 例外与未自动升级项

### `@vetta-org/theme-ui` 现状（均未改，不改跨 minor/major）

npm 最新为 `0.11.0`；当前拆分在不同 minor/major：

| 插件 | package.json 范围 | lock 实际 | theme-sdk lock |
| --- | --- | --- | --- |
| dbx-observatory | ^0.8.0 | 0.8.0 | 0.3.0 |
| docker-console | ^0.8.0 | 0.8.0 | 0.3.0 |
| google-drive | ^0.8.0 | 0.8.0 | 0.3.0 |
| vetta-mail | ^0.8.0 | 0.8.0 | 0.3.0 |
| seo-geo-observatory | ^0.3.0 | 0.3.1 | 0.3.0 |
| side-chat | ^0.3.0 | 0.3.0 | 0.3.0 |
| web-access | ^0.1.2 | 0.1.2 | 0.1.0 |

风险：同仓库并存 0.1 / 0.3 / 0.8 三个主题 API 代际（theme-sdk 0.1/0.3），与最新 0.11.0 差距较大；本轮在升级 SDK 0.3.33 / ui 0.1.9 后这些插件 check/build/test 全通过，但未验证跨代主题 token/组件契约的运行时兼容性。建议单独立项按宿主支持的 theme-ui 基线统一评估升级，不随本轮自动跨 minor/major。

### `hongguo-player`（只审计，未改）

- SDK：`file:./vendor/vetta-org-plugin-sdk-0.4.0.tgz`（lock 0.4.0，plugin API 2.11 类型；`overrides` 把 `@vetta-org/capability-sdk` 指向 `vendor/vetta-org-capability-sdk-0.2.0.tgz`，并把 plugin-vite 的 plugin-sdk peer 指向 `$@vetta-org/plugin-sdk`）。按要求未改 vendored SDK。
- `@vetta-org/plugin-vite` 当前 `^0.2.4`（lock 0.2.4），落后目标 `^0.2.8`；未声明 `@vetta-org/plugin-cli`（`validate` 使用 plugin-vite 的 `vetta-plugin`），无 ui/theme-ui。
- 验证：`npm run check` ✓，`npm run build` ✓（vite + vettapkg 21 runtime files），`npm test` ✓ 4 files / 25 tests，`npm ci --dry-run` up to date；lock 中仅 registry.npmjs.org + 本地 `file:` tarball。
- 建议：等上游发布 `@vetta-org/plugin-sdk@0.4.x` 到 npm、且有接受 0.4.x 的 plugin-vite 后，严格按 `abilities/plugins/hongguo-player/vendor/README.md` 迁移回 registry；当前 `plugin-vite 0.2.8` 的 peer 仍是 `>=0.3.30 <0.4.0`（不接受 0.4.0），不要单独硬升，避免破坏 vendored 固定字节与测试合同。

## 剩余风险与观察

- 29 支均通过 `npm ci --ignore-scripts`（干净安装）和 check/build/test；类型与构建层面无阻塞。
- `rea` 的 lock 除 `@vetta-org` 变化外，还清理了旧 lock 中标记为 `peer`/`optional` 的残留 entry（`react` 19.1.1、`jiti`、`lightningcss*`、`detect-libc`）。`react` 移除是因为 `plugin-sdk 0.3.33` 将 `react` 声明为 optional peer；其余可选 peer 为旧锁解析残留；`build`/`test`（31/31）通过，但依赖树可见变化已在报告中标注。
- `dbx-pro`：`npm test` 脚本使用单引号 glob，在 Windows cmd 下 Node 不展开导致 0 tests（Linux/Node 原生 glob 不受影响）；本机用显式文件列表实跑 983/983 通过，仅首次 after 钩子 `rmSync` 临时目录出现一次 Windows EPERM 抖动，重跑 engine E2E 11/11 通过。未修改其 scripts（超出本轮依赖范围）。
- `logocreator`：新 SDK 要求测试 mock 提供 `onDidChange` 与 Conversation 三组件；已最小补齐。生产代码未调用这些新增成员，但请注意该插件 `pluginApiVersion` 仍为 `^2.4.0`，若未来在运行时使用 `storage.onDidChange`（SDK 注释要求 Plugin API ^2.23.0），需同步提升声明；当前行为不受影响。
- `@vetta-org/plugin-vite 0.2.8` 的 peer 要求 `@vetta-org/plugin-sdk >=0.3.30 <0.4.0`；29 支升级到 `^0.3.33` 均满足；`hongguo-player` 的 vendored 0.4.0 + 0.2.4 维持现状。
- 未运行宿主 Desktop UI/E2E（未获授权，且本轮无 UI/业务流程改动）；`feishu` 无 check/test 脚本、`vetta-theme-pack` 无 test 脚本、`web-element-picker` 无 test 脚本，均仅按已有脚本验证并标注。
- 未修改任何插件 `ability.json`/`plugin.json` 版本号或 `.vetta/marketplace.source.json`；依赖基线属内部维护改动，无需新增发布说明条目。实际提交由主会话统一审查处理。
