# 工程文档目录

> 这份索引回答两件事：**要改某处该读哪篇**、**一份文档该放哪**。
> 使用者读的手册不在这里——它们随包发布，见下文「不在 `docs/` 里的东西」。

## 按功能域找（先看这张表）

每个功能域一个目录，目录里固定两份：`usage.md`（怎么用：什么时候用它、会拿到什么、分寸在哪、坑在哪）
和 `dev.md`（怎么改：代码入口、实现约定、失败怎么读、测试在哪）。

| 功能域 | 一句话 | 用 | 改 |
| --- | --- | --- | --- |
| 静态体检 / 反汇编 | 这是什么、里面有什么、这个函数在干什么 | [usage](domains/triage-and-disasm/usage.md) | [dev](domains/triage-and-disasm/dev.md) |
| Android / APK | DEX 索引、反编译、签名、动态脱壳 | [usage](domains/android/usage.md) | [dev](domains/android/dev.md) |
| 案卷 / 先例 / 战例工程 | 一次评估怎么立项、留证、交付 | [usage](domains/cases/usage.md) | [dev](domains/cases/dev.md) |
| 知识库与检索 | 292 篇随包文档、清单、payload 种子 | [usage](domains/knowledge/usage.md) | [dev](domains/knowledge/dev.md) |
| 工具链 / 权限 / 宿主边界 | 探测、装什么、哪些事要宿主批准 | [usage](domains/toolchain-and-limits/usage.md) | [dev](domains/toolchain-and-limits/dev.md) |
| 对话侧注入 | 路由、形态读数、等价入口、提示词母本 | [usage](domains/dialogue-and-routing/usage.md) | [dev](domains/dialogue-and-routing/dev.md) |
| 报告 / 版本 / 发布 | 四节报告、bump、市场构建 | [usage](domains/reporting-and-release/usage.md) | [dev](domains/reporting-and-release/dev.md) |
| 工作台面板 | 15 页界面、状态、自检页 | [usage](domains/workbench-panel/usage.md) | [dev](domains/workbench-panel/dev.md) |
| 外部 MCP 服务器 | 插件不需要 MCP；IDA / 浏览器 / JS 逆向要不要装 | [usage](domains/mcp-and-external-servers/usage.md) | [dev](domains/mcp-and-external-servers/dev.md) |

`usage.md` 面向「装了插件要拿它干活的人」，讲触发方式、产出形状、什么时候够用什么时候不够。
`dev.md` 面向「改这个域的人」，讲代码入口、约定与测试。两份都**不含版本号**，也不记某一天的排查过程。

## 按权威性找（第二根轴）

模块是「按功能」；下面这张表是「按能不能被信任」——两者不冲突，一篇文档同时属于一个模块和一类权威。

| 目录 | 收什么 | 谁读 | 会不会过期 |
|---|---|---|---|
| `domains/` | 按功能域的两份：`usage.md` 怎么用 / `dev.md` 怎么改 | 使用者 + 改代码的人 | 功能变了就改 |
| `contract/` | 必须遵守的规则 | 改代码、写案例的人 | 改规则时同步改 |
| `reference/` | 人读的事实叙述（来源、区别、清单解读） | 人 | 事实变了就必须改 |
| `audits/` | 带版本与时点的一次性报告 | 人 | 会，标题里写着版本 |
| `../spec/`（在 `docs/` 外） | **被代码解析的产物**：哈希清单、对账表 | 测试与脚本 | 事实变了、生成物过期就红 |
| `audits/` | 带版本与时点的一次性报告 | 人 | 会，标题里写着版本 |

分类轴是**拿它干什么**，不是主题。「工具链」一个主题就横跨四处：`../spec/toolchain-parity.md` 是人工逐条
判定的对账表（测试数它三档行数），`audits/toolchain-bundling.md` 是 2.8.0 那天的观察，
`reference/` 里是给人读的来源叙述，`src/domain/toolchain/` 是当时的处置。
三者过期方式不同，混在一起就会在改代码时误信旧报告。

