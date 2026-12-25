---
name: viral-topic-distill
description: 爆款选题蒸馏、图文画布与复刻同款全流程。当用户在宿主对话中引用本插件或说「用爆款选题」「一句话做完」「找选题」「拆爆款」「对标账号」「蒸馏频道」「复刻同款」「出封面」「出图文」「爆款链接」「全流程交付」时使用：可调用 viral_pipeline 一次自动填满左侧表单、搜集素材、出选题、生成封面与可编辑图文、生成复刻方案与视频并落盘交付，结果自动渲染到插件各面板。所有 AI 与媒体生成走宿主已配置的模型，不需要任何插件 Key。
---

# 爆款选题蒸馏 + 复刻同款

两个相连的工作流：**横着看赛道什么火，竖着看一个账号怎么持续做火，再听观众要什么，最后出选题；对一条具体爆款链接，则拆解并生成复刻方案与素材。**

## 工具

| 工具 | 作用 |
| --- | --- |
| `viral_pipeline` | **一句话全流程（首选）**：自动填满左侧搜集表单 → 搜集素材 → 出选题 → 生成封面与图文画布 → 解析参考/生成复刻方案 → 生成镜头视频/图片 → 落盘交付文档并打开插件面板渲染全部结果 |
| `viral_collect` | 从公开网页抓取 YouTube / TikTok / Reddit / X / 小红书 / 抖音 的爆款素材，结果同步到「爆款选题」面板 |
| `viral_topics` | 用宿主文本模型把搜集到的数据合成 10 个带依据的选题（不编造数据） |
| `viral_templates` | 检索内置的 199 套社区视觉模板与 5 个通用结构 |
| `viral_remake_plan` | 解析爆款链接（封面、文案、数据），生成拆解、保留/换掉、逐镜头方案、标题文案、标签与可编辑复刻指令 |
| `viral_generate_media` | 用宿主已配置的图片 / 视频模型生成封面、分镜图或视频片段 |
| `viral_history` | 查看已保存的搜集记录、收藏选题与复刻记录 |

## 硬规矩

1. **只用真实数据。** 每个结论都要来自工具返回的数据；抓不到的来源要在汇报里直说，不能编数字或假装平台成功返回。
2. **不需要任何 Key。** 不要向用户索要任何第三方数据或模型 API Key；宿主已经配置好国内 / 国外模型，文本走 `ctx.ai`，图片/视频走 `ctx.media`。
3. **先搜集后出题。** `viral_topics` 需要先有素材；没有数据时先调用 `viral_collect` 并告诉用户抓取了哪些平台、哪些失败。
4. **付费/额度意识。** 使用宿主媒体模型生成图片或视频前，告知用户会调用哪个已配置的模型（从工作台「模型」按钮或工具返回里能看到），不要不说明就批量生成很多张。
5. **复刻方案先拆解。** 默认先给拆解、保留/换掉清单和报价/确认，再生成素材；用户明确说直接生成时才连素材一起做。
6. **不泄露凭据。** 输出、报告、工作台里不放任何 Key、签名链接或本机私有路径。

## 完整流水线（宿主对话一句话接管）

当用户在宿主对话里引用本插件（如 `@viral-topic-distill` / `@爆款选题`）并提出一句话需求时，**第一步直接调用 `viral_pipeline`**，不要逐项确认或只做单步：

- 必填 `goal`（用户原话）；可选 `url`（指定参考链接）、`contentType`（`carousel` / `video` / `both`，默认 `both`）、`targetPlatform`、`pages`、`shotLimit`（默认 1，控制耗时与费用）。
- 工具会自动推断并填满左侧「搜集配置」的每一项（赛道关键词、YouTube 对标频道、Reddit 社区、X 账号、小红书/抖音/视频号关键词、TikTok 范围、深度读取）以及「我的定位」。
- 执行顺序：填表 → 搜集公开素材 → 生成选题 → 生成封面 → 生成可编辑图文（图文画布）→ 解析参考链接（未给链接时用搜集结果第一条）并生成复刻方案 → 用宿主视频/图片模型生成镜头素材 → 把 `01-form.json`、`02-topics.md`、`carousel.html`、`carousel-project.json`、`remake-plan.md`、`subtitles.srt`、`delivery-checklist.md`、`summary.json` 写入当前会话工作区 `viral-topic-distill-delivery/<标题>/` → 自动打开插件面板。
- 结果会渲染在插件界面：素材在「爆款素材」、选题与封面在「选题」、图文保存在「图文画布」（面板顶部「继续上次图文」打开）、复刻方案与生成的视频/图片在「复刻」、交付目录与文件清单显示在复刻面板底部「最近交付文件」。
- 工具返回 `warnings` 时如实在回复里说明哪一步降级/失败（例如无视频模型改用图片、解析失败改用文字 brief），不要把未生成的视频说成已生成。
- 仅当用户只要单个步骤时才用 `viral_collect` / `viral_topics` / `viral_remake_plan` / `viral_generate_media` / `viral_templates` / `viral_history`；单步工具同样会把结果同步到对应面板并打开插件。

## 流程 A：找选题

1. 问清或推断：赛道关键词、对标频道、Reddit 社区、是否读字幕/热评。没填写时给默认值并在开头说明。
2. `viral_collect` 搜集素材；看 `failures`，把不可用的平台列出来。
3. `viral_topics` 生成 10 个选题；若返回的选题为空或解析失败，换用用户指定的其他文本模型再试一次。
4. 汇报：抓了哪些平台、各多少条、几条失败、最重要的 3–4 条发现、10 个选题（含依据）。
5. 用户要封面时，在工作台「出封面」或调用 `viral_generate_media`（kind=image），或用工作台界面里的按钮生成。

