# Astravia 新能力上游依赖清单（2026-12-26 核查 / 更新）

- 核查对象：从 Astravia 源码导入的 36 项能力（35 已导入 + 1 项暂缓）。
- 核查方式：读取每个包内 provenance（`payload/manifest.json`、`upstream.json`、`NOTICE.md`/`ATTRIBUTION.md`、`runtime-lock.json`、`ability.json` detail meta），再用 GitHub API 查询上游仓库最新 release / tag / HEAD commit 对比。
- 结论口径：**已更新**＝本次把 pin 抬到上游最新并重新构建/打包/写 dev；**已是最新**＝pin 已等于上游最新；**不适用**＝专有服务或自研、无开源版本可跟；**需人工**＝上游是独立重实现/未记录 pin，机械同步不可行。

## 一、清单总表

| # | 能力（当前版本） | 底层产品 / 上游仓库 | 原 pin | 上游最新（2026-12-26 核查） | 结果 |
| --- | --- | --- | --- | --- | --- |
| 1 | web-element-picker 0.3.16 | 自研（Youth/Astravia 原创，React/Vite 插件；仅声明 Apache-2.0） | — | 无开源仓库 | 不适用 |
| 2 | dbx-pro 0.4.103 | 引擎 dbx-mcp：`maomaochong-ai/dbx`（插件 UI/BFF 自研） | dbx-mcp `0.4.106`（`runtime-lock.json` 钉二进制 sha256） | tag `dbx-mcp-astravia-v0.4.106`（2026-10-04） | 已是最新 |
| 3 | free-model-gateway 0.0.15 | `Ebony-Vinyl/dsh-our-free-model` | v3.2.6 | v3.2.6（2026-12-25） | 已是最新（本轮早前从 Astravia 0.0.13 升上来） |
| 4 | open-ai-canvas 0.1.103 | `ddcat-ai/open-ai-canvas` | v1.9.2 | v1.9.2（2026-12-25） | 已是最新（本轮早前从 Astravia 1.9.0 升上来） |
| 5 | strix 1.7.5 | `usestrix/strix` | 独立 TS 重实现，README 标基线对齐上游 0.7.0 的界面/工具面，服务 runtime 0.5.0 | v1.8.1（2026-12-11） | **需人工**（重实现不是 vendored 源码，无 pin 可抬；0.7→1.8 的差异需按上游发布说明逐项移植） |
| 6 | video-downloader **2.7.8**（service 2.7.2） | 引擎 `yt-dlp/yt-dlp` + `eugeneware/ffmpeg-static` | yt-dlp `2026.08.19`；ffmpeg-static `b6.1.1` | yt-dlp `2026.12.12`（2026-12-22）；ffmpeg-static `b6.1.1` | **已更新** yt-dlp → 2026.12.12（ffmpeg 已最新）；并修复旧引擎文件不会被新 pin 替换的缺陷 |
| 7 | hanshuang-pojia 2.17.45 | 通用逆向技能参考 `newliver666/apk-reverse` 等（静态分析工作台自研） | 无上游版本 pin | 参考项目无 release；随包资料为上游快照 | 已按用户要求导入（含完整上游技能库，仅限授权样本） |
| 8 | mahua-writing-team 0.6.4 | 工艺库移植自 `voocel/ainovel-cli`（Apache-2.0）+ novel-master 2.0.0；引擎/工具/UI 自研 | 未记录上游 commit | ainovel-cli v0.7.10（2026-12-10）；novel-master 2.0.0 | **需人工**（未记 pin，工艺文本升级要人工 diff；插件本体独立，无版本落后） |
| 9 | photocraft **0.0.38** | `storytold/photocraft`（web 站点随包） | 0.22.0 | 0.24.6（2026-12-25） | **已更新** |
| 10 | excalidraw **0.2.7** | `excalidraw/excalidraw`（源码构建 excalidraw-app） | commit `dd2f8fc`（2026-11-03） | 最新 release v0.18.1（2026-04 tag，早于 pin）；master HEAD `c2afe49b`（2026-12-22） | **已更新**至 master HEAD `c2afe49b`；构建 recipe 适配上游改用 pnpm + Windows 兼容 |
| 11 | designcraft **0.0.33** | `storytold/designcraft` | 0.16.0 | 0.23.0 | **已更新** |
| 12 | effectcraft **0.0.34** | `storytold/effectcraft` | 0.20.0 | 0.27.0 | **已更新** |
| 13 | filmcraft **0.0.33** | `storytold/filmcraft` | 0.16.0 | 0.21.1 | **已更新** |
| 14 | lightcraft **0.0.33** | `storytold/lightcraft` | 0.17.0 | 0.24.0 | **已更新** |
| 15 | pdfcraft **0.0.34** | `storytold/pdfcraft` | 0.17.0 | 0.23.2 | **已更新** |
| 16 | vectorcraft **0.0.36** | `storytold/vectorcraft` | 0.20.0 | 0.27.0 | **已更新**：市场制品上限从 50 MiB 调整为 256 MiB，并补 512 MiB 解压/30k 条目/禁 symlink 守卫；0.27.0 web zip 92MB（解压 249MB）打包为 87.7MiB，低于新上限 |
| 17 | cadcraft **0.0.28** | `storytold/cadcraft` | 0.17.0 | 0.22.1 | **已更新** |
| 18 | deckcraft **0.0.28** | `storytold/deckcraft` | 0.15.0 | 0.20.0 | **已更新** |
| 19 | figcraft **0.0.29** | `storytold/figcraft` | 0.15.0 | 0.21.0 | **已更新** |
| 20 | gridcraft **0.0.30** | `storytold/gridcraft` | 0.16.0 | 0.20.0 | **已更新** |
| 21 | wordcraft **0.0.30** | `storytold/wordcraft` | 0.15.0 | 0.22.0 | **已更新** |
| 22 | texturecraft **0.0.29** | `storytold/texturecraft` | 0.3.0 | 0.7.4 | **已更新** |
| 23 | materialcraft **0.0.29** | `storytold/materialcraft` | 0.1.0 | 0.5.0 | **已更新** |
| 24 | craft-anything **0.0.31** | `storytold/craft-anything` | 0.3.0 | 0.7.0 | **已更新** |
| 25 | boardmix 0.1.1 | Boardmix 专有白板（boardmix.cn）嵌入 | — | 专有服务，无开源版本 | 不适用 |
| 26 | magpie 0.4.5 | 对接本机网关 `yetone/magpie`（MIT；插件运行时按 release feed 安装官方 CLI 并校验 sha256，不内嵌固定版本） | 无固定 pin | v0.1.7672（2026-12-25） | 不适用（跟随网关 release feed） |
| 27 | todesk 0.4.21 | ToDesk 专有远控（插件代码 MIT） | — | 专有服务 | 不适用 |
| 28 | logocreator 0.18.1 | 参考 `Nutlope/logocreator`（非 fork、不共用源码，仅图标取自上游）；本地矢量引擎自研 | 无 pin | 上游无 release（最近 push 2026-10-23） | 不适用（独立实现） |
| 29 | gitlab-workbench 0.28.3 | 自研面板，依赖 GitLab REST API + 可选 `glab` CLI | 无 pin | 外部 API/CLI | 不适用 |
| 30 | viral-topic-distill 0.2.84 | skill/模板改写自 Popost（CLIPCAT AI LTD，Popost License）+ 数据源 `lonely-dance-lab/viral-topic-distill`（MIT） | 未记录上游 pin | Popost v4.6.34（2026-12-24）；数据源 HEAD `819fabae`（2026-12-24） | **需人工**（无 pin/同步脚本，上游有更新但需人工移植） |
| 31 | tailored-resume-generator 1.0.4 | 来自本地技能集合（无仓库/许可声明，NOTICE 已注明） | 无 | 无可查上游 | 不适用 |
| 32 | codebase-migration-refactor 1.0.8 | 同上（本地技能集合，自行采用 MIT） | 无 | 无可查上游 | 不适用 |
| 33 | kali-linux 0.1.6 | 文档库派生自 `x-glacier/kali-pentest`（Apache-2.0）+ 官方 Kali Linux 镜像 | `43138c5` | `43138c5e`（2026-06-25，仍为 HEAD） | 已是最新（镜像随 kali-rolling 滚动） |
| 34 | qiushi-skill 2.5.5 | `HughYau/qiushi-skill`（MIT） | commit `5ace7173`（v2.0.0） | HEAD `d25b9a46`（5 commits ahead）；release tag v1.4.0 | 内容已是最新：5 个 commits 仅改 README/站点并删除 docs 配图，`skills/` 方法论正文零变化，保持现 pin |
| 35 | mattpocock-skills **1.1.1** | `mattpocock/skills`（MIT） | commit `4ae2317`（2026-10-31） | tag v1.3.2 `d1478fcb`（2026-12-23） | **已更新**：同步 6 个变化文件、移除上游已删的 software-factory 模块（39→38），更新路由/详情/台账 |
| 36 | zread 1.0.2 | Z.ai 托管 MCP（zread.ai） | config 1.0.2 | 托管服务，无开源版本 | 不适用（需用户 Z.ai API Key） |

