# Attribution

- Workbench UI, data model and sample data are derived from [viral-topic-distill](https://github.com/lonely-dance-lab/viral-topic-distill) (MIT License, Copyright (c) 2026 lonely-dance-lab).
- Remake workflow, target-platform presets and bundled template catalog metadata are derived from [Popost](https://github.com/PopostAI/popost) by CLIPCAT AI LTD (Apache-2.0 with additional terms; see Popost LICENSE/NOTICE).
- The plugin icon is the official Popost brand mark (gradient rounded square with the white P symbol) from Popost (CLIPCAT AI LTD, https://static.popost.ai/readme/brand/logo-horizontal-light-1d5f84bd6682.svg), cropped to its mark. No upstream project screenshots are bundled. The workbench hero banner uses the Unsplash photo `photo-1620121692029-d088224ddc74` (https://images.unsplash.com/photo-1620121692029-d088224ddc74) under the Unsplash License; other UI artwork is original.

## 同步记录

- 数据源 `lonely-dance-lab/viral-topic-distill` 参考 HEAD `819fabae`（2026-12-24）。
- Popost 参考版本已更新到 v4.6.37（2026-12-30）；本轮人工移植了 4.6.35–4.6.37 的声线设计/统一、多片段角色先定声线、参考原声默认不复制、无声成片门禁、封面帧与语音类型判定、参考图带字检查、内容拒绝排查及 ASR 不校验音色等规则到中文 skills；Popost CLI 专有的 `voice design` / `voice sample` 命令在 Youth 中对应能力可用时使用，没有对应宿主能力时只保留方法、不得伪造执行。尚无自动 pin/同步脚本。
