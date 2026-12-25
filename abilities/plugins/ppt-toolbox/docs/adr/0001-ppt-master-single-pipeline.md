# ADR 0001：以 ppt-master 为唯一演示文稿主流程，ppt-authoring 降级为底层工具层

状态：已接受（Accepted）

## 背景

`ppt-toolbox` 当前同时携带两个技能：

- `agent/skills/ppt-master/`（v4.2.0，入口 `SKILL.md` 87 行）：负责演示文稿的默认工作流，拥有四条顶层路由——`Generate PPTX`、`Create Template`、`Fill Native PPTX`、`Enhance Native PPTX`，并覆盖浏览器确认页、SVG 页面创作、实时预览、模板填充、原生增强、动画/切换、结构校验与导出。脚本层包含 `confirm_ui`、`svg_editor`、`svg_to_pptx`、`pptx_delivery_check.py`、`pptx_motion_patch.py`、`native_enhance_pptx.py`、`template_fill_pptx`、`pptx_intake.py`、`source_to_md/ppt_to_md.py`、`visual_review.py` 等。
- `agent/skills/ppt-authoring/`（入口 `SKILL.md` 79 行 + 4 份参考文档 + 7 个工具脚本）：定位是低层 `python-pptx` / OOXML 工具箱，提供 `ppt_doctor.py`、`ppt_reader.py`、`ppt_unpack.py`、`ppt_pack.py`、`ppt_render.py`、`ppt_lib.py`、`ppt_run.py` 与 `_ppt_common.py`。

历史版本中的初版 `ppt-authoring` 是另一套形态：以 `ppt-deck/v1` Deck JSON 为事实源，注册 `ppt_create` / `ppt_read` / `ppt_edit` 三个宿主工具，内置 14 种版式和 7 套主题，外部 `.pptx` 仅能按文本层有损导入。当前插件已不再注册这三个工具；现有 `ppt-authoring` 是随后改为 Python 工具链的版本。也就是说，同名技能已经分裂成“旧 Deck DSL 作者技能”和“低层 Python/OOXML 工具箱”两支。

审核发现两者存在真实重叠，但也各有不可替代的部分：

| 能力 | ppt-authoring | ppt-master | 结论 |
| --- | --- | --- | --- |
| 新建演示文稿 | `ppt_lib.py` + `ppt_run.py` 可用 python-pptx 直接构建 | 确认页 → SVG 编排 → 实时预览 → 导出 PPTX | 不合并为默认路径；`ppt-master` 是唯一入口，`ppt-authoring` 仅保留为显式要求的 raw python-pptx 逃生口 |
| 读取已有 `.pptx` | `ppt_reader.py` 读取大纲、单页、备注、图片、基础动画标记 | `pptx_intake.py` + `source_to_md/ppt_to_md.py` 提取文本、表格、SmartArt、备注、图片、几何与图表 | 不重复实现；读取以 `ppt-master` 为准，`ppt_reader.py` 仅在底层工具箱内保留轻量大纲用途 |
| 结构校验 | 明确委托 `ppt-master/scripts/pptx_delivery_check.py` | `pptx_delivery_check.py` + `pptx_opc_validation.py` | 无重叠，归 `ppt-master` |
| 动画与切换 | 明确委托 `pptx_motion_patch.py`，不自行重写 timing/transition XML | `pptx_motion_patch.py`、`pptx_animations.py`、`pptx_transitions.py` | 无重叠，归 `ppt-master` |
| 模板填充与原生增强 | 无对应能力 | `template_fill_pptx`、`pptx_template_import.py`、`native_enhance_pptx.py`、`pptx_to_svg.py` | 归 `ppt-master` |
| 环境自检 | `ppt_doctor.py` 检查 `python-pptx` / `lxml` / `Pillow`，并探测 LibreOffice、`pdftoppm` / `mutool`，支持 `--install` | 没有独立依赖自检 | `ppt-master` 缺失，应吸收 |
| 导出后视觉验收 | `ppt_render.py` 将最终 `.pptx` 经 LibreOffice → PDF → PNG 渲染 | `visual_review.py` 渲染的是 SVG 源页，不是最终导出的 `.pptx` | `ppt-master` 缺失，应吸收为导出后校验 |
| 任意已有 `.pptx` 的保真编辑 | `ppt_unpack.py` / `ppt_pack.py` 路径安全、原子写 | `Fill Native PPTX` / `Enhance Native PPTX` 只覆盖既定原生路由，未提供通用 OOXML 解包编辑 CLI | `ppt-master` 可吸收为底层编辑原语 |
| 旧 Deck JSON DSL | — | — | 不再恢复 `ppt_create` / `ppt_read` / `ppt_edit` 与 `ppt-deck/v1` |

另外，当前 `ppt-authoring/SKILL.md` 的 frontmatter 写着“Do NOT use this to create a new presentation or deck”，但正文 `Task routing` 仍把“新建演示文稿”列为第一项。这条自相矛盾的指令会让代理绕过 `ppt-master` 的确认页、预览和设计门槛，应在本决策落地时一并修正。

## 决策

