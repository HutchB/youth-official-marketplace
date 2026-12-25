# ADR 0001：只使用宿主模型，不接入 Popost 账户 / 云端同步 / 付费数据接口

- 状态：Accepted
- 日期：2026-12-19
- 适用范围：`viral-topic-distill` 插件（爆款选题）

## 背景

本插件借鉴了两个上游项目：

- **viral-topic-distill**（MIT）：爆款选题界面、数据口径、示例数据与选题流程；
- **Popost**（CLIPCAT AI LTD）：复刻方法论、模板目录与模板规范、目标平台规格。

两个上游都提供自己的账户 / API Key / 云端同步或付费数据接口（Popost 的账号与云端项目同步；
viral-topic-distill 网页版通过 Monid 提供数据抓取与付费平台接口）。Youth 宿主本身已经提供：

- 文本模型配置与调用（`ctx.ai`，含国内与国外模型）；
- 图片 / 视频媒体模型配置与调用（`ctx.media`）；
- 插件权限、存储与网络访问（`network.fetch` / `storage` / `media`）。

如果插件再接入上游自己的密钥、账户或付费接口，会造成两套凭证体系、重复计费和不可追溯的数据流向。

## 决策

1. **不接入 Popost 账户与云端同步。**
   插件不实现 Popost 登录、设备码授权、项目云端同步、`popost.ai` 项目资产上传或弹窗提示。
2. **不使用 Popost / Monid 的付费数据接口与离线凭证验证数据接口。**
   插件不读取、不保存 `POPOST_API_KEY`、Monid Key 或任何上游凭据；不调用 Monid Worker / 代理 / 付费搜索与付费链接解析端点。
   本原则保持不变：能力市场与插件运行时不依赖任何上游账户或付费数据服务。
3. **所有 AI 能力复用宿主已配置模型。**
   - 文本推理：`ctx.ai.listModels()` + `ctx.ai.complete()`，需要声明 `ai.models.list` 与 `ai.complete`；
   - 图片 / 视频：`ctx.media.listProviders()` + `ctx.media.submit()` + `ctx.jobs.wait()`，需要声明 `media.generate`；
   - 不在插件存储或 secret storage 中保存任何模型密钥；密钥始终由 Youth 宿主的模型设置管理。
4. **数据抓取只使用公开可访问的网页。**
   YouTube / TikTok / Reddit / X / 小红书 / 抖音通过宿主 `network.fetch` 请求公开页面或公开 oEmbed，失败时在「调用记录」中明示并跳过，不编造数据，不使用任何付费或需要私钥的数据接口。
5. **模型发现必须容错并可见。**
   宿主能力接口在启动早期或权限未授予时可能暂时不可用：插件需要重试、订阅媒体提供方变更事件，并在模型选择面板中明确显示读取错误；禁止静默吞掉错误造成“没有可用模型”的假象。

## 后果

- **正面**：用户只需在 Youth 配置一次国内外模型；插件没有第二套 Key、无额外订阅、无数据外发到上游账户；模型选择与计费完全跟随宿主。
- **约束**：
  - 小红书 / 抖音 / TikTok / X 等平台的公开页面可能被平台风控拦截，插件会记为失败并跳过；这属于不接入付费数据接口的已知代价。
  - 视频合成音频依赖宿主视频模型的原生声音能力；浏览器内成片合成输出 WebM，宿主模型返回 MP4 时直接使用其产物。
  - 不提供 Popost 云端项目资产；本地工程通过 JSON / 素材包导出与插件存储持久化。

## 守护

- `plugin.json` 必须保留 `ai.models.list`、`ai.complete`、`media.generate`、`network.fetch` 权限声明；如新增模型调用路径必须复用宿主 API。
- 不新增 Popost / Monid 凭据输入框、登录框或 `secrets.*` 读写。
- 版本递增遵循 0.0.1 步长（patch：0.2.1 → 0.2.2 …），与市场发布检查一致。
