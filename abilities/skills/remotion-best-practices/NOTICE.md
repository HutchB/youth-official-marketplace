# 第三方图形资源声明

本能力包内的 `assets/icons/*.svg` 取自 **Solar** 图标集：

- 作者：480 Design
- 许可：CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）
- 来源：https://iconify.design/collection/solar/ ，经 `https://api.iconify.design/solar/<name>.svg` 获取
- 改动：仅在 SVG 内注入作用域主题色（`<style>#i{color:...}</style>`），图形路径数据未作修改

本能力包还包含品牌标识：

- `assets/icon.png`：Remotion 官方标志 `packages/docs/static/img/favicon.png`（商标归其权利人所有，https://www.remotion.dev）

本能力包的 `SKILL.md` 与 `remotion-*` 各目录内容来自开源项目 **remotion-dev/skills**：

- 仓库：https://github.com/remotion-dev/skills
- 上游修订：`82b4a2d87e24bab5384976b91a8aa2ed3da4162a`
- 上游路径：`skills/remotion-best-practices`
- 许可：Remotion License（全文见本包根目录 `LICENSE.md`，与上游 `LICENSE.md` 一致）
- 改动：替换旧的 `rules/` 单层结构为上游 4.0.553 的路由与 `remotion-*` 目录；新增 Youth 版本号、目录描述、图标与详情页元数据。
