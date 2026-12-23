# Gitee 镜像同步（发布后本地执行）

本仓库的发布链路是「GitHub 开发 + Actions 发布」，Gitee 仓库是国内客户端的默认能力来源。
GitHub Actions 只把生成索引推到 GitHub 的 `gh-pages`，插件包发布在 GitHub Releases，
**不会同步 Gitee**；当前由维护者在每次发布后本地运行同步脚本更新 Gitee。
完整端到端流程与防回归要求见 [发布与分发流程](release-flow.md)。

## 仓库与分支

| 远端（本仓库本地命名） | 平台 | 作用 |
| --- | --- | --- |
| `origin` / `youth-origin` | GitHub `HutchB/youth-official-marketplace` | 源码 `main` + Actions 生成的 `gh-pages` + Release 制品 |
| `gitee-youth-official-marketplace` | Gitee `ztq772244/youth-official-marketplace` | 国内分发镜像，客户端默认源 |

Gitee 侧维护三个分支：

| 分支 | 内容 |
| --- | --- |
| `main` | 与 GitHub `main` 保持快进同步 |
| `gh-pages` | 与 GitHub `gh-pages` 相同的展示内容，但 `.vetta/marketplace.json` 里的 `artifact.url` 改写成 Gitee raw 地址，`marketplaceVersion` 在内容变化时自动推进 |
| `release-assets` | Gitee 独有分支，镜像索引引用的全部 `.vettapkg` 与 `runtime-lock.json` 引用的运行时资产（如 `xiaohongshu-service.zip`），下载地址为 `https://gitee.com/ztq772244/youth-official-marketplace/raw/release-assets/<文件名>` |

为什么需要 `release-assets` 分支：

- 客户端同步市场时下载的是整个 `gh-pages` 归档，有 25MB 上限（当前约 7MB）；把 `.vettapkg`
  放进 `gh-pages` 会直接撑爆快照下载。独立分支不进入 `gh-pages` 归档。
- 客户端下载插件包只校验 https 与 `sha256`，不限制域名，因此 Gitee 索引改写 `artifact.url`
  后，现有 App 无需升级即可走 Gitee 下载。
- 分支不能叫 `packages`：Gitee 的 `raw` 路由把它当保留路径，会返回 404。

客户端默认只启用 Gitee 镜像（GitHub 镜像默认停用），所以 Gitee 落后会直接表现为用户看不到新能力
或新版本，或者索引能同步但插件包下载仍走 GitHub。推送 `main` 会触发 Actions，但不会自动更新 Gitee。

## 每次发布后的同步步骤

前提：本地已配置指向两个仓库的 remote（脚本按 URL 自动识别，也可用 `--github-remote` /
`--gitee-remote` 指定），且对 Gitee 有推送权限。

```bash
cd <本仓库>
node scripts/sync-gitee-mirror.mjs            # 可加 --dry-run 先看计划
```

脚本按顺序完成：

1. 拉取 GitHub / Gitee 的 `main`、`gh-pages`（以及 Gitee 的 `release-assets`）；
2. `main` 快进推送到 Gitee；
3. 读取 GitHub `gh-pages` 的 `.vetta/marketplace.json`，把所有 `artifact.url` 指向的
   `.vettapkg` 中 Gitee 尚缺的包从 GitHub Releases 下载并按索引里的 `sha256` 校验，再以非
   force 提交推到 Gitee `release-assets`；同时从 `main` 读取全部 `runtime-lock.json`，
   校验其引用的运行时资产已存在于 `release-assets`（缺文件会报错提示补齐，若仍指向 GitHub
   Release 则自动镜像并告警）；
4. 以 GitHub `gh-pages` 的树为基础，改写 `.vetta/marketplace.json` 的 `artifact.url` 为
   Gitee raw 地址，基于 Gitee 当前 `gh-pages` tip 生成树同步提交并推送；
   - 若改写后内容与 Gitee 上次已同步内容（除版本号外）不同，而 GitHub 的
     `marketplaceVersion` 没有比 Gitee 当前版本更新，脚本会推进 `marketplaceVersion`，
     满足客户端「同版本归档字节必须一致」的校验；
   - 重复执行是幂等的：没有新内容时不会产生新提交；
5. 抽检镜像资产（运行时资产与一个插件包），按客户端同样的方式从 Gitee 下载并核对 `sha256`。
   输出中的 `verify: ... 可下载且 sha256 一致` 是发版必过项。

两边 `gh-pages` 的历史仍然分叉（`2026.11.09-1` 之后各自生成过发布提交），脚本不使用
force push，而是以 Gitee 当前 tip 为父提交、生成树同步提交，对 Gitee 是快进。

## 校验

```bash
git fetch gitee-youth-official-marketplace

# Gitee 索引里不应再有 GitHub 的插件包地址，版本与能力数量如下
MSYS_NO_PATHCONV=1 git show gitee-youth-official-marketplace/gh-pages:.vetta/marketplace.json \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const urls=[];const walk=v=>{if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object'){if(v.artifact?.url)urls.push(v.artifact.url);Object.values(v).forEach(walk)}};walk(j);console.log(j.marketplaceVersion,j.abilities.length,'github urls:',urls.filter(u=>u.includes('github.com')).length,'gitee urls:',urls.filter(u=>u.includes('gitee.com')).length)})"
```

Git Bash 的 MSYS 路径转换会把 `rev:path` 形态的参数误转成 `a\b;c\d`（报 ambiguous argument），
`MSYS_NO_PATHCONV=1` 用于关掉该转换；在 PowerShell、cmd 或 WSL 中这个前缀无效但无害。

客户端已经缓存旧索引时，在「能力来源」里对 Gitee 源手动刷新一次。

## 注意

- 只在 `main` 上开发；`gh-pages` 与 `release-assets` 是生成分支，不要手工改内容，也不要提交
  `dist/`、`node_modules/`。
- 同步前先 `git fetch` 两个远端；Gitee tip 变了会影响树同步提交的父提交。
- 不要为了省事 force push。确实需要让提交哈希完全一致时，必须先确认 Gitee 上的分叉内容可以丢弃。
- `main` 同步被拒说明 Gitee 的 `main` 有本地没有的提交，先核对再处理，不要强推。
- Gitee `gh-pages` 的树与 GitHub 不再完全一致（`.vetta/marketplace.json` 被改写），这是预期行为。
- 后续若要把同步接入 GitHub Actions 彻底免人工，需要给 Actions 配置可推送 Gitee 的凭据，
  并在 `publish-marketplace.yml` 发布成功后调用同一脚本；当前保持本地手动执行。
- 如果未来国内访问 Gitee 本身也不稳定，可把 `release-assets` 再镜像到对象存储/CDN，
  只需更换脚本的 `rawBase` 前缀并重写索引。
