# 字库角色清单

共 4 个角色；角色值与图文画布编辑器中的字体下拉一一对应。
本文件内容由 `node scripts/viral-tools/update-font-library.mjs --print` 生成，可复现。

| 角色 | 显示名 | CSS 字体栈 | 回退 | 字符集 | 适用场景 |
| --- | --- | --- | --- | --- | --- |
| `system` | 黑体 / 系统 | `'PingFang SC','Microsoft YaHei',system-ui,sans-serif` | `sans-serif` | Hans / Latn | 标题、正文与统计数字的默认字体 |
| `serif` | 宋体 / 衬线 | `Georgia,'Songti SC','Noto Serif SC',serif` | `serif` | Hans / Latn | 观点、杂志与故事类版式的标题 |
| `hand` | 楷体 / 手写 | `'Kaiti SC','STKaiti',cursive` | `cursive` | Hans / Latn | 手账、笔记与对话摘录 |
| `mono` | 等宽 | `ui-monospace,Menlo,monospace` | `monospace` | Latn | 编号、数据与代码风格文案 |
