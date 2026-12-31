# PPT Toolkit（PPT工具箱）

在 Youth 里运行 PPT Master 流水线的插件：默认按推荐设计直接一条线生成演示文稿——自动选定方案、编写 SVG 幻灯片、实时预览，最后导出可编辑 PPTX；设计确认页面仅在用户明确要求先确认设计时开启。工作区视图集中展示每个项目的进度、浏览器服务地址、设计摘要、幻灯片与导出文件。

## 随包能力

- **`ppt-master` Skill**（`agent/skills/ppt-master/`）：已同步上游 `hugohe3/ppt-master` v8.4.1 的默认入口与完整设计优先工作流——默认自主采用推荐设计决策（两阶段设计决策自主完成、无需中间确认）、可选的两阶段设计确认页（`scripts/confirm_ui/server.py`）、Brand/Style/Layout/Deck 模板与图标/图表/版式/音效素材、SVG 幻灯片、实时预览（`scripts/svg_editor/server.py`，含缩略图、备注、总览、放映、搜索与缩放）、Edit Native 原生 PPTX 编辑、动画与导出可编辑 PPTX。
- **`ppt-authoring` Skill**（`agent/skills/ppt-authoring/`）：底层 python-pptx/OOXML 工具链与速查文档（doctor、读取、解包/打包、渲染与构建辅助）；默认隐藏，由 `ppt-master` 按需加载。切换/对象动画与交付结构校验统一由 `ppt-master` 的 `scripts/pptx_motion_patch.py` 和 `scripts/pptx_delivery_check.py` 提供。

## 宿主工具

| 工具 | 用途 |
| --- | --- |
| `ppt_browser_service` | 读取项目正在运行的实时预览 / 确认页锁文件，返回精确 URL 与可直接发给用户的提示文案（浏览器由服务自身打开） |
| `ppt_wait_confirmation` | 仅可选设计确认流程使用：在插件工具内等待确认页当前阶段提交（轮询 `confirm_ui/result.json`），保持当前回合等待并在确认后继续，不占用终端 |
| `ppt_project_status` | 查看项目的阶段、设计摘要、浏览器服务、幻灯片与导出文件 |
| `ppt_show_workspace` | 打开工作区视图并聚焦到指定项目 |

`ppt-master` 技能文档与工具说明约束 Agent：默认流水线不启动确认页、不写确认文件、不阻塞等待，直接按推荐设计一路生成；用 `--daemon` 非阻塞启动实时预览后调用 `ppt_browser_service`，在对话回复里给出确切地址（**不要在终端运行 `--wait` / `--wait-only` 阻塞等待**，宿主会中断长时间阻塞的终端会话）。仅当用户明确要求先确认设计时，才用 `--daemon` 启动确认页、在回复地址后调用 `ppt_wait_confirmation`，工具在插件 handler 内轮询 `confirm_ui/result.json`，确认后在同一回合继续。创建项目、确定设计与导出后调用 `ppt_show_workspace`。

## 工作区视图

`src/features/ppt-toolbox/` 实现工作区视图（view id：`deckboard`）：

- 左侧项目列表：扫描当前会话目录下的 PPT Master 项目（`projects/*`、`design_spec.md` / `spec_lock.md` 标记），跳过随包技能模板与 schema，显示阶段与运行中的服务指示。
- 项目页：顶栏阶段步骤与提示、导出文件列表（首屏优先展示最终 PPTX）、幻灯片预览与设计摘要（自动选定或确认结果）、底部浏览器服务横幅（实时地址 + 新窗口打开链接）；不展示项目路径，随宿主明暗主题切换。
- 二次编辑：演讲者备注可在预览区直接修改并写回项目原有备注格式；顶栏「继续编辑」把修改提示填入对话输入栏，让 Agent 继续调整幻灯片与导出。
- 自动刷新：监听目录变化、刷新事件与 10 秒轮询（页面隐藏时暂停）；导出文件可直接用宿主预览器打开。

## 源码结构

```text
src/
  index.tsx                  插件激活：注册运行时、工具与工作区视图
  runtime.ts                 工作区视图与 React 组件可用的运行时桥
  domain/                    文件路径、项目扫描与阶段推导、确认状态解析与确认等待、SVG 资源内联
  tools/                     ppt_project_status / ppt_browser_service / ppt_wait_confirmation / ppt_show_workspace
  shared/events/             刷新与聚焦事件
  features/ppt-toolbox/      工作区视图组件与 hooks
  style.css                  Tailwind + Iconify 样式入口
```

## 权限

| 权限 | 用途 |
| --- | --- |
| `ui.slot.workspace-view` | 注册工作区视图 |
| `agent.tools.register` / `agent.toolHandler.execute` | 注册并执行四个宿主工具 |
| `agent.skills.control` | 加载随包 Skill |
| `fs.read` / `fs.write` | 读取项目文件与锁文件 |

## 开发

```bash
npm install
npm run check      # tsc --noEmit
npm test           # vitest
npm run build      # Module Federation 入口产物（dist/ 不提交）
```

Python 工具链的运行依赖（含上游 v8.4.1 新增的 PyYAML、XlsxWriter、skia-pathops、uharfbuzz、numpy）由 `ppt_doctor.py --install` 在用户机器上安装；渲染验收需要 LibreOffice + poppler。
