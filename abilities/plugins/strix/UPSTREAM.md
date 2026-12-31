# Strix upstream baseline

- Upstream repository: `https://github.com/usestrix/strix`
- Consumer skills: synced from v1.8.1 (2026-12-11) into `agent/skills/` (9 skills, copied verbatim except the local presentation icon metadata on `penetration-testing-with-strix`).
- Host reimplementation baseline: TUI and the 40-tool host-agent surface were reviewed against upstream 0.7.0 (`AGENTS.md`, ADR 0003/0006/0009). This plugin deliberately does **not** run upstream's Python agent loop, its `STRIX_LLM` credentials, or its multi-agent orchestration; the host conversation is the only AI loop and the TypeScript service owns the sandbox, ledger and MCP surface.
- Upstream v1.8.1 additions such as effort-based model routing, live prompt history and agent-graph orchestration depend on that upstream loop and are not ported as skill text alone. If a future host capability makes one directly applicable, implement it in `src/service/` + `src/agent/strix-tools.ts` with tests rather than adding a second model/credential.
- License: Apache-2.0 (upstream); icon is the upstream mark. Do not copy upstream files outside `skills/` into the plugin root without reviewing the host adaptation boundary.
