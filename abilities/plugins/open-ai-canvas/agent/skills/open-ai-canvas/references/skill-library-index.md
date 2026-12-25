# 技能索引（随插件打包 30 个）

这份索引是**包里真实存在的技能**的清单，不是运行时技能库的摘要。两者别混：

- **随插件打包的 30 个**（本文件）：源在上游仓库 `backend/builtin`（21 个）与
  `backend/internal/ecommerceskills/packages`（7 个），加上本插件的 `open-ai-canvas`
  操作手册（1 个）。它们就在 `agent/skills/<目录>/`，安装插件即可用，**按需加载**——
  宿主只把 `SKILL.md` 的 name / description 放进技能列表，正文在用户的任务命中时才读。
- **画布运行时技能库（73 个）**：存在于用户画布后端里，走 `list_skills` /
  `list_skill_files` / `read_skill_file` 读取，不随插件分发，也不在本文件的表里；
  它的目录快照在 `runtime-skill-library.md`。

`scripts/check-bundled-skills.mjs` 会在 `npm test` 里核对：磁盘上的每个技能目录都被本
文件列到、frontmatter `name` 与目录名一致、没有多列或漏列。改技能目录时先改这里，再跑测试。

## 怎么用

1. 用户的需求命中哪个技能的 `description`，就按**技能名**（表格中的目录名）加载它；不要把目录名当作 workspace 相对路径去读文件。
2. 正文之外的资料在技能被加载后按其相对链接读取，不要拼本机绝对路径。
3. 画布操作类请求先读 `open-ai-canvas`：它写着工具地图与两条硬规则（写入不等于可见、
   生成不会自己发生）。
4. 同一需求命中多个技能时读最窄的那个；套装内部技能（漫剧老李的 `sd-*`）按总控路由，
   用户在对话里直接说需求即可。

## 来源与许可

技能内容与上游逐字一致（只把 frontmatter 的 `name` 改成目录名；`影策短剧制作工作流`
的目录名改为 kebab-case 的 `yingce-short-drama-workflow`）。每个包自带的 `LICENSE` /
`NOTICE.md` / `THIRD_PARTY_NOTICES.md` 原样保留。

## 画布操作（1 个）

| 技能 | 目录 | 文档 | 一句话用途 | 结构 |
| --- | --- | --- | --- | --- |
| 影策画布 | `open-ai-canvas` | 6 | Drive the local Open Canvas app — build and edit canvases (nodes, edges, workflows), run… | `references` |

## 短剧影视（16 个）

