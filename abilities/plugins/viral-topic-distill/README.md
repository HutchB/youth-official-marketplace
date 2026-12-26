# Viral Topic Workbench

Youth plugin for viral-topic discovery and remake: a workbench UI, a 47-skill on-demand agent skill library, seven agent tools (including the one-call `viral_pipeline` full workflow), and an image-post canvas.

- Activity tab (`viral-topic`) renders the viral-topic-distill style workbench (the sidebar workspace view has been removed).
- Collects public posts from YouTube / TikTok / Reddit / X / Xiaohongshu / Douyin / Bilibili / WeChat Channels via host `network.request` (show the call log when a source is unavailable).
- Uses the host's configured text model (`ctx.ai`) for topic synthesis and remake planning, and the host's connected image/video providers (`ctx.media`) for covers, storyboard frames and clips. No plugin API key.
- Bundles 199 community template metadata entries and 5 generic structure templates, plus the real sample run from viral-topic-distill.
- Skills: `agent/skills/viral-topic-distill` (main routing skill) plus 46 on-demand topic skills (`viral-asset-architecture`, `viral-video-motion`, `viral-video-step-0-machine`, ...) under `agent/skills/`; each topic has its own `SKILL.md` and description so the agent loads only the one it needs. See `agent/skills/viral-topic-distill/references/index.md` for the topic index and `references/tools-map.md` for script tooling.
- Scripts: `scripts/build-viral-template-catalog.mjs` and `scripts/viral-tools/` (font library audit, thread budget, cue timing check, effect catalog, ASR/OCR/TTS media adapters).
- Agent tools: `viral_pipeline`（一句话自动填表 → 搜集 → 选题 → 封面/图文 → 复刻方案 → 生成媒体 → 落盘交付并渲染到界面）, `viral_collect`, `viral_topics`, `viral_templates`, `viral_remake_plan`, `viral_generate_media`, `viral_history`. Skill: `viral-topic-distill`.

## Development

```bash
npm install
npm run check
npm test
npm run build
```

Design system: [design.md](design.md).

## License

This plugin is released under the MIT License (see [LICENSE](LICENSE)). Bundled skill documents, template metadata and adapted tooling derive from Popost (Copyright © 2026 CLIPCAT AI LTD) under the Popost License (Apache License 2.0 with additional terms); the full license text and third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Sample data derives from viral-topic-distill (MIT, lonely-dance-lab).
