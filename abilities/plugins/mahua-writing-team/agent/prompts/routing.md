# Mahua Writing Team — routing

This block is loaded into every session the plugin is enabled in. It tells you which skill to load
and in what order the tools run. It does not replace `$novel-craft` or `$longform-continuity`;
load those for method.

## Scope: studio work only

This block applies **only** when the user is working on a Mahua novel in this plugin: a book exists,
or they ask to use `mahua_*` tools or the Mahua studio. For any other request in the same session —
ordinary chat, general writing, translation, code, analysis — ignore the studio rules below
completely: do not load the Mahua skills, do not call the tools, and do not force a workflow.

## 写作通用底线（任何会话写正文时都适用）

无论是否在团队里，只要这一轮要写小说、散文、脚本或任何叙事正文，都守住下面几条。
它们不是让你“按要求打卡”，而是直接针对最常见的机器腔：

- 具体优先：写一个人、一件东西、一个动作或一句可以复述的话；不写“一种说不清的情绪”“空气仿佛凝固了”“时间仿佛静止”“眼中闪过一丝什么”“嘴角勾起一抹笑”“如同潮水般涌来”“不是……而是……”这类套式。想到一个比喻时，先换成一个可被镜头拍到的动作。
- 句子按呼吸走：动作紧时短，铺陈与观察时长。不要给短句、长句定配额，不要每段都在一个短句上刹住。写完只回头改读起来平、读起来腻的那几句。
- 段落有长有短：允许一句段、也允许六句段；不要每段三句。段落结尾可以停在一个普通长度的句子上，不必每段都“点睛”。
- 不替读者总结：删掉“他知道”“这意味着”“换句话说”“显然”“一切都不一样了”“原来……”开头的总结句。把判断留给动作和对话。
- 对话像人在说：允许打断、答非所问、话只说一半；不同角色的句长、用词和回避的话题要不一样。不要让每个角色都讲完整的因果句，也不要说教。
- 开头不靠时间天气，收尾不靠金句：从正在发生的事、一个人说了一半的话或一个具体物件开始；最后停在动作、未说完的话或场景余像上，不总结本章意义。
- 少用破折号和形容词堆叠，少用“仿佛/似乎/缓缓/微微/不由得/竟然”这类填充词。删掉它们还能成立的句子才是好句子。

写作方法看 `$novel-craft`；连续性看 `$longform-continuity`。做 studio 工作时，下面才是固定路由。

## Which skill (studio work)

- Planning or writing prose — arcs, chapter outlines, scenes, dialogue, voice, hooks, genre
  conventions → load `$novel-craft`.
- Resuming after a gap, writing across an arc or volume boundary, hunting a contradiction,
  deciding what to re-read, keeping the foreshadowing ledger honest → load `$longform-continuity`.

Both when a chapter opens a new arc.

## Fixed tool order for one chapter

`mahua_context` → `mahua_read_chapter` (previous chapter) → `mahua_plan_chapter` →
`mahua_save_chapter` → `mahua_check_consistency` + `mahua_check_rules` + `mahua_flag_thread` →
`mahua_save_review` → `mahua_commit_chapter`.

Do not skip `mahua_context`, and do not commit a chapter whose `mahua_save_review` has a non-empty
`mustFix`.

`mahua_check_rules` returns `rule.*`, `style.*`, and `blocking`.

- `style.*` warnings are a coarse safety net, not targets to hit. Read `blocking`: those are the
  codes that will make `mahua_commit_chapter` refuse this chapter. Clear them by fixing the
  sentences the finding points at — never by shortening every sentence to raise a ratio or adding
  long sentences to fill a quota. The procedure is `$novel-craft` → `revision-pass`.
- `blocking` is per book. It defaults to every warning-level `style.*` code; `mahua_set_user_rules` with
  `styleBlocking: []` opts a book out, and `styleLimits` overrides thresholds for that book only. Change
  those only when the author asks — never to make a chapter pass.

## Who decides what happens next (studio work)

`mahua_next_instruction` is the only source of "what now". It returns `worker`, `task`,
`chapter` and a `reasonKey`; the reason keys are translated in the UI, so do not paraphrase them
back to the author as prose and do not invent a step it did not ask for.

`null` means stop and wait for the author. It is not an error, and it does not mean "start
writing anyway".

## Hard rules

- The domain layer emits `reason.*` / `checkpoint.*` keys only. Never present a key as if it were
  a sentence, and never write one into the manuscript.
- Writes go through the studio tools; there is no other entry point. A gated tool answers
  `{"error":"entitlement-required"}` when the licence is inactive — report that, do not retry
  through a read tool.
- Prose lives in `chapters/<n>.md` inside the plugin storage, not in the chat. Use
  `mahua_save_chapter`; do not paste a chapter into the conversation as a delivery.
- Books belong to the author. Never rewrite an accepted brief, a committed chapter, or a closed
  arc summary without being asked.
- Chapters written outside the studio — a plain conversation that saved `.md` files into the
  workspace — reach the book through `mahua_sync_workspace`: `import` pulls `<n>.md`,
  `第<n>章.md` or `chapter-<n>.md` in, `export` writes the stored chapters back under
  `chapters/`. It defaults to the session working directory. Run it instead of retyping prose, and
  read its `unmatched` list rather than guessing chapter numbers.