## 二、本次更新的落盘与验证

- **15 个插件更新写入 dev 并重启验证**：video-downloader 2.7.8、excalidraw 0.2.7、photocraft 0.0.38、designcraft 0.0.33、effectcraft 0.0.34、filmcraft 0.0.33、lightcraft 0.0.33、pdfcraft 0.0.34、cadcraft 0.0.28、deckcraft 0.0.28、figcraft 0.0.29、gridcraft 0.0.30、wordcraft 0.0.30、texturecraft 0.0.29、materialcraft 0.0.29、craft-anything 0.0.31（craft 家族 15 个中 14 个更新，vectorcraft 阻塞保持 0.0.34）。
- **video-downloader 更新细节**：
  - `service/src/ytdlp/ytdlp-release.ts` 钉 `2026.12.12`，六平台 asset sha256/bytes 取自该 release asset digest；`upstream.json` 同步；service 版本 2.7.0→2.7.2、插件 2.7.6→2.7.8。
  - 修复升级路径缺陷：`inspectYtdlp` 原先看到旧二进制存在就按新 pin 版本上报且不再触发安装；改为校验 size+sha256，不匹配则删除旧文件并在启动时重新拉取。新增单测 `drops a stale provisioned binary...`（service 97/97、root 90/90）。
  - dev 实测：runtime 2.7.2 启动后自动把 `data/bin/yt-dlp.exe` 从 2026.08.19（17.8MB）换为 2026.12.12（23.6MB），`/health` 返回 `version:"2.7.2"`、`ytdlp.version:"2026.12.12"`，`yt-dlp.exe --version` 实测一致。
