---
name: viral-project-manifest
description: 理解图文/视频工程 JSON 的字段与兼容方式。当用户要导入导出工程、备份或迁移画布数据时使用。
---

# 工程数据与兼容

## 图文工程（CarouselDoc）

```json
{
  "id": "doc-…",
  "title": "标题",
  "ratio": "3:4",
  "width": 1080,
  "height": 1440,
  "pages": [{ "id": "p-…", "background": "#f5f6f8", "blocks": [] }],
  "updatedAt": 1760000000000
}
```

- 块类型：`text`（fontSize/fontWeight/fontFamily/color/align/lineHeight/letterSpacing/background/radius/padding/opacity）与 `image`（src/fit/radius/focalX/focalY/zoom/filter/prompt/alt）。
- 坐标以页面左上角为原点，单位 px；`x/y/width/height` 必填。

## 视频复刻工程（RemakePlan）

- `post`（解析结果）+ `plan`（analysis / keep / swap / shots / instruction / mediaPrompt / caption / hashtags）。
- `shots[]`：`time`、`duration`、`visualPrompt`、`voiceover`、`caption`、`camera`、`transition`。

## 兼容规则

- 导出工程 JSON 带顶层版本标识；导入时补默认值（align/lineHeight/fit）而不是拒绝旧数据。
- 不手工改 `id`；复制页面/块会重新生成唯一 id。
- 工程保存只存必要字段，不写入本机绝对路径或密钥。
