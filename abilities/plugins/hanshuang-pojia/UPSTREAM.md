# 上游快照与技能库溯源

`agent/skills/` 随包的 171 个技能文件移植自寒霜破甲工具便携版内的
`hanshuang-pojia-2.0/resources/seep-kit/Tool/skill/`（`seep-kit/VERSION` = `1.6.0`）。
该工具链是离线随包分发物，截至 2026-12-31 未发现可公开访问的上游仓库、Release 或可固定
commit；因此这里不写伪造的 URL/commit，只记录可复核的本地快照事实与校验方法。

| 项 | 值 |
| --- | --- |
| 来源快照 | `resources/seep-kit/Tool/skill/`（app 包版本 4.5.0，seep-kit 1.6.0） |
| 技能文件 | 171 个，2,479,685 字节 |
| 逐文件清单 | `spec/skill-library.sha256`（171 行） |
| 回归守卫 | `src/test/knowledge/skill-library.test.ts` |
| 清单校验 | `node scripts/sync-skill-library.mjs --check` |
| 实际文档复核 | `node scripts/sync-docs.mjs --check`（346 篇） |
| 插件版本 | `2.17.45`（`docs/audits/upstream-parity.md` 记录对等基线 2.14.0 起的变化） |

相对上游快照的刻意差异（删除过期 `ida-reverse/`、新增 7 个 `.sh` 跨平台脚本、3 个
`SKILL.md` 的跨平台说明）记录在 `docs/reference/skill-library.md`，不要为了“逐字节一致”
回退这些兼容改动。

## 更新流程

1. 取得新版 `resources/seep-kit/`（核对 `VERSION` 与 app 版本），先人工 diff `Tool/skill/`
   与 `Tool/docs/`；把有变化的文件合并进 `agent/skills/` 与 `src/content/docs/`，保留上述差异。
2. 更新 `docs/reference/skill-library.md` 的来源快照/文件数/字节数与 `docs/audits/upstream-parity.md`
   的版本记录。
3. 运行 `node scripts/sync-skill-library.mjs` 重算 `spec/skill-library.sha256`，
   再运行 `node scripts/sync-docs.mjs`、`node scripts/sync-skill-library.mjs --check`、
   `node scripts/sync-docs.mjs --check`、`npm test` 与 `npm run build`。
4. 同步提升 `ability.json` / `plugin.json` / `package.json` / `package-lock.json` /
   `.vetta/marketplace.source.json` 的版本后再提交，不要覆盖不可变的已发布版本。