- **craft 家族更新细节**：逐个按上游最新 release 更新 `payload/manifest.json`（release/commit/asset/sha256，digest 取 GitHub release asset digest，并在 `build-craft-web.mjs` 中再次对上游 `SHA256SUMS.txt` 校验），重下 web、重建 Vite、重打 canonical artifact；插件 wrapper patch 版本 +1，目录/ability 同步。除 vectorcraft 外包体 11–48MB 均 < 50MB。
- **excalidraw 更新细节**：上游已从 yarn 切到 pnpm（`packageManager: pnpm@11.28.12`），旧 recipe 在 Windows 因 `npx`/`pnpm` 提升策略失败；recipe 改为按 lockfile 选 pnpm/yarn、用 Node 直接跑 `vite.js`、兼容 pnpm 非提升依赖路径；`recipeVersion` 2→3；从 `c2afe49b` 重建 20.5MB 站点并打包（16.7MB），dev 标签页实测加载选中。
- **mattpocock-skills 更新细节**：`references/` 同步上游 v1.3.2（6 个文件差异；`in-progress/software-factory` 上游已删除，本包移除并同步路由表 39→38），版本 1.0.9→1.1.0；2026-12-26 技能双语元数据更新再升 1.1.1，dev 目录与 `skills-manifest.json` 同步。
- **双语元数据与详情入口 patch**：5 个技能补齐 `detail.i18n.zh` 并各升一个 patch（1.0.4 / 1.0.8 / 0.1.6 / 2.5.5 / 1.1.1）；8 个注册 workspace-view 的插件加详情页「打开工作台」入口并升 patch（magpie 0.4.5、todesk 0.4.21、free-model-gateway 0.0.15、gitlab-workbench 0.28.3、shimo-reader 1.0.31、gh-workbench 0.3.2、ppt-toolbox 0.4.13、hongguo-player 0.1.6、vetta-memory 0.1.6，共 9 个，详见验证记录新增章节）。
- **仓库整理**：历次提交把 craft/excalidraw 的 `web/` 构建产物误纳入 git（274 文件 248MB）；本次按上游“web/ 不入库、构建时下载校验”的约定全部取消跟踪并依赖 `.gitignore`，后续提交不再携带站点字节。
- 市场 `node scripts/marketplace.mjs check` 与 `node --test tests/*.test.mjs` 全部通过（118/118）。