| 技能 | 目录 | 文档 | 一句话用途 | 结构 |
| --- | --- | --- | --- | --- |
| 漫剧老李 · 短剧改编与分集编剧 | `sd-script-engine` | 9 | 【套装内部技能 · 全流程用户通常无需直接调用；直接说需求给总控 short-drama-director 即可，总控会自动路由到本技能】【漫剧老李 V7.5.0-SLIM 套… | `LICENSE`, `references` |
| 漫剧老李 · 导演机位与情绪节拍 | `sd-decision-engine` | 5 | 【套装内部技能 · 全流程用户通常无需直接调用；直接说需求给总控 short-drama-director 即可，总控会自动路由到本技能】【漫剧老李 V7.5.0-SLIM 套… | `LICENSE`, `references` |
| 漫剧老李 · MiniMax H3 短剧导演 | `forest-laoli-h3` | 56 | MiniMax H3（海螺 3.0）专用短剧全流程 Skill（人格：漫剧老李；通用型·不绑定任何渲染平台或生产机）：剧本 → 资产参考图 → H3 分镜 → 三字段/六段式投… | `CHANGELOG.md`, `LICENSE`, `references`, `scripts` |
| 影策短剧制作工作流 | `yingce-short-drama-workflow` | 17 | 把小说章节、故事大纲或剧本交给小影，在影策画布上整理原作事实、改编场次，并把每一镜关联到角色卡、场景和道具。可停在文字剧本、分镜表或多宫格分镜板，也可在素材就绪并获授权后逐段生… | `references` |
| ZenStory · 角色、场景与道具连续性 | `short-drama-assets` | 7 | 从短剧剧本拆解并维护人物、造型、场景、道具、角色声线设定及跨场连戏锁，写入《视觉设定.md》。用于“拆角色/场景/道具”“做视觉设定”“判断沿用或新造型”“更新造型状态与声线”… | `LICENSE`, `agents`, `references` |
| ZenStory · 场面调度与首尾帧分镜 | `short-drama-storyboard` | 10 | 把短剧剧本和视觉设定拆成切镜有据、调度清晰并带首尾帧提示词的分镜，或快速草拟单场镜头与首帧提示词。用于拆分镜、设计镜头表、重头戏场面调度、比选分镜拍法、编写首帧或尾帧提示词；不… | `LICENSE`, `agents`, `references` |
| ZenStory · 分镜转视频提示词 | `short-drama-video-prompts` | 13 | 把短剧分镜和首帧写成可直接复制的视频提示词，也可独立起草视频动作或成片配乐/主题曲提示词。用于文生/图生视频动作、人物表演、运镜、口型、环境动态、镜头时长与配乐提示词编写；不调… | `LICENSE`, `agents`, `references` |
| ZenStory · 对标拉片与节奏测量 | `short-drama-breakdown` | 9 | 拆解对标短剧或漫剧成片，测量集长、镜长、对白密度与留钩节奏，提炼可借鉴手法并与本项目同尺比对；也支持将成片反推为标准剧本与制作文档。用户提供视频/字幕说“拆解/对标这部剧”“把… | `LICENSE`, `agents`, `references`, `scripts` |
| ZenStory · 短剧精剪单与成片验收 | `short-drama-edit` | 27 | 将已生成的短剧镜头与配音剪成成片，编写剪辑单并完成渲染验收。用于“剪成成片/套剪”“加字幕/画面文字”“统一响度”“调整成片剪辑节奏、配乐/字幕混音与渲染导出”或导出精修素材；… | `LICENSE`, `agents`, `assets`, `references`, `scripts` |
| ZenStory · 剧本与成片的独立审稿 | `short-drama-review` | 10 | 独立审查短剧原著拆解、对标拆解、大纲、剧本、视觉设定、提示词、分镜、剪辑单及已生成素材与成片，负责跨场/跨镜连戏核查（轴线、站位、视线、持物、状态与接缝）及出片问题归因。只输出… | `LICENSE`, `agents`, `references` |
| 艾玛短剧 · 集尾钩子与下集兑现 | `em-episode-hooks` | 4 | 艾玛短剧 · 逐集钩子。诊断、设计或修复短剧集尾与下集承接，拆解指定对标并按授权迁移钩子机制。用于每集缺少追看理由、卡点弱或只有悬念没有期待；短视频口播开头不属于本技能。 | `LICENSE`, `agents`, `references` |
| 艾玛短剧 · 出海竖屏选题提案 | `em-iteration` | 4 | 艾玛短剧 · 选题迭代。分析客户Brief、对标作品、核心梗或已有项目，用人设、关系、视角、世界观与能力机制发展创新选题和持续剧情引擎。用于头脑风暴、定向创新与多方向选题开发；… | `LICENSE`, `agents`, `references` |
| 昆卡编剧 · 人物弧光与动机修复 | `kunka-character` | 4 | 设计人物动机、关系、对抗力量与变化轨迹，修复不可信的角色选择。用于人物创作与人物逻辑诊断。 Develop characters and conflict. | `LICENSE`, `NOTICE.md`, `agents` |
| 呱呱动画 · 无对白喜剧的动作与停顿 | `visual-comedy-director` | 4 | 把无对白动画故事拆成可生成、可剪辑的连续镜头表，控制喜剧节奏、空间关系与时间轴。 | `LICENSE`, `THIRD_PARTY_NOTICES.md`, `agents` |
| 短剧声音后期 · 分句配音、字幕与混音 | `dialogue-and-audio` | 5 | Dialogue, voiceover, subtitles, and mixing for AI video: TTS casting, per-line timing, S… | `LICENSE`, `references` |
| 即梦 Seedance 2.0 · 多参考素材导演 | `seedance-prompt-zh` | 2 | 为即梦 Seedance 2.0 多模态AI视频生成模型撰写高质量提示词。当用户需要使用文本、图片、视频、音频等多模态输入创作视频提示词时触发。涵盖@引用语法、运镜复刻、特效模… | `LICENSE` |