## `contract/` — 必须遵守的

- [case-library.md](contract/case-library.md) — 案件契约与战例库。上游 `case-init.ps1` 的九节契约怎么由
  `init_task` 逐节产出、先例机制的三个来源怎么分工、`search_cases` 怎么排序。**改案件相关代码前读这一篇。**
- [case-corpus.md](contract/case-corpus.md) — 案例语料编写契约。新增一个先例包要交哪些文件、哪些东西
  不能进语料、`signals` 怎么写、自检命令是什么。**写案例的人读这一篇，不用读代码。**

## `../spec/` — 被代码解析的产物
这一组不在 `docs/` 里，因为它们的读者不是人。判定标准：**删掉它，有没有代码会失败**。


- [toolchain-parity.md](../spec/toolchain-parity.md) — 42 项工具逐条判定：探测（占一个授权位）、建议
  （零权限）、不做（写明原因）。`src/test/tool-index.test.ts` 打开它数三档行数，跟 `tool-index.json`
  对账。改这里要同时改 catalog 与 json，三者不一致会红。
- [skill-library.sha256](../spec/skill-library.sha256) — 171 个随包技能文件的逐文件哈希；
  `src/test/knowledge/skill-library.test.ts` 逐行复算。

## `reference/` — 人读的当前事实

- [prompt-templates.md](reference/prompt-templates.md) — 可直接粘贴的提问模板（lab 前缀、占位符规则、
  哪些问法不改变判定）。
- [injection-targets.md](reference/injection-targets.md) — 九个注入目标 × 四种形态、四个提示词包、
  标记与状态文件的命名。改 `src/domain/inject/` 时同步改这里。

## `audits/` — 写在那一天的结论

读之前先看标题里的版本号：它们记录的是当时的对照结果，之后版本前进了，结论可能已经不成立。

- [upstream-parity.md](audits/upstream-parity.md) — **主对等报告**（合并了原来五份）：2.9.3 → 2.13.1 → 2.14.0 三代基线、
  逐能力点对照、310 MB 拆账、31 个脚本归宿、14 条战例工程的跨 OS 落地、三处卡点与四项偏差。
  先读它的 §2–§3（现在对等不对等），§9 是已被后续轮次修正的早期结论，保留为可查。
- [toolchain-bundling.md](audits/toolchain-bundling.md) — 2.8.0：插件到底带不带工具链，与 2.0 便携版逐项对照；
  「自带」分三层（随包制品 / 运行时获取 / 安装动作），混看是误判的根源。
- [refusal-scope-router.md](audits/refusal-scope-router.md) — 2.13.1：「范围路由」写成划界的一次错误设计，**已推翻**，
  取代者是 `src/domain/target-shape.ts`（只读形态、只附加入口）。
- [win-defender-triage-2.9.8.md](audits/win-defender-triage-2.9.8.md) — 2.9.8：Defender 报毒的定性排查，
  顺带记了 2.9.6 文档加载机制的返工（`import.meta.glob` → 纯文本静态资源）。

新增一篇照同样写法：**文件名或首行带版本，正文第一段写清时点、被测对象、对比对象**。别写成「当前状态」——
那种东西属于 `domains/*/dev.md` 或 `reference/`。

## 决策记录的边界

决策记录不参与工程文档之间的相互引用：`docs/` 下的契约、事实表、审计报告只指向**代码、测试与彼此**，
不把决策编号当作依据。理由很实际——决策会改、会取代、会重写，而契约与事实表必须能单独读通；
一旦把「见某某决策第几条」写进契约，读代码的人就得多跳一个文档才能确认现状。

`plans/` 是 2.0 对标时期的施工计划，工作完成即失效，保留只为追溯当时怎么排的；**不要在这里加新计划**。

## 不在 `docs/` 里的东西