## 三、建议的后续动作

1. **strix**：上游 v1.8.1 已到；如需追平，应单独立项按上游 release notes 把新增工具/技能/界面差异移植进 TS 实现（不是改一个版本号）。
2. **vectorcraft**：已于 2026-12-31 第三批解决——市场制品限制调整为 256 MiB 后升到 0.27.0（插件 0.0.36）。
3. **mahua / viral-topic-distill**：上游有更新但没有记录 pin；若要跟进，建议先补一份 provenance 台账再人工 diff 移植。
4. **qiushi-skill / kali-pentest / dbx / free-model-gateway / open-ai-canvas**：已与上游一致，无需动作。

---

## 2026-12-31 复核与增量更新

本轮按同一口径复核开源上游并完成一批能力同步（`node scripts/marketplace.mjs check` 与 `node --test tests/*.test.mjs` 通过）：

| 能力 | 新版本 | 上游 pin | 本轮机内容 |
| --- | --- | --- | --- |
| mattpocock-skills | **1.2.0** | `mattpocock/skills` @ `558baad362af1352fb24c7998d758ba15ed8d581`（2026-12-28 HEAD，v1.3.2 之后） | `references/` 全量对齐上游（39 个模块：新增 `ea` / `perfect-docs` / `software-factory`，移除 `chief-of-staff` / `setup-pre-commit`，同步 28 个变化文件）；路由/详情/模块地图/计数、`upstream.json`、`NOTICE.md` 与 manifest 同步 |
| strix | **1.7.6** | `usestrix/strix` v1.8.1（2026-12-11） | 9 个 consumer skills 从 v1.8.1 重新原样拷贝（7 个一致，`managed-pentesting-with-strix`、`penetration-testing-with-strix` 有更新，后者保留本地 `metadata.vetta.presentation.icon`）；插件 TS 重实现仍停在 0.7 基线，需单独立项追平 |
| cloudflare / workers-best-practices / wrangler + cloudflare-developer-platform bundle | 各 **1.1.0** / bundle **1.0.2** | `cloudflare/skills` @ `632f781b4a1f889050af7dbf70e83375135ba1ad`（2026-12-17） | 三件套 SKILL/references 替换为上游新结构（`cf` CLI 1.0 默认、主 skill 改为发现式、references 重组）；`upstream.json`、LICENSE 链接、bundle README 与契约测试同步 |
| remotion-best-practices | **1.1.0** | `remotion-dev/skills` @ `82b4a2d87e24bab5384976b91a8aa2ed3da4162a`（2026-12-30） | 替换旧 `rules/` 单层为上游 4.0.553 路由 + `remotion-*` 目录（130 文件），补 `upstream.json` / `LICENSE.md` / NOTICE，保留品牌图标与双语元数据 |
| open-ai-canvas | 0.1.103（未变） | 上游已到 v1.9.4（2026-12-29），当前基于 v1.9.2 | v1.9.2..v1.9.4 的 bundled skill 包文本无变化；平台运行时载荷需按构建流程重新产出多平台 manifest，留待专门升级 |
| ppt-toolbox（`ppt-master` skill） | 4.3.0（未变） | 上游 `hugohe3/ppt-master` v8.4.1（2026-12-30） | skill 目录 8,748 vs 上游 13,438 文件，需单独立项迁移（整包 rebase 或分批移植） |
| viral-topic-distill | 0.2.84（未变） | Popost 4.6.37（2026-12-30）；数据源 2026-12-24 | 无 pin，需先补台账再人工移植 |
| mahua-writing-team | 0.6.4（未变） | ainovel-cli v0.7.10；novel-master 2.0.0 | 无 pin/URL，需补 provenance 后人工 diff |

