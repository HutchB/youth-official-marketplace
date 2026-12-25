---
name: viral-video-project
description: 理解视频方案 JSON：镜头、台词、连贯性、素材与解析事实。当用户要导入导出方案、备份或检查字段时使用。
---

# 视频复刻工程结构

## RemakePlan 组成

- `post`：解析得到的平台、标题、文案、作者、数据、封面、视频/图片。
- `plan.analysis`：firstImpression / hook / structure / unique / reusable。
- `plan.keep` / `plan.swap`：保留与替换清单。
- `plan.shots[]`：`time`、`duration`、`visualPrompt`、`voiceover`、`caption`、`camera`、`transition`。
- `plan.continuity`：全片连贯性设定（人物/服装/场景/道具/光线）。
- `plan.briefSuggestion`：我的内容与目标建议。
- `plan.instruction`：可直接交给 AI 或剪辑的完整指令。
- `plan.mediaPrompt`、`caption`、`hashtags`、`templateId`。

## 约定

- 镜头按顺序排列，`time` 为起始秒，`duration` 为持续秒；总时长 = 各镜时长之和。
- 解析事实与推测分开记录；缺失字段留空而非编造。
- 素材引用使用插件存储 id 或 URL，不写本机绝对路径。
- 修改只改受影响镜头，保留已接受的连贯性设定与素材。

## 导入导出

- 工作台可导出方案与素材包；重新导入时缺失字段用默认值补齐（如 camera 空、transition 硬切）。
- 版本字段变化时保持向后兼容，不破坏已有页面/镜头。