1. **`ppt-master` 保持唯一可见、唯一的演示文稿主流程。** 新建、重建、模板填充、原生增强和导出 PPTX 都必须从 `ppt-master` 路由进入；浏览器确认页、SVG 创作、实时预览与导出门禁不变。
2. **`ppt-authoring` 保留为隐藏的底层工具层，不升级为第二条创作路径。** 它的 `SKILL.md` 只描述“在 `ppt-master` 明确委托导出步骤，或用户明确要求 raw python-pptx/OOXML 工具时”的使用方式；删除“新建演示文稿”作为独立默认任务的表述。`ppt_lib.py` / `ppt_run.py` 继续作为脚本化编辑和逃生口存在，不得绕过 `ppt-master` 的确认与预览。
3. **把 `ppt-authoring` 独有的三项能力收敛进 `ppt-master`：**
   - 依赖与环境自检（`ppt_doctor.py`）作为生成/编辑路由的前置检查，检测 Python 包、LibreOffice、`pdftoppm` / `mutool` 及安装入口；
   - 导出后原生渲染验收（`ppt_render.py`）接入 `ppt-master` 的交付校验步骤，用于检查“导出后的 `.pptx`”而非仅检查 SVG 源页；
   - 安全的 OOXML `unpack` / `pack` 工具吸收为原生 PPTX 编辑原语，供模板之外需要保真修改任意已有文件的场景使用，仍以 `pptx_delivery_check.py` 收口。
4. **不合并、不恢复的部分：**
   - 旧版 `ppt-deck/v1` Deck JSON 标准、14 版式/7 主题与 `ppt_create` / `ppt_read` / `ppt_edit` 工具不再恢复；
   - `ppt_reader.py` 不替代 `pptx_intake.py` / `source_to_md/ppt_to_md.py`；
   - `ppt_lib.py` 不替代 SVG 页面创作，不作为默认新建路径；
   - 动画、切换、模板填充、原生增强继续由 `ppt-master` 现有脚本负责，禁止两套实现。
5. **引用方向固定：** `ppt-authoring` 可以指向 `ppt-master` 的脚本；`ppt-master` 的正式路由文档只引用已迁移到其目录内的能力，不再反向依赖隐藏技能的隐含路径。迁移脚本后，原先 `$SKILL_DIR/../ppt-master/scripts/...` 的说明同步改写为 `ppt-master` 内的稳定入口。

## 备选方案

- **合并为单一技能并删除 `ppt-authoring`：** 工具层会与 `ppt-master` 的路由文档、参考文档混在一起，且 raw python-pptx 逃生口仍需保留，删除反而会丢掉脚本化编辑能力。
- **保留两套完整技能，只在文档里提示不要混用：** 当前已证明会产生“新建 PPT”双重入口和相互矛盾的 frontmatter，维护成本与误路由风险不可接受。
- **恢复旧版 Deck JSON 工具作为快速创建通道：** 其 14 版式/7 主题与文本层有损导入弱于 `ppt-master` 的确认页、SVG 预览、模板填充和原生增强，且会重新引入第二套渲染与验证体系。

## 影响

- 正向：用户和代理只有一个演示文稿决策入口；`ppt-master` 补齐依赖自检、导出后真实 PPTX 渲染验收与任意原生文件保真编辑原语；消除同名 `ppt-authoring` 的语义冲突。
- 成本：需要把 3 类脚本/文档/测试迁入或接入 `ppt-master`，同步更新 `SKILL.md`、`workflows/routing.md`、相关参考文档、`manifest.test.ts` 与打包清单；迁移期间保留 `ppt-authoring` 兼容路径直到引用方切换完成。
- 影响范围：`agent/skills/ppt-master/`、`agent/skills/ppt-authoring/`、插件测试与 README；不改变宿主注册的四个工作区工具（`ppt_project_status`、`ppt_browser_service`、`ppt_show_workspace`、`ppt_wait_confirmation`）。
- 后续动作（待确认后执行）：迁移 `ppt_doctor.py` / `ppt_render.py` / `ppt_unpack.py` / `ppt_pack.py` 的归属与引用，修正 `ppt-authoring/SKILL.md` 的新建路由提示，补充依赖与导出验收测试。

## 落实记录

- `_ppt_common.py`、`ppt_doctor.py`、`ppt_render.py`、`ppt_unpack.py`、`ppt_pack.py` 已迁入 `agent/skills/ppt-master/scripts/`，为唯一实现；`agent/skills/ppt-authoring/scripts/` 保留 `ppt_doctor.py`、`ppt_render.py`、`ppt_unpack.py`、`ppt_pack.py` 的 runpy 兼容薄包装，`ppt_reader.py` / `ppt_run.py` 改为把 `ppt-master/scripts` 加入 `sys.path`。
- `ppt-master/workflows/routing.md` 新增 Shared native PPTX toolbox 边界；`generate-pptx.md`（Step 7 预检 + Step 7.4 导出后验收）、`template-fill-pptx.md`、`native-enhance-pptx.md`、`create-template.md` 接入 `ppt_doctor.py` / `pptx_delivery_check.py` / `ppt_render.py`；`scripts/README.md`、`scripts/docs/project.md` 增加工具索引。
- `ppt-authoring/SKILL.md` 与 `references/*.md` 已删除“新建演示文稿”默认路由，改为仅在 `ppt-master` 明确委托或用户明确要求 raw python-pptx 时使用，命令路径统一指向 `../ppt-master/scripts/...`。
- 未引入旧 `ppt-deck/v1` / `ppt_create` / `ppt_read` / `ppt_edit`；`ppt_reader.py` 只保留轻量读取角色。