另：`qiushi-skill`、`kali-linux` 复核仍与上游一致；`docx` / `pdf` / `xlsx` 仍为 Astravia 本地集合，与 Anthropic 官方同名 skill 无关，无公开上游 pin。

## 2026-12-31 插件级升级与构建修复（第二批）

在技能内容同步之后继续把插件升级推进到载荷、协议/宿主适配与 SDK 基线（提交 `4f7fb9be`）：

| 插件 | 版本 | 上游 / 协议变化 | 本轮机内容 |
| --- | --- | --- | --- |
| craft 家族 14 支 | 各 +1 patch | 上游 release 保持最新；photocraft 0.24.6 → 0.25.0；vectorcraft 仍留 0.20.0（0.27.0 的 223MB wasm 压缩后仍超 50MB 包上限） | 关键修复：12-26 后发布的 `.vettapkg` 缺少 `web/` 站点——新增 npm `prebuild` 按 `payload/manifest.json` 下载/校验并 staging；photocraft 升 0.25.0 并更新 README；全部版本递增、prebuild 与 SDK 依赖（plugin-sdk ^0.3.33 / cli ^0.1.14 / vite ^0.2.8）升级 |
| excalidraw | 0.2.8 | `excalidraw/excalidraw` master HEAD `65d0ecd9`（12-27 embeddable iframe 安全加固）；recipeVersion 3 | 更新 payload pin；修复构建脚本 Windows GNU tar 路径、pnpm 11 安装参数（`--ignore-engines`/`--non-interactive` 不被接受）；新增 `prebuild` staging `web/`；本地实跑构建成功（20.5MB 站点）；SDK 升级 |
| open-ai-canvas | 0.1.104 | `ddcat-ai/open-ai-canvas` v1.9.4（commit `d331eca9`，12-29） | 修复 `build-canvas-payloads` 工作流：Windows 补装/校验 `unzip`（verify-payment-packages.sh 需要），darwin-arm64 runner `macos-14`→`macos-15`；详情页/测试/manifest 升 v1.9.4；已触发 workflow_dispatch payload 构建（待验证 Release 资产） |
| strix | 1.7.7 | `usestrix/strix` v1.8.1 consumer skills（已同步）；TS 宿主重实现维持 0.7 TUI/40 工具基线（ADR 0003 明确不跑上游 Python agent loop） | 修复会话退出测试固定 250ms sleep 在高负载构建下的抖动（改为 3s 有界轮询）；SDK 升级；README 记录 1.8.1 技能基线及 effort 路由/多 Agent 等上游自有循环能力不直接移植的原因 |
| mahua-writing-team | 0.6.5 | ainovel-cli v0.7.10→HEAD `25bd75c` 提示词修订；novel-master 2.1.0 references 与 2.0.0 无差异（仅脚本/多平台 frontmatter） | 人工移植架构/编辑/写作的不可逆事实、弧推进、定向复核、默认字数与标题由系统生成规则；ATTRIBUTION 更新；SDK 升级 |
| viral-topic-distill | 0.2.85 | Popost v4.6.34→v4.6.37 | 人工移植声线设计/多片段角色先定声线、参考原声默认不复制、无声成片门禁、封面帧/语音类型判定、参考图带字、内容拒绝排查、ASR 不校验音色等规则到中文 skills；ATTRIBUTION 更新；SDK 升级 |
| hanshuang-pojia | 2.17.45（文档） | 离线 seep-kit 1.6.0 快照，无公开上游 URL/commit | 新增 `UPSTREAM.md` 记录 171 文件/2,479,685 字节与 `spec/skill-library.sha256` 校验方式、更新流程与保留的跨平台差异；复核 `sync-skill-library --check` 与 `sync-docs --check` 通过 |

