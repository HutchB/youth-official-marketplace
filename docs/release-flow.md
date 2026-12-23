# 发布与分发流程

本文记录 Youth 能力市场从源码到用户安装的完整链路，以及 Gitee 国内镜像的同步方式与防回归检查。

## 1. 角色与分支

| 位置 | 角色 |
| --- | --- |
| GitHub `HutchB/youth-official-marketplace` `main` | 源码事实源，所有开发与提交在这里 |
| GitHub Actions `Publish ability marketplace` | push `main` 后自动构建、校验、发布 |
| GitHub Releases `plugin-<slug>` | 不可变插件包 `.vettapkg`（Actions 上传，版本只追加） |
| GitHub `gh-pages` | Actions 生成的索引 `.vetta/marketplace.json` 与展示资源 |
| Gitee `ztq772244/youth-official-marketplace` `main` | 源码镜像（快进同步） |
| Gitee `release-assets` | Gitee 独有分支，镜像全部 `.vettapkg` 与插件运行时资产（如 `xiaohongshu-service.zip`） |
| Gitee `gh-pages` | 国内客户端默认源：展示内容与 GitHub `gh-pages` 一致，但 `.vetta/marketplace.json` 的 `artifact.url` 全部改写为 Gitee raw 地址 |

## 2. 当前流程（端到端）

```text
开发者 push GitHub main
        │
        ▼
GitHub Actions: check → build → tests → verify
        │
        ├─► 上传 .vettapkg 到 GitHub Releases（plugin-<slug>，不可变）
        └─► 推进 GitHub gh-pages（marketplace.json + 展示资源）
        │
        ▼
本地执行 node scripts/sync-gitee-mirror.mjs
        ├─► 快进同步 Gitee main
        ├─► 下载缺失的 .vettapkg（校验 sha256）并推到 Gitee release-assets
        ├─► 以 GitHub gh-pages 为底生成 Gitee gh-pages：
        │     改写全部 artifact.url → https://gitee.com/ztq772244/youth-official-marketplace/raw/release-assets/<文件>
        │     内容变化但版本未推进时自动推进 marketplaceVersion
        ├─► 抽检插件包与运行时资产：按客户端方式从 Gitee 下载并核对 sha256
        ▼
用户端 Youth
        ├─► 默认市场源：Gitee gh-pages（拉索引与展示快照）
        ├─► 安装/升级插件：按索引里的 artifact.url 从 Gitee raw 下载 .vettapkg，校验 sha256
        └─► 插件运行时资产（如小红书服务包）：按 runtime-lock.json 的 Gitee 地址下载并校验 sha256
```

要点：

- 客户端内置源固定为 Gitee `gh-pages`（`OFFICIAL_MARKETPLACE_REPOSITORY`），所以**索引与插件包都必须能从 Gitee 获取**。
- 客户端下载插件包只校验 https URL + `sha256`，不限制域名；Gitee 索引改写 `artifact.url` 后**现有 App 无需升级**。
- 插件包不放进 `gh-pages`：客户端拉取整个 `gh-pages` 归档有 25MB 上限（当前约 7MB），因此单独放 `release-assets` 分支。
- Gitee `raw` 路由把 `packages` 当保留路径（会 404），分支名使用 `release-assets`。
- Gitee `gh-pages` 与 GitHub `gh-pages` 的树**有意不完全一致**：仅 `.vetta/marketplace.json` 被改写（URL 与可能推进的版本号）。
- 当前 Gitee 同步由维护者在本地执行脚本完成，尚未接入 GitHub Actions（Actions 没有 Gitee 推送凭据）。

## 3. 每次发布后的同步与检查

前提：本地已配置 GitHub 与 Gitee 两个 remote，并有 Gitee 推送权限。

```bash
cd <本仓库>
node scripts/sync-gitee-mirror.mjs          # 可加 --dry-run 先看计划
```

必须看到脚本输出：

