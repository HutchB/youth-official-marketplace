---
name: viral-video
description: 视频复刻的八步总览与入口选择。当用户要做视频复刻或不确定从哪一步开始时使用。
---

# 视频复刻总流程

按八步顺序推进，每步产出可检查的结果；缺信息在当步补齐，不跳步。

## 八步

0. **检查能力** → `viral-video-step-0-machine`
1. **阅读参考** → `viral-video-step-1-read`
2. **保留结构** → `viral-video-step-2-structure`
3. **收集新内容** → `viral-video-step-3-content`
4. **写台词与填充** → `viral-video-step-4-lines`
5. **写镜头画面** → `viral-video-step-5-scenes`
6. **声音与检查** → `viral-video-step-6-voice`
7. **渲染、对比与交付** → `viral-video-step-7-deliver`

## 贯穿全部步骤的规则

- 只用真实解析结果与用户提供的事实；观察与推测分开。
- 先方案后生成；付费/耗时生成前告知模型与数量。
- 连贯性设定先写；逐镜生成后做切点检查。
- 每步保存产出（方案字段、素材、时间线），可回溯。
- 遇到能力缺口如实说明并保留已完成工作。

## 入口

- 有链接：`viral_remake_plan` 一步拿到解析 + 初步方案。
- 只有主题/产品：按步骤 1–5 用用户素材建立方案。
- 已有方案：直接从对应步骤继续（如改某一镜见 `viral-video-editing`）。
