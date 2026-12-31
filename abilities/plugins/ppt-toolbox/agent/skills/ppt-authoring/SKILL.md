---
name: ppt-authoring
description: Low-level python-pptx / OOXML helper toolbox (ppt_reader, ppt_lib, ppt_run + ppt-master shared ppt_doctor, ppt_unpack, ppt_pack, ppt_render). Do NOT use this to create a new presentation or deck — the ppt-master skill is the only default pipeline (autonomous design plan → SVG slides → live preview → export; optional browser design review is opt-in). Use this only for scripted edits to an existing .pptx, after ppt-master explicitly delegates an export/raw-script step, or when the user explicitly asks for raw python-pptx/OOXML tooling. Shared native helpers (doctor, unpack/pack, render) live in ppt-master/scripts; animation, transition and delivery validation live in ppt-master (pptx_motion_patch.py, pptx_delivery_check.py).
---

# PPT Toolkit

> **Default route notice**: to create a new presentation ("做一份 PPT"), use the `ppt-master` skill — it runs the default autonomous pipeline (recommended design decisions, SVG authoring, live preview and export; the browser confirmation page is opt-in only on explicit user request). This skill is only the hidden low-level helper layer used after `ppt-master` explicitly delegates a step or when the user explicitly asks for raw python-pptx/OOXML tooling; it must not bypass `ppt-master`'s design and preview gates.

一个可运行的 PowerPoint 底层工具链：脚本化构建/编辑用 `python-pptx`，零损失编辑走 OOXML，
渲染 PNG 自查视觉效果。不要凭记忆写不熟悉的 API；先跑 doctor，再按任务路由读一份 reference。

**脚本目录**：`SKILL_DIR` 指本技能目录。共享原生工具（`ppt_doctor.py`、`ppt_unpack.py`、`ppt_pack.py`、`ppt_render.py`）的权威实现位于 `ppt-master/scripts/`，本技能 `scripts/` 只保留 `ppt_reader.py`、`ppt_lib.py`、`ppt_run.py` 以及指向共享工具的兼容包装。输出文件一律写到当前工作目录，不要把任何文件写进 `SKILL_DIR`。

## First call (once per session)

```bash
python3 "$SKILL_DIR/../ppt-master/scripts/ppt_doctor.py"
# 缺依赖时：python3 "$SKILL_DIR/../ppt-master/scripts/ppt_doctor.py" --install
```

`READY` 表示 `python-pptx`、`lxml`、`Pillow` 可用；LibreOffice/pdftoppm 用于渲染自查，缺失时仍可创建/编辑。

## Quick commands

```bash
python3 "$SKILL_DIR/scripts/ppt_reader.py" in.pptx --outline      # 大纲；--slide N 看单页；--json 机器可读
python3 "$SKILL_DIR/../ppt-master/scripts/ppt_unpack.py" in.pptx work --force   # 解包 OOXML
python3 "$SKILL_DIR/../ppt-master/scripts/ppt_pack.py" work out.pptx            # 重新打包
python3 "$SKILL_DIR/../ppt-master/scripts/ppt_render.py" out.pptx --out render  # 转 PDF→PNG 视觉验收
python3 "$SKILL_DIR/../ppt-master/scripts/pptx_delivery_check.py" out.pptx      # 交付结构校验
```

## Task routing

| 目标 | 做法 | 参考 |
| --- | --- | --- |
| **仅当 `ppt-master` 明确委托时脚本化构建**（图片、形状、文字、表格、图表、备注） | 在工作目录写一个 `build.py`，`from ppt_lib import *`，用 `python3 "$SKILL_DIR/scripts/ppt_run.py" build.py` 运行；用户要做一份演示文稿时仍必须先走 `ppt-master` | `references/create.md` |
| **修改已有 .pptx**（保留原版式/动画/媒体） | `ppt_unpack` → 只改必要 XML/部件 → `ppt_pack`；或写脚本用 `Presentation()` 打开后改内容再另存 | `references/editing.md` |
| **检查结果** | 用 `ppt-master/scripts/pptx_delivery_check.py` 做结构校验；能渲染就 `ppt_render.py` 后自己看 PNG | `references/validate-and-render.md` |
| **检查依赖 / 渲染前置条件** | `ppt-master/scripts/ppt_doctor.py`（`--json` 机器可读，`--install` 安装缺失的 Python 包） | `references/troubleshooting.md` |
| **切换动画 / 对象动画** | 属于 `ppt-master`：用 `../ppt-master/scripts/pptx_motion_patch.py`（见其 `scripts/docs/pptx-animations.md`、`pptx-transitions.md`） |  |
| **故障排查** | 先 doctor；看 stderr 的 `ERROR:` | `references/troubleshooting.md` |