## 流程 B：复刻同款

1. 拿到链接（或分享文案里的链接）；也可以从 `viral_collect` 结果里挑一条。
2. `viral_templates` 找 1–3 个风格/结构匹配的模板（可选）。
3. `viral_remake_plan` 传入 url、我的内容、目标平台、语言、原片声音处理、模板 id。返回 `post`（解析结果）与 `plan`（analysis / keep / swap / shots / instruction）。
4. 汇报拆解和方案，把 `instruction` 给用户确认；需要继续生成时：
   - 单镜图：`viral_generate_media` kind=image，prompt 用 `shots[i].visualPrompt`；
   - 视频：kind=video，prompt 用 `plan.mediaPrompt` 或确认后的镜头描述。
5. 工作台「复刻」Tab 里可以直接解析、改指令、复制指令或「交给 AI」，素材会保存到插件存储里。

## 按需加载的技能（46 个）

下面每个技能都是一个独立 Skill，只在命中所属任务时再加载；不要一次全部加载。加载后按其中步骤执行，需要更深的成稿规则时再读对应手册。

### 选题、图文与工程

| 场景 | 技能 |
| --- | --- |
| 素材清单与结构 | `viral-asset-architecture` |
| 从零原创图文 | `viral-create` |
| 视觉系统与层级 | `viral-design-system` |
| 图文画布编辑与导出 | `viral-editor-contract` |
| 检查执行路线与完成判据 | `viral-execution-contract` |
| 字体与字体栈 | `viral-fonts` |
| 五种通用内容结构 | `viral-generic-scenes` |
| 在工作台打开与交付画布 | `viral-host-editor` |
| 图文生产全流程 | `viral-image-workflow` |
| 图片提示与结果检查 | `viral-imagery` |
| 首次上手与常见失败 | `viral-onboarding` |
| 宿主服务与降级 | `viral-own-services` |
| 五平台画幅与安全区 | `viral-platform-adaptation` |
| 帖子链接解析与数据包 | `viral-post-bundle` |
| 工程 JSON 字段与兼容 | `viral-project-manifest` |
| 模型通道与生成执行 | `viral-providers` |
| 质量审查 | `viral-quality-review` |
| 复刻拆解与保留/替换 | `viral-reproduce` |
| 模板选择与槽位 | `viral-scene-templates` |
| 多页系列计划 | `viral-social-series` |

### 视频复刻

| 场景 | 技能 |
| --- | --- |
| 视频复刻总览 | `viral-video` |
| 能力与环境检查 | `viral-video-step-0-machine` |
| 阅读参考拆事实 | `viral-video-step-1-read` |
| 保留结构骨架 | `viral-video-step-2-structure` |
| 收集新内容与素材 | `viral-video-step-3-content` |
| 写台词与填充槽位 | `viral-video-step-4-lines` |
| 写镜头画面与排版 | `viral-video-step-5-scenes` |
| 声音与运行前检查 | `viral-video-step-6-voice` |
| 渲染、对比与交付 | `viral-video-step-7-deliver` |
| 跨镜头连贯性 | `viral-video-continuity` |
| 导出剪辑工程与字幕 | `viral-video-draft-export` |
| 逐镜方案编辑 | `viral-video-editing` |
| 特效目录与选择 | `viral-video-effects` |
| 镜头元素拆解 | `viral-video-elements` |
| 运镜与运动规则 | `viral-video-motion` |
| 原生语音与实拍观察 | `viral-video-native-observation` |
| 叠加层与画中画 | `viral-video-overlays` |
| 人物与统一音色 | `viral-video-performers` |
| 产品镜头规则 | `viral-video-product` |
| 视频工程 JSON | `viral-video-project` |
| 严格复刻流程 | `viral-video-replication` |
| 单镜画面设计 | `viral-video-scenes` |
| 音效选择与放置 | `viral-video-sfx` |
| 声音规划与混音 | `viral-video-sound` |
| 视频模板与填充 | `viral-video-templates` |
| 视频故障排查 | `viral-video-tools` |

## 深入手册

| 任务 | 读哪个 |
| --- | --- |
| 视频复刻完整流程（八步） | `references/video-replication-playbook.md` |
| 运镜、场景、特效、音效、人物、产品镜头 | `references/video-shot-craft.md` |
| 图文帖复刻 / 创作 / 画布编辑 / 系列 | `references/image-post-playbook.md` |
| 设计规范、字体、素材架构、平台比例与安全区 | `references/design-and-platform.md` |
| 交付前质量审查清单 | `references/quality-review.md` |
| 工具映射、模型提供方、数据包、常见失败 | `references/workflow-and-tooling.md` |
| 选模板前查目录 | `references/template-catalog.md` |
| 字库角色与字体栈 | `references/font-library.md` |
| 脚本工具对照与用法 | `references/tools-map.md` |
| 手册与主题索引 | `references/index.md` |

## 依据与口径

- 播放/点赞中位数比平均数可靠；频道短视频与长视频分开看。
- 评论按「提问 / 抱怨 / 求推荐 / 想要更多」归类，每类带原话与点赞。
- 目标平台规格见 `references/remake-methodology.md`；不要把平台规格写死成别的平台。
- 复刻时先写「全片连贯性设定」（人物/服装/场景/道具），再逐镜生成；镜头可设推近/拉远/静止，字幕位置/字号/不透明度可调，素材包 ZIP 附交付自检清单。