## 电商带货（13 个）

| 技能 | 目录 | 文档 | 一句话用途 | 结构 |
| --- | --- | --- | --- | --- |
| 电商主图导演 · 外观保真与套图规划 | `ecom-main-image-prompts` | 5 | 全平台电商主图生图提示词导演：基于上传的产品图（1 张或多张同产品角度图）自动规划整套主图方案——按产品与买家决策链路动态选择首图/多角度/卖点/场景/模特/细节/规格/礼赠等… | `EVAL.md`, `LICENSE`, `references` |
| 带货短视频 · 卖点证据分镜 | `selling-point-storyboard` | 2 | 卖点分镜表：把商品卖点拆成 15–60 秒带货短视频的逐镜分镜表（时间码、画面、台词、字幕、花字、素材来源、运镜），并直接输出可渲染的 storyboard.json。Use … | `LICENSE` |
| 商品镜头 · 运镜与多模型提示词 | `multi-model-shot-prompts` | 2 | 多模型镜头提示词适配：把一份分镜表改写成适合不同视频生成模型的提示词（中/英、首帧/首尾帧/纯文生视频、运镜词表、负面约束），模型中立、不编造价格或参数。Use when th… | `LICENSE` |
| 带货开场 · 前三秒钩子脚本 | `hook-3s-script` | 2 | 3 秒钩子脚本：为电商短视频写前 3 秒开场（台词 + 画面 + 花字），按痛点/反差/结果先行/提问/数字/场景代入等钩子类型一次给出多版，并做合规自检。Use when t… | `LICENSE` |
| 商品开箱与同条件对比评测 | `unboxing-comparison-review` | 3 | 开箱 / 对比评测模板：生成电商开箱视频与 A/B 对比评测的结构、口播稿、拍摄清单与分镜（含公平对比规则、测试设计、缺点与适合人群），可直接转成 storyboard.jso… | `LICENSE`, `scripts` |
| 电商直播复剪 · 演示与问答切片 | `live-stream-clips` | 3 | 直播切片：从电商直播录屏中找出高光片段（按时间戳 / 按字幕关键词 / 按停顿自动提议），批量导出 9:16 竖屏切片，自动模糊填充横屏画面、烧录标题与字幕、响度标准化，并给切… | `LICENSE`, `scripts` |
| 亚马逊 A+ 图文模块 | `amazon-a-plus` | 1 | Plan and generate Amazon A+ Content / Premium A+ module images (970×600 header, 970×300 … | 仅 `SKILL.md` |
| 亚马逊白底主图 | `amazon-white-background` | 1 | Create an Amazon-compliant white-background main image (pure #FFFFFF background, product… | 仅 `SKILL.md` |
| 模特试穿图 | `model-try-on` | 1 | Dress a model in a real garment or accessory from a flat-lay, hanger or mannequin photo … | 仅 `SKILL.md` |
| 商品多角度套图 | `multi-angle-set` | 1 | Generate a consistent multi-angle product image set (front, back, left/right side, top, … | 仅 `SKILL.md` |
| 商品短视频广告 | `product-video-ad` | 1 | 商品短视频广告。卖点 → 分镜脚本 → 分段生成 → 拼接加字幕成片。当用户说「做条广告」「短视频」「投流素材」「分镜脚本」「带货视频」时使用。 | 仅 `SKILL.md` |
| 卖点转化主图 | `item-selling-point` | 1 | 商品图生成带文案排版的转化主图。商品图 + 卖点 → 带中文文案的电商主图。当用户说「主图」「加卖点文案」「转化图」「促销图」「主图文案」时使用。 | 仅 `SKILL.md` |
| 详情页长图模块 | `item-detail` | 1 | 生成带中文排版的详情页模块。商品图 + 卖点 → 可直接上架的详情页图文模块。当用户说「详情页」「做详情图」「商品描述图」「详情页模块」时使用。 | 仅 `SKILL.md` |
