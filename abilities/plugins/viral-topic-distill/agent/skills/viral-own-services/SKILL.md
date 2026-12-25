---
name: viral-own-services
description: 使用宿主已有文本/图片/视频模型，不索要 Key，明确降级边界。当用户问要不要 API Key、模型怎么选或服务不可用时使用。
---

# 宿主服务与降级

本插件不绑定任何第三方账号或 Key，全部能力复用 Youth 宿主已配置的服务。

## 能力对应

- 文本分析与选题：`ctx.ai`（宿主文本模型）→ `viral_topics` / `viral_remake_plan`。
- 图片生成：`ctx.media`（宿主图片模型）→ `viral_generate_media`（image）或画布配图。
- 视频生成：`ctx.media`（宿主视频模型）→ `viral_generate_media`（video）。
- 链接与网页读取：插件网络栈 / 宿主浏览器兜底 → `viral_remake_plan`。
- 导出：插件内浏览器/FFmpeg 合成，不依赖外部服务。

## 规则

- 不向用户要 Monid、OpenAI、即梦等 Key；模型选择在工作台「模型」弹窗或宿主设置里完成。
- 模型不可用或返回错误：原样说明（哪个模型、什么错误），保留已生成内容，给出可重试入口。
- 不自动切换模型或账号；用户指定模型时再换。
- 批量生成前告知将调用哪个模型、生成多少张/段。
