---
name: viral-post-bundle
description: 解析公开帖子链接并整理成可用的复刻输入。当用户粘贴链接、分享文案或解析失败需要解释时使用。
---

# 帖子解析与数据包

`viral_remake_plan` 接收 URL 或含链接的分享文案，返回统一 `post` 数据包。

## 支持范围

- 常见平台：抖音、小红书、视频号、B 站、TikTok、Instagram、X、YouTube、Reddit、Threads、LinkedIn 等。
- 链接不可公开访问、需要登录或平台限制时，解析会失败并给出原因。

## 数据包字段

- `source` 平台、`url`、`title`、`text/desc`、`author`、`avatar`
- `stats`：点赞/评论/收藏/分享/播放（能取到的才填）
- `cover` / `images[]` / `videoUrl` / `duration` / `createdAt`
- 空解析判据：标题、正文、封面、视频、作者、数据全空 → 直接报错，不生成方案。

## 规则

- 只读取公开页面能拿到的内容，不绕过登录与付费墙。
- 视频号预览接口没有视频直链时，只能给封面+文案，预览里说明「在原平台打开」。
- 解析失败先看错误信息：网络超时/链接无效/平台拦截分别给不同建议。
- 解析结果用于拆解与复刻参考，不把原帖内容当自己的原创交付。
