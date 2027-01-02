# 合并上游市场

本仓库是 Youth 二开仓库，上游为 `openvetta/vetta-official-marketplace`（远端名 `vetta-marketplace`）。
上游新增的能力默认使用 Vetta 品牌；合并后必须完成下面的品牌与 SDK 适配，再提交。

## 1. 同步与合并

```bash
git fetch vetta-marketplace
git merge vetta-marketplace/main
```

冲突通常集中在 `.vetta/marketplace.source.json`：双方都在 `abilities[]` 末尾追加条目。
保留 Youth 已有条目，把上游新增条目追加进去，**不要整体采纳任何一侧**。

## 2. 品牌适配

上游新增能力的以下文件里，面向用户的产品指称必须改为 Youth：

- `ability.json` 的 `name`、`author`、`detail.i18n.*.name/description`
- `detail.json` / `detail.zh.json`
- `locales/en.json` / `locales/zh.json`
- `plugin.json` 的 `author`
- `README.md`、`AGENTS.md` 与插件内 `agent/**/*.md`
- 源码里直接写死的用户可见文案（如默认搜索词、空状态文案）

如果上游能力的 `slug` / `id` 本身含 `vetta`（如 `vetta-memory`），展示名、侧边栏 label 与页面标题
必须带 Youth 品牌（`Youth Memory` / `Youth 记忆`），不能让用户看到 `vetta`；`slug` 与包名仍保持不变。

保持不动的技术标识：`slug`、包名 `@vetta-marketplace/*`、环境变量、`install:vetta`
脚本名、User-Agent 等协议标识，以及指向上游项目的归属/参考链接。指向本市场自身源码或文档的
链接（`detail.meta` 的 docs/source、详情页 links）必须指向 Youth 市场仓库，不能把
`openvetta/vetta-official-marketplace` 展示给用户，也不能残留指向旧组织
`maomaochong-ai/youth-official-marketplace` 的代码仓库或 GitHub Pages 链接。

`tests/marketplace.test.mjs` 的品牌测试会扫描索引、`ability.json`、详情页、locales、
`plugin.json` 与能力文档，遗漏会直接失败。测试夹具里模拟外部搜索结果的 `Vetta` 不算展示文案。

## 3. 版本与 SDK

- 新能力首次上架：保持上游版本，不额外递增。
- 已有能力：只有分发内容变化才递增一次版本，并同步 `ability.json` / `plugin.json` /
  `package.json` / 锁文件与索引条目；规则见根 `AGENTS.md`。
- SDK 升级（`@vetta-org/plugin-sdk`、`plugin-cli`、`plugin-vite`）只改 devDependencies
  与锁文件、不改变分发字节时，不递增能力版本。上游同版本制品的 sha256 在 SDK 升级前后保持不变，
  可用作判断依据。
- 上游新增插件若依赖 npm 尚未发布的 SDK，按该插件 `vendor/README.md` 的说明处理；
  `hongguo-player` 的 0.4.0 是当前唯一例外。

## 4. 校验

```bash
node scripts/marketplace.mjs check
node scripts/marketplace.mjs build
node --test tests/*.test.mjs
```

`build` 会对每个插件执行 `npm ci`、类型检查、插件测试与打包；`.marketplace-build/` 已存在时先删除或换
`--output`。Windows 本地若因 `core.autocrlf=true` 触发 `SKILL.md` 的 LF 断言，
按该测试的期望临时转 LF 验证即可，CI 使用 Linux 不受影响。

推送 `main` 后 `Publish ability marketplace` 会自动发布新能力并推进 GitHub 的 `gh-pages`；
Gitee 镜像不会自动更新，按 [Gitee 镜像手动同步](gitee-mirror-sync.md) 单独同步 `main` 与 `gh-pages`。

## 4.1 已并入的社区来源插件

`dbx-mcp`、`docker-console`、`saved-prompts`、`vercel-console` 来自上游社区索引与 `openvetta/plugins`，已合入本仓库。
上游官方市场后续若出现下架/删除它们的提交，保留本仓库的条目与目录，不要跟随移除；需要升级时按
[社区来源插件合入记录](community-plugins-import.md) 从 `openvetta/plugins` 同步版本并完成品牌与展示层适配。
`tests/community-plugins.test.mjs` 会检查这四个 slug 仍在索引与记录中。

## 5. 与内置能力重名

Youth App 仍随安装包分发部分能力（例如 `chart-renderer`），能力页把它们显示为「内建」。
上游可能先把同一 `slug` 改为市场分发；在 Youth 真正移除内置之前，不要把这个 slug 登记进
`.vetta/marketplace.source.json`，否则用户会同时看到「内建」与市场两份同名条目，并出现「N 个同名」徽标。

合并上游时按本条剔除对应索引条目与包目录；等 App 发布移除内置的版本后，再随上游恢复登记。

## 6. 依赖尚未发布的宿主能力

上游新增插件可能用到较新的宿主能力（例如清单 `themes`、`models.gateway` 权限）。市场可以领先于
用户已安装的客户端登记这些插件——插件与助手是独立的，客户端会按自己的版本过滤——但
`minAppVersion` 必须写**该能力在 Youth 版本线上的落地版本**，不能写一个还没发布、无法解析的
版本号，否则发布门禁会 404，CI 直接失败。

处理方式：

- 上游合并后正常登记索引，`minAppVersion` 取能力的宿主落地版本（`themes` / `backgrounds` /
  `ornaments` 与 `models.gateway` 是 `0.6.38`；后台任务、OAuth 连接、系统通知、项目与能力目录读取
  以及 `appIcons` 是 `0.6.64`）；
- 门禁按 `v<version>` 查 GitHub Release，而 Youth 的发布 tag 是 `youth-v<version>`，所以
  **每个 `minAppVersion` 都必须在 `publish.json` 的 `candidateAppCommits` 里钉定**该版本对应的
  完整提交；挑已推送到 Youth 仓库、且 `apps/desktop/package.json` 版本等于它的提交；
- 用户安装到低于该版本的客户端时，市场会按 `minAppVersion` 过滤掉，无需在索引里手工下架。

`tests/marketplace.test.mjs` 里的两条回归测试会拦下两类漏配：`minAppVersion` 未钉定、
以及已登记插件的 `minAppVersion` 低于宿主能力落地版本。