- `packages: ...`（新增镜像数量，或已是最新）
- `gh-pages: <marketplaceVersion> ...`（或已是最新）
- `verify: https://gitee.com/.../raw/release-assets/<文件> 可下载且 sha256 一致`（运行时资产与抽检插件包）

校验 Gitee 索引里没有 GitHub 下载地址：

```bash
git fetch gitee-youth-official-marketplace
MSYS_NO_PATHCONV=1 git show gitee-youth-official-marketplace/gh-pages:.vetta/marketplace.json \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const urls=[];const walk=v=>{if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object'){if(v.artifact?.url)urls.push(v.artifact.url);Object.values(v).forEach(walk)}};walk(j);console.log(j.marketplaceVersion,'github:',urls.filter(u=>u.includes('github.com')).length,'gitee:',urls.filter(u=>u.includes('/raw/release-assets/')).length)})"
```

预期 `github: 0`，`gitee` 等于全部插件包数量。客户端已缓存旧索引时，在「能力来源」里对 Gitee 源手动刷新一次。

## 4. 如何防止再发生

1. **每次 Actions 发布成功后必须执行 `node scripts/sync-gitee-mirror.mjs`**，并把输出中的 `verify: ... 可下载且 sha256 一致` 作为发版必过项。脚本在缺包、摘要不符、下载校验失败时会直接报错退出，不会出现「索引已更新但包没镜像」。
2. **同版本内容变化必须推进 `marketplaceVersion`**：客户端会拒绝「同版本但归档字节不同」的索引。脚本会自动检测并推进 Gitee 侧版本号；不要手工编辑 `gh-pages`。
3. **运行时资产纳入镜像**：`abilities/**/runtime-lock.json` 里的下载地址必须指向 Gitee 镜像；`tests/marketplace.test.mjs` 有回归测试禁止其出现 `github.com` 地址。同步脚本会从 `main` 读取所有 `runtime-lock.json`，校验对应资产已存在于 `release-assets` 并抽检下载。若未来新增/更新运行时资产，需先把文件放入 Gitee `release-assets` 分支（或先保留 GitHub 地址让脚本自动镜像后再改回 Gitee 地址）。
4. **展示链接与品牌检查**：`tests/marketplace.test.mjs` 会拦截上游 `Vetta` 残留；展示链接统一指向 `HutchB/youth-official-marketplace`，见 [上游合并清单](upstream-merge.md)。
5. **可选：彻底免人工**。给 GitHub 仓库配置一个可推送 Gitee 的凭据（如 Gitee 私人令牌），在 `publish-marketplace.yml` 的 publish job 之后增加同步步骤调用 `node scripts/sync-gitee-mirror.mjs`；需要先把凭据写入 Actions secrets 并配置 Gitee remote 认证。在此之前保持本地手动执行。
6. **长期抗风险**：如果 Gitee 本身访问也不稳定，可把 `release-assets` 再镜像到对象存储/CDN；只需把同步脚本的 `rawBase` 前缀换成 CDN 地址并重写索引，分发入口逻辑已解耦。

## 5. 常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 索引能同步但插件下载失败（超时/无法访问 github.com） | Gitee 索引未改写 `artifact.url`，仍指向 GitHub Releases | 执行 `node scripts/sync-gitee-mirror.mjs` 并确认输出 `github: 0` |
| 客户端提示同版本归档字节变化 | Gitee `gh-pages` 内容变了但 `marketplaceVersion` 未推进 | 用同步脚本重建索引（自动推进版本），不要手工改 `gh-pages` |
| 小红书插件安装时下载服务包失败 | `runtime-lock.json` 仍指向 GitHub，或 `network.allowedHosts` 未包含 Gitee 重定向域名 | 指向 Gitee `release-assets` 地址，白名单包含 `gitee.com` 与 `raw.giteeusercontent.com` |
| Gitee raw 地址 404 | 分支名为保留路径 `packages`，或文件不在 `release-assets` | 使用 `release-assets` 分支并确保同步脚本 `packages`/`verify` 通过 |