另：`content-creation`（harness 内置预设）同步 visual-skills v1.3.0 `df65a20`；`vetta-ui-design` 与 `ppt-toolbox` 的解析/迁移见对应分支工作，完成后补记。


## 2026-12-31 第三批：插件体积策略调整与 vectorcraft 解阻

用户确认“适度放开、不要无上限”的策略后，将官方市场 `.vettapkg` 单包上限从 50 MiB 调整为 **256 MiB**（仅市场分发制品；本地导入仍为 512 MiB），并在桌面安装路径补上此前缺失的解压安全边界：

| 项 | 变化 |
| --- | --- |
| 市场制品上限 | Desktop `marketplace-plugin-artifact.ts`、发布校验 `check-plugin-marketplace-publication.mjs`、市场打包 `stage-plugin-release.py` 三处同步改为 256 MiB；错误文案区分“marketplace artifact limit” |
| 安装解压守卫 | `plugin-package.ts` 的 `extractPluginArchive` 新增：最多 30,000 条目、解压总量 ≤ 512 MiB、拒绝加密条目 / symlink / 绝对路径 / `..` 路径；新增对应单测 |
| vectorcraft | 插件 0.0.35→0.0.36，上游 0.20.0→0.27.0（commit `afcec8a0`，web zip sha256 `81f4c83d…`）；本地重新构建 web/ 并验证官方 stage 产物 91,982,677 bytes（87.7 MiB，136 条目，解压 249.7 MB），低于新上限且通过 512 MiB/30k 守卫 |
| 说明 | DSH/Pi 没有 50MB 单一归档限制是因为它们把包分发交给 npm/git（并另有 index/detail/cache 限制），不是因为“完全无限制”；Youth 保留不可变单包 + 权限模型，并用 256 MiB + payload 分层作为折中 |

## 2026-12-31 第四批：Marketplace 插件 SDK / 构建工具基线审计

逐支核对 `abilities/plugins/*` 共 50 支后，扣除已升级的 20 支，实际剩余 30 支：**29 支已升级并通过验证，`hongguo-player` 只审计未改**（无失败或回退）。

| 项 | 变化 |
| --- | --- |
| SDK 基线 | 29 支统一 `@vetta-org/plugin-sdk ^0.3.33`、`@vetta-org/plugin-cli ^0.1.14`、`@vetta-org/plugin-vite ^0.2.8`；声明 `@vetta-org/ui` 的 15 支升 `^0.1.9`；lockfile 全部回到 `registry.npmjs.org` |
| 验证 | 29/29 `npm ci --ignore-scripts`、check、build、已有测试通过；`logocreator` 仅补测试 mock 类型（10 文件，生产代码未改）；`dbx-pro` 构建回写 `plugin.json` 的新样式哈希随依赖基线提交 |
| 例外 | `@vetta-org/theme-ui` 保持在 0.1/0.3/0.8 三代（未跨 minor/major 自动升级，单独立项评估）；`hongguo-player` 保留 vendored plugin-sdk 0.4.0 + plugin-vite 0.2.4（check/build/25 tests 通过） |
| 文档 | 完整逐插件验证表见 [`sdk-baseline-audit-2026-12-31.md`](./sdk-baseline-audit-2026-12-31.md) |