- **被代码解析的产物**：`spec/`（插件根）。判定标准就一句：删掉它，有没有代码会失败。
  哈希清单与对账表放那里，散文留在这里。`node scripts/check-docs-deps.mjs --strict` 会拦住方向错了的迁移。

- **使用者手册**：`src/content/docs/manual/`（含 [PANEL-HANDBOOK.md](../src/content/docs/manual/PANEL-HANDBOOK.md)
  面板 15 页逐页说明，以及部署、反调试、IDA、合规中继等）。它们随 `.vettapkg` 发布，面板「文档」页
  按需 fetch。`docs/` 下的工程文档**不进包**——随包只发 `dist/`，所以给使用者看的东西必须放在
  `src/content/docs/` 下才有机会被读到。
- **知识库 / 工具文档 / 案例原文**：`src/content/docs/{kb,kit-docs,cases}/`，由 `scripts/sync-docs.mjs`
  建索引、`src/features/workbench/services/docs.ts` 在运行期读取。
- **含绝对用户路径的排查记录**：一律留在 `docs/`。`scripts/lib/precedent-package.mjs` 的 `ABSOLUTE_PATH`
  会把 `src/content/docs/` 下带 `/Users/…` 或 `C:\Users\…` 的正文判为不合格，迁过去就直接失败。

## 新增一篇时怎么放

1. 它讲的是**某个功能现在怎么用 / 怎么做**？→ `domains/<域>/` 的 `usage.md` 或 `dev.md`，并在上面的域表里挂一行。
2. 它是**必须遵守的规则**，还是**在某个版本上观察到的结果**？规则 → `contract/`；观察 → `audits/`（带版本号）。
3. **代码或测试会读它吗？** 会 → `reference/`，必须贴着解析它的那段代码写，改动一起改。
4. 只有**做决定的时候**才需要看？→ 本插件根目录的 `docs/adr/`（不在本目录，也不参与上述分类）。
5. 都不像，而且读者是「装了插件不知道怎么用」的人 → `src/content/docs/manual/`，不属于这里。

## 迁移记录

2026-10 按权威性重排过一次；2026-10-29 加了一层「按功能域」的导览；同日把 `modules/*.md` 整成
`domains/<域>/dev.md`，并给每个域补了 `usage.md`。

| 旧路径 | 新路径 |
|---|---|
| `docs/case-library.md` | `docs/contract/case-library.md` |
| `docs/case-corpus.md` | `docs/contract/case-corpus.md` |
| `docs/toolchain-parity.md` | `spec/toolchain-parity.md`（曾短暂在 `docs/reference/`） |
| `docs/toolchain-bundling.md` | `docs/audits/toolchain-bundling.md` |
| `docs/upstream-parity-audit-2.9.3.md` | 并入 `docs/audits/upstream-parity.md` §9 |
| `docs/audits/capability-gap-2.13.1.md` | 并入 `docs/audits/upstream-parity.md` §5.2–§5.5、§9.3 |
| `docs/audits/upstream-parity-2.14.0.md` | 并入 `docs/audits/upstream-parity.md` §4–§7 |
| `docs/audits/capability-comparison-2.14.0.md` | 并入 `docs/audits/upstream-parity.md` §2–§3 |
| `docs/audits/completion-2.14.0.md` | 并入 `docs/audits/upstream-parity.md` §7.1–§7.2、§8 |
| `docs/audits/upstream-ui-parity-2.9.8.md` | 并入 `docs/audits/upstream-parity.md` §10 |
| `docs/win-defender-triage-2.9.8.md` | `docs/audits/win-defender-triage-2.9.8.md` |
| `docs/ui-handbook.md` | `src/content/docs/manual/PANEL-HANDBOOK.md`（随包发布） |
| `docs/modules/<域>.md`（9 篇） | `docs/domains/<域>/dev.md`，并新增 `docs/domains/<域>/usage.md` |
| `docs/reference/skill-library.sha256` | `spec/skill-library.sha256` |