## Non-negotiable workflow

1. **READ first**：改已有文件先 `ppt_reader.py --outline`（必要时 `--slide N`），不要盲改。
2. **ACT**：脚本化构建只在 `ppt-master` 明确委托或用户明确要求 raw python-pptx 时使用 `ppt_lib`；局部改动用解包/打包或 python-pptx；对象动画与切换交给 `ppt-master/scripts/pptx_motion_patch.py`，不要在本技能内重写 timing/transition XML。
3. **VERIFY**：
   - 每个输出都通过 `ppt-master/scripts/pptx_delivery_check.py`；
   - 有 LibreOffice 时用 `ppt-master/scripts/ppt_render.py` 渲染 PNG 并实际查看版式/字体/溢出/图片是否正常；
   - 动画/切换修改后，报告改了哪些页，并提醒用户在 PowerPoint/WPS 中最终确认播放效果。

## Core rules

- **不要重做到处都是截图**：文字、形状、表格、图表都是原生可编辑对象；图片用 `add_image(..., fit="cover"|"contain")`。
- **省 token**：只读需要的页（`--slide` / `--outline`），脚本写一次运行一次；修改已有文件不要整份重建。
- **视觉质量**：每页留白充足、对齐网格；图片用 cover/contain 避免拉伸；标题/正文层级清晰；形状/线条做装饰而非堆字；配色不超过 2 个主色 + 中性色。
- **CJK**：设置中文字体名（如 `Microsoft YaHei` / `思源黑体`）给中文 run；字号按 pt。
- **安全**：不要删除原始文件；输出写到新文件或先在副本上操作。超链接只允许 `http(s)://` / `mailto:`。
- **通用 escape hatch**：`ppt_lib` 返回的是 python-pptx 对象；任何 `ppt_lib` 没封装的能力，直接调用 python-pptx API 或改返回对象的 `_element` OOXML，无需等工具箱支持。

## Scripts

| 脚本 | 归属 | 用途 |
| --- | --- | --- |
| `ppt_doctor.py` | `ppt-master/scripts/`（本技能保留兼容包装） | 依赖与渲染工具自检，`--install` 安装 Python 包 |
| `ppt_reader.py` | 本技能 | 读大纲/单页/备注/图片/动画标记（zip+XML，不破坏文件） |
| `ppt_unpack.py` / `ppt_pack.py` | `ppt-master/scripts/`（本技能保留兼容包装） | 解包 / 重新打包 `.pptx`（路径安全、原子写） |
| `ppt_render.py` | `ppt-master/scripts/`（本技能保留兼容包装） | LibreOffice → PDF → PNG 渲染验收 |
| `ppt_lib.py` | 本技能 | 创建/编辑辅助库：图片适配/透明度/圆角/阴影、形状、线条、富文本、表格、图表、备注、删/移页 |
| `ppt_run.py` | 本技能 | 运行使用 `ppt_lib` 的构建脚本（自动设置 sys.path） |

## Boundaries

- 动画、切换与交付结构校验不在本技能重复实现：使用 `ppt-master/scripts/pptx_motion_patch.py` 与 `pptx_delivery_check.py`；更复杂的 OOXML 变更走 `unpack/pack` 并自行校验。
- 最终请在目标 PowerPoint/WPS 版本中播放确认。
- 外部生成的 `.pptx` 可任意解包/编辑；不要为了套模板而整份重做导致版式丢失。
- 不要用本工具箱处理 Word/Excel/PDF，那些由各自技能负责。
