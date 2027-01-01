# 社区来源插件合入 Youth 官方市场

2027-01-02：Youth 客户端先隐藏上游社区来源 `openvetta/vetta-community`（不再作为内置来源注册），把社区索引中的 4 个插件合入 Youth 官方市场（本仓库）。

## 上游来源

| 来源 | 仓库 | 分支/提交 | 其他 |
| --- | --- | --- | --- |
| 社区索引 | `openvetta/vetta-community` | `plugins-index` @ `d4d298bea950917c5041e7d7efc7c5b6242949c2` | marketplaceVersion `20261231.0632-a513bdad42ea` |
| 插件源码 | `openvetta/plugins` | `main` @ `c43d1773695022d9b318fc9847527eac95c51abc` | Apache-2.0（根 LICENSE 随各插件复制） |

## 合入清单

| 插件 slug | 名称 | 上游版本 | 上游制品 sha256（社区索引） | 本地目录 | 分类 | minAppVersion |
| --- | --- | --- | --- | --- | --- | --- |
| `dbx-mcp` | DBX | 0.1.0 | `6e9ad8efbedacbc5699bfc0353f5bf570e5646eb305d2d0edde3fb3c11ed91ac` | `abilities/plugins/dbx-mcp` | Developer & Data / 开发与数据 | 0.6.68 |
| `docker-console` | Docker | 0.2.0 | `ea3cbc2b8522d875702b5981d63b98332c15bb3de553d64b25fceddd07d76634` | `abilities/plugins/docker-console` | Developer & Data / 开发与数据 | 0.6.68 |
| `saved-prompts` | Saved Prompts / 常用提示词 | 0.1.1 | `6019cdf7e4cfb5c44d459a668dc1fb8709e8392971e6c30d43de2535467b2a97` | `abilities/plugins/saved-prompts` | Productivity & Growth / 效率与成长 | 0.6.68 |
| `vercel-console` | Vercel | 0.1.0 | `ed10446d5b11d63ea79073c610023c5a6479e579cabf7b31539622a6af2f38b9` | `abilities/plugins/vercel-console` | Developer & Data / 开发与数据 | 0.6.68 |

机器可读的来源清单见 [`community-plugins-import.json`](community-plugins-import.json)。

## 适配内容

- **品牌**：展示文案、README、AGENTS、locales、`plugin.json` 与可见源码文案中的 Vetta / Vetta 团队改为 Youth / Youth 团队；系统版本要求由 Vetta 0.6.79 调整为 Youth 0.6.68（上游 0.6.79 → Youth 0.6.68 对账版本）。技术标识（`@vetta-org/*`、`vetta-plugin`、`VETTA_*`、slug）保持不变。
- **展示层**：新增 `ability.json` + 双语 `detail.json` / `detail.zh.json`（取自插件 README 的用户说明，不引用社区索引）；分类映射到 Youth 官方 11 分类体系；图标沿用上游 PNG（`icon.png` / `assets/icon.png`）。
- **包与基线**：包名改为 `@vetta-marketplace/<slug>`；`devDependencies` 对齐市场 SDK/构建基线（`@vetta-org/plugin-sdk ^0.3.33`、`plugin-cli ^0.1.14`、`plugin-vite ^0.2.8`、`ui ^0.1.9`，`theme-ui` 保持上游 `^0.8.0`）；锁文件已更新。业务实现、权限、命令与 `pluginApiVersion`（`^2.0.0` / `^2.23.0`）保持不变。
- **版本**：首次上架沿用上游版本（`dbx-mcp 0.1.0`、`docker-console 0.2.0`、`saved-prompts 0.1.1`、`vercel-console 0.1.0`），不额外递增；由发布 CI 生成新的 .vettapkg。
- **`minAppVersion` 与候选提交**：四个插件统一写 Youth 线宿主落地版本 `0.6.68`（对应上游 v0.6.79），并在 `.vetta/publish.json` 的 `candidateAppCommits` 钉定 `0.6.68` → `28255bc03a3b4210e4e3cc1dc00ca93c9370c5f8`。
- **顺带修复**：`remotion-best-practices/ability.json` 的详情 meta 使用非法 key `upstream`，会让客户端整源校验失败；改为自定义 `{ "label": "Upstream", ... }`，版本 1.1.0 → 1.1.1（同批唯一的既有能力分发变更）。

## 防止以后合并上游时丢失

上游官方市场 `openvetta/vetta-official-marketplace` 已经把 Docker 等能力迁往社区仓库，后续合并上游官方市场时可能再次出现「下架 / 删除」这些 slug 的提交。按以下规则处理：

1. 合并 `vetta-marketplace/main` 时，**不要**跟随上游删除或下架本清单中的四个 slug（`dbx-mcp`、`docker-console`、`saved-prompts`、`vercel-console`）。冲突时保留本仓库的索引条目、包目录与能力版本；只在确有上游新版本时按第 2 条升级。
2. 这四个插件的更新来源是 `openvetta/plugins`（tag 形如 `<slug>-vX.Y.Z`）。同步新版本时：对比 `openvetta/plugins` 与 [`community-plugins-import.json`](community-plugins-import.json) 记录的版本；复制变更到对应目录后，按本仓库 `AGENTS.md` 与 [`upstream-merge.md`](upstream-merge.md) 完成品牌、展示层、SDK 基线与版本一致性适配（首次上架沿用上游版本；后续变更按市场版本规则递增一次版本），同步更新 `plugin.json` / `package.json` / 锁文件 / `ability.json` / 索引条目与本记录。
3. `tests/community-plugins.test.mjs` 锁定四个 slug 的登记、来源记录与 metadata 规则；下线任一插件必须同步修改记录和测试并写明原因，避免被当作普通上游下架误删。
4. 客户端仍可后续按需重新启用 `vetta-community` 来源，但当前先不注册；插件默认全部从 Youth 官方市场分发。
5. 每次同步后更新本文档与 [`community-plugins-import.json`](community-plugins-import.json) 的上游 commit / 版本 / 日期。