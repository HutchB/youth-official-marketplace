---
name: mes-production
description: 生产订单与工单全流程操作规范：统一接单（履约方式/采购履约申请/生产模式）、查询、排产、任务执行、外协任务标记、工单/BOM维护、缺料分析与销售差异变更承接（工艺维护见mes-process）
version: 3.8.0
author: YouthClaw
tags: [生产, 工单, 排产, 任务, BOM, 变更]
agent: 通用
triggers:
  - "生产订单"
  - "工作令"
  - "工单"
  - "排产"
  - "任务进度"
  - "缺料"
  - "销售差异"
  - "订单变更"
  - "拆分工单"
  - "接单"
  - "履约方式"
  - "履约单"
  - "外协"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - production_order_query   # 订单/待接单池/差异对比/采购申请预填/可调规格任务
      - production_order_write   # 接单下发/采购履约申请/轻量调整/订单变更/规格调整/转计划/撤回下发/生成工单
      - workorder_query          # 工单全景/物料需求/缺料汇总/BOM预览
      - workorder_write          # 工单确认/完工/取消/删除
      - task_query               # 任务列表/工序级进度
      - task_write               # 开工/完工/辅助完工撤回/自动排产/排产确认/调排产时间(update·batch_schedule)
      - route_query              # 工序与工艺路线
      - bom_query                # BOM 版本/树
      - bom_write                # BOM 版本/默认版本/行维护
      - item_query               # 产品与规格
      - trace_workorder          # 工单全链路追踪
      - get_production_order_full
      - get_task_feedback      # 任务报工汇总（进度对账）
      - prep_notice_query / prep_notice_write   # 备料预告查询/标记（仓储备料）
      - shortage_to_requisition # 缺料转采购申请
      - sales_order_write       # 销售侧接单下发（generate_production）
      - route_write            # 工艺路线维护（见 mes-process）
      - outsource_write        # 外协发出/回货单据（见 mes-warehouse 七·五）
      - sales_order_query      # 销售订单详情（订单已不在待接单池时取行）
    access: [read, write]
  need_approval: false
  approval_note: 每次写入前必须向用户复述操作内容并确认（confirm=true 硬约束）
---

# 生产管理操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

## 一、通用写入安全规范（必须遵守）

1. **先查后写**：productionOrderId/workorderId/taskId/bomManageId 先查询获取。
2. **复述确认**：排产/变更/规格调整影响下游，必须复述影响面（涉及工单数、任务数）后确认。
3. **confirm 硬约束**：所有写入必须 `confirm=true`。
4. **变更前必看差异**：任何订单变更先 `production_order_query(scope=sales_diff)`。

## 二、查询规范

| 需求 | 工具与参数 |
|---|---|
| 生产订单列表/详情 | `production_order_query(scope=list/detail, ...)`（编号均模糊匹配；归档单默认隐藏；`has_sales_diff=true` 仅看有销售差异未处理的订单，与差异红点同口径；列表行带 `fulfillMode` 履约方式 / `fulfillStage` 履约阶段——采购履约单、库存直发单的进度看它） |
| 历史归档（版本链回溯） | `production_order_query(scope=archive_history, production_order_id=…)`（含更改终止归档单，BG-序号；行明细含规格编号-名称，按 specId 联查补齐） |
| 待接单池（统一接单：已生效未接单的销售订单） | `production_order_query(scope=fulfill_pending, keyword…)`（不分页、按交期升序；行自带 lines 订单行、`availableStock` 可用库存、`defaultMode` 默认履约方式；`scope=sales_options` 是它的旧名别名，原接口已随统一接单改造下线） |
| 按销售订单带出订单行 | `production_order_query(scope=sales_lines, sales_id=…)`（从待接单池取该单的 lines/defaultMode；订单已不在待接单池时改用 `sales_order_query(scope=detail)`） |
| 采购履约单的申请预填 | `production_order_query(scope=purchase_req_prefill, production_order_id=…)` | 仅采购履约单：订购量/缺口量/建议申请量 + `existingReqs` 已提交申请 + `allCovered` 是否已购足 |
| 订单全景（详情+BOM+工单执行） | `get_production_order_full(production_order_code)` |
| 工单列表/带任务进度 | `workorder_query(scope=list/with_tasks, ...)`（工单头带 quantityReceipted 累计已入） |
| 工单全景（头+订单+任务+报工） | `workorder_query(scope=full, workorder_id=…)` |
| 工单全链路（质检/入库/领料） | `trace_workorder(workorder_code)` |
| 工单物料需求 | `workorder_query(scope=items, workorder_id=…)` |
| BOM 用料预览（不写库） | `workorder_query(scope=bom_preview, product_id+quantity+bom_manage_id)` |
| 工序级进度 | `task_query(scope=progress, workorder_id=…)` |
| 任务列表（含归档任务组） | `task_query(..., show_archived=true)`（归档任务默认隐藏） |
| 工艺路线/产品工艺 | `route_query(scope=route/product_process/...)`；工序/路线的增删改见**mes-process**（route_write） |
| BOM 版本/默认版本/树 | `bom_query(scope=versions/default/tree, item_id=…)` |

### 生产进度口径（入库驱动，2026-11 起）

- 任务/工单的**已入 quantityReceipted**＝仅执行完成（FINISHED）的产品入库单合计；
  草稿/待审核/已审核未执行/已驳回均未实际过账，不计入。
- 生产订单行 completedQuantity＝该行工单（含子工单）已完成入库合计。
- 报工累计 quantityProduced 仍保留，用于报工统计/成材率/开工判断，**不再当进度口径**。
- 订单列表 productCode/productName 按头表或订单行表命中即出（结构组行上的产品也能搜到）。

## 二·五、统一接单（销售订单 → 履约单）

已生效的销售订单先进"待接单池"，接单时确认履约方式；生成的履约单（即生产订单，编号=工作令号）
直接为已计划 PLANNED 并沿用销售订单名称，生产侧无需再转计划。

```
① production_order_query(scope=fulfill_pending) 看待接单订单（行带 availableStock、defaultMode）
② production_order_write(fulfill_route, sales_id + payload{fulfillMode?, techRequirement?}, confirm=true)
   fulfillMode：MAKE 自制 / OUTSOURCE_PROCESS 外协 / PURCHASE 采购(仅对外订单) /
   DIRECT_SHIP 库存直发(仅对外，可用库存须≥接单量)；不传=按订单类型取默认
   （外采→PURCHASE、直发→DIRECT_SHIP、外协→OUTSOURCE_PROCESS、其余→MAKE）；
   对内订单（备货/样品/实验）只能 MAKE；items 不传=全部有效行全量接单（不允许部分下发）。
   销售侧的 sales_order_write(generate_production) 等价于"按订单类型取默认履约方式接单"。
③ 按履约方式分流：
   · MAKE 自制 → generate_workorder 生成工单 → 排产 → 执行（见三）；
     set_mode 可在完整 FULL / 简易 SIMPLE 间切换（已有工单须先整体撤回下发；任务已开工/已报工拒绝）
   · PURCHASE 采购履约单 → scope=purchase_req_prefill 看缺口 → fulfill_purchase_req 提交采购申请
     （reqName 必填 ≤100 字，expectedDate 缺省取交货日期；销售订单转"采购中"；之后走 mes-purchase）。
     后端回 duplicate=true（已有未取消申请）时返回体带 hint，用户确认追加才带 confirmDuplicate=true 重调；
     删草稿申请用 fulfill_purchase_req_delete（payload{reqId} 取自 existingReqs；
     删后该工作令下无未取消申请时销售订单由"采购中"退回"已生效"）
   · DIRECT_SHIP 库存直发 → 不进生产，由仓库在 仓储管理→「销售发货」直接出库（见 mes-sales 五）
   · OUTSOURCE_PROCESS 外协 → 任务标记外协后走外协发出/回货（见下"外协任务"与 mes-warehouse 七·五）
```

### 外协任务

工艺路线预标外协的工序，生成的任务自动是外协任务；手工把某道任务转外协：
`task_write(outsource, task_id)`（任务须未开工、无领料/退料/报工/产品入库单据；标记后状态 OUTSOURCING，
禁止开工与手工完工）→ 发料、回货走 `outsource_write`（见 mes-warehouse 七·五）→ 回货齐套后
`task_write(outsource_close, task_id, payload{reason})` 才完工（外协任务不会自动完工；
未回齐时同一动作即"差异关闭"，之后不能再登记回货）。

## 三、主链路（订单→工单→任务→执行）

```
生产订单(DRAFT 待确认)
  → production_order_write(plan) 转计划 → PLANNED
  → production_order_write(generate_workorder) 生成工单（按剩余量自动下达，范围可全单/指定结构组/指定行）
  ⇄ production_order_write(withdraw_release) 撤回下发：拆错了可整体撤回（删全部未开工工单及任务，
    重置已计划重新拆；任一任务已开工则拒绝，走变更或工单取消）
  终态：FINISHED 已完成 / CANCELED 已取消 / CHANGE_CLOSED 更改终止（订单变更归档）
工单(PREPARE 待确认 → workorder_write(confirm) → CONFIRMED 已确认；销售/订单下发生成的直接已确认)
  → task_write(auto_schedule, workorder_id) 自动排产（按工艺路线逐工序生成任务）
  → task_write(confirm_schedule, workorder_id) 排产确认 → SCHEDULED
  ⇄ task_write(update / batch_schedule) 调排产时间：同工作站时段重叠、开始时间早于当前 → 报错不保存
    （报错带占用明细，不自动顺延其他任务；先把占用时段的未开工任务挪开、或改时间/换站后再排）；
    已开工/已完成任务不可改，PRODUCING 工单只挪未开工任务
任务(NORMAL 待生产)
  → task_write(start, task_id) 开工（记实际开工时间）
  → 报工（见mes-feedback）
  → task_write(finish, task_id, yield_rate?) 完工
     （辅助工序任务 isAuxProcess=Y 同样可人工完工——辅助无产出/无领料/无线边库）
  → 领料/入库（见mes-warehouse）
说明：销售下发生产（sales_order_write(generate_production)）即统一接单、履约方式按订单类型取默认
（见二·五），生成后直接为已计划 PLANNED 并沿用销售订单名称；订单变更归档时完工任务保留，未开工任务/已排产工单置 CHANGE_CLOSED，
未排产工单物理删除，老单显式置 CHANGE_CLOSED（归档单 BG-序号、列表默认隐藏）。
结构组父工单的分化拆分入口已下线（前端不再提供，MCP 同步移除），需要拆分请走页面操作。
```

### 缺料分析与处置

```
workorder_query(scope=shortage, workorder_ids=… 或 production_order_ids=…)
  → 展示 应领(BOM)/已领/缺口/在库/建议采购量（物料行可转采购，半成品仅展示）
  → 需采购：shortage_to_requisition（见mes-purchase）
  → 仓储备料核对与标记：prep_notice_query / prep_notice_write（见mes-warehouse）
```

### 销售差异承接（客户改单后）

```
production_order_query(scope=sales_diff, production_order_id)
  → 看 hasDiff / suggestedPath / 行级数量分解 / 拦截明细；
    技术要求对比看 salesTechRequirement(销售当前) vs productionTechRequirement(生产快照)——
    销售基线后改了技术要求即产生 TECH 键差异（机制同交期差异）
  → 批量红点：scope=sales_diff_summary；列表过滤：scope=list + has_sales_diff=true
  → NONE：无差异无需处理
  → TECH/DATE 等头级差异承接：随 change 整包带回新值即可；
    需先在制处置留痕时 production_order_write(diff_dispose, diff_type=TECH,
    diff_key 来自 sales_diff 的 rows[].diffKey)，diff_dispose_remove 可撤销
  → LIGHT：production_order_write(adjust, payload) 轻量调整（原单直改，工作令不变）
  → CHANGE：production_order_write(change, payload) 版本链变更（新工作令直接已计划承接净需求）。
      payload 构建口径：以 production_order_query(scope=detail) 返回为基准整包修改后回传
      （含 lines 订单行，字段同名驼峰；头字段如交期/备注/techRequirement 技术要求直接改）；
      行计划量按 sales_diff 行级 suggestedQuantity（净需求）口径填——新单承接净需求，
      老单已完成量保留计入版本链差异聚合（新单净需求+老单已完成=销售量，差异归零）；
      只改头字段时 lines 原样带回不要省略。
      老单归档：完工任务保留、未开工任务/已排产工单置 CHANGE_CLOSED、未排产工单物理删除；
      全部重做(归档)时老单 BOM 快照配置整单复制到新单——物料明细与工序产量配置按组带出，
      组头重置可编辑、基准数量按新单重算；
      两类拦截：工单已领料未开工（先开工做完或退料取消，清单见 blockedWorkorders）、
      任务已开工未完工（做完并完工后重试；仅规格变化走 spec_adjust）
  → DISPOSE：先在制处置（补报工/入库/退料），再变更
  → 仅规格变化：production_order_write(spec_adjust,
      items=scope=spec_tasks 查到的可调任务[{taskId,newSpecId}],
      pairs=sales_diff 返回的 specChangePairs)
口径：普通修改/轻量调整保存**不再刷新销售版本基线**——差异由内容对比驱动，
未对齐保存差异保留继续提示，对齐完成行一致后红点自然消失，不会"假消化"。
```

## 四、录入/更改规范

| 动作 | 工具 | 前置条件 |
|---|---|---|
| 生成前校验 | `production_order_write(spec_check, production_order_id[, structure_group])` | 只读；BOM快照规格/数量/工序产量完整性，返回 issues 空列表=通过 |
| 生成工单 | `production_order_write(generate_workorder, production_order_id[, payload])` | 订单 PLANNED/PARTIALLY_RELEASED/IN_PROGRESS/SCHEDULED；**数量不可指定**（按剩余量自动下达）；payload 可选限范围（productionOrderLineId 或 structureGroup 二选一）+ batchCode/requestDate/remark；workorderName/workorderType 后端不消费勿传（自动=订单名[结构组]、SELF） |
| 撤回下发 | `production_order_write(withdraw_release, production_order_id)` | 全部任务未开工才可撤（删工单及任务、重置已计划重新拆）；独立权限 mes:pro:productionorder:withdraw |
| 转计划 | `production_order_write(plan, production_order_id)` | 草稿 DRAFT → 已计划 PLANNED |
| 自动排产 | `task_write(auto_schedule)` | 工单已确认，生产订单非终态 |
| 任务开工/完工 | `task_write(start/finish)` | 开工后才允许报工；yield_rate 0-100 |
| 辅助完工撤回 | `task_write(finish_withdraw, task_id)` | 仅辅助任务 FINISHED 可撤回（→IN_PRODUCTION 清完工痕迹） |
| 新增/改任务 | `task_write(add/update, payload)` | workorderId/processId 先查；同站时段重叠/过去时间报错不保存（不自动顺延）；update 仅未开工任务 |
| 批量调排产时间（甘特） | `task_write(batch_schedule, tasks=[{taskId, startTime, duration}])` | 整批单事务，冲突按整批最终状态校验，任一失败整批回滚 |
| 任务标记外协 | `task_write(outsource, task_id)` | 未开工且无领料/退料/报工/产品入库单据 |
| 外协完工·差异关闭 | `task_write(outsource_close, task_id, payload{reason 原因必填})` | 回货齐套后完工；未回齐即差异关闭 |
| 工单确认 | `workorder_write(confirm, workorder_id)` | 待确认 PREPARE → 已确认 CONFIRMED |
| 工单完成/取消/删除 | `workorder_write(finish/cancel/delete)` | 删除仅未开工草稿 |
| 工单分化拆分 | 页面操作（`workorder_write(split)` 已下线） | 父工单已确认、自制类型、订单非终态 |
| BOM 版本维护 | `bom_write(create/update/delete)` | itemId/bomManageId 先查（bom_query）；bomCode 可自动取号 |
| BOM 默认版本 | `bom_write(set_default, bom_manage_id, default_flag=Y/N)` | 每产品一个默认版本 |
| BOM 行保存 | `bom_write(edit_lines, payload)` | 整单覆盖行集合 |
| 工序要求维护 | `production_order_write(orderbom_update_process / orderbom_batch_update, payload.processes 行带 processRequirement)` | 订单BOM配置明细中每个工序可单独写技术说明；带上即覆盖/空串清空/未传保留；组 LOCKED（已生成工单）禁改 |
| 轻量调整 | `production_order_write(adjust)` | 下游无在制（blockedWorkorders 为空） |
| 订单变更 | `production_order_write(change)` | 已领料未报工工单会拦截（先处置） |
| 规格调整 | `production_order_write(spec_adjust)` | 已开工任务拦截；数量/平方不动 |

> 订单BOM 的单行动作 `orderbom_update_line` / `orderbom_update_process` / `orderbom_remove_line` 页面已不再单独调用
> （页面保存走 `orderbom_batch_update`），MCP 保留但优先用批量。

### 生成工单契约细节（2026-11 与后端对齐，勿凭旧经验传参）

- **数量语义**：恒为"剩余量自动下达"（行计划量−已生成量）。想分批：先指定 structureGroup 下达一部分组，
  剩余组后续调用自动取剩余量；同一行想拆多张工单请走页面（MCP 无按数量拆分入口）。
- **下达范围**：payload 传 `productionOrderLineId`＝只下达该行所在结构组；传 `structureGroup`＝只下达该组；
  都不传＝全单所有剩余行按结构组分组生成（一组可出 1~N 张，见三规则）。
- **自动校验（后端拦截，一次汇总报错）**：需求日期三兜底（payload.requestDate → 订单头 → 组内行最早交期，
  全空报错——先补销售订单交货日期或订单需求日期）；BOM 快照规格完整性（先 spec_check 预检体验更好）；
  产品工艺路线可解析（缺失报"哪个结构组缺路线"，去 mes-process 补工艺关联后重试）；
  产品批次属性要求客户时订单必须有 clientId。
- **生成结果**：父工单直接 CONFIRMED（待排产），workorderName=订单名[结构组]，多规格共用段工单头规格留空
  （规格在分量行/分化子工单；分化子工单任务规格/规格ID取子工单头规格，存量任务接口响应兜底纠正），
  批次 payload.batchCode、需求日期 payload.requestDate、备注 payload.remark 随单落。
- **技术要求/工序要求快照（2026-11 全链路）**：生成工单时工单头带订单 techRequirement，
  任务生成时带 techRequirement + 本工序 processRequirement（来自订单BOM工序配置明细——
  每个工序一条，可单独写技术说明；新建配置默认带出工序主数据工艺要求 attention）。
  维护入口：`production_order_write(orderbom_update_process)` 单组修改 或
  `orderbom_batch_update` 多组多工序批量——payload.processes 行内 processRequirement
  带上即覆盖（传空串清空、未传保留），组 LOCKED（已生成工单）禁改；
  销售侧改技术要求走差异承接（TECH 键，见销售差异承接节）。
  车间执行口径以快照为准；task_query 行与 gantt 节点均带这两字段（排产悬浮展示用）；
  读回当前配置用 `get_production_order_full` 的 order_bom（组工序配置含 processName/processRequirement）。

### BOM 与订单的可编辑窗口（页面同口径）

- BOM：无子件保存强制 enableFlag=N（停用暂存）；启用要求已配置子件（子件/工艺可留空后补）。
- 订单：可编辑状态＝DRAFT/PLANNED/PARTIALLY_RELEASED；结构组 LOCKED（已生成工单）禁改
  所有配置与计算。

## 五、前端校验与计算对照（与页面同口径，录入/解读时使用）

**订单**：
- 工作令编号≤64、名称≤255、产品必选；计划数量>0（≥0.01）；需求日期早于当天仅提示不拦截。
- 有规格明细时 计划数量＝Σ行 plannedQuantity（2位）；行重量kg＝plannedSquare×gsm÷1000
  （1位四舍五入）；组重量＝Σ行重量（2位）。平方米随销售订单行带出，页面不自算面积。
- 物料使用量 netQuantity＝宽(mm)×长(m)×克重÷1000（2位），数量>0 时再×数量；
  不可算时兜底"承上道"＝上游产出工序产量（物料相同+规格一致 1:1）；级联只填空值不覆盖人工值；
  横切工序自动把产出物规格与使用量带入下游行；工序产量"求和"＝Σ该工序物料 netQuantity。
- 任务产量换算＝工序产量×工单数量÷快照基数（快照基数=生成物料明细时本组计划量，不一致页面警示）。

**工单**：
- 编号≤64/名称≤100、类型/来源/产品/数量/需求日期/BOM版本必选。
- BOM 线性缩放：数量变化按 factor=新数量÷基线数量 缩放，结果 6 位小数防浮点误差；
  物料需求＝产品型子件多级 BOM 递归展开+普通物料合并求和。
- 工单进度%＝min(100, round(已入 quantityReceipted÷quantity×100))；订单父行数量只汇总根工单。
- 可操作状态＝CONFIRMED/SCHEDULED 且关联订单非终态；PRODUCING 禁重排/新增任务，仅可改未开工任务的计划时间（update/batch_schedule）；终态只读。

**任务**：
- 生产进度＝已完成入库（仅 FINISHED 过账）÷排产数量；订单进度＝非辅助/非取消子任务进度均值；
  订单完工＝全部子任务 FINISHED。
- 完工弹窗换算：折算值＝数量×换算率（2位，率空=1）；成材率＝(入库折算−质检不合格)÷
  (领料折算−退料折算)×100（1位，分母≤0 不显示）；完工物料消耗＝Σ领料折算−Σ退料折算。
- 成材率报表口径＝(领料−退料)÷入库×100，仅完工任务统计、辅助工序不参与；
  ≥95% 绿 / 85~95% 橙 / <85% 红；平均成材率＝已录入任务均值（1位）。

**任务快速入库**：行数量>0、三级货位必选；卷管物料一行一卷、单物料卷行≤50、卷号单内不重复、
同单同物资同规格一组；累计入库>任务数量仅提醒不拦截；需检工序提交后先转 UNCHECK 待检。

## 六、异常处理

| 异常 | 处理 |
|---|---|
| auto_schedule 提示工单状态不符 | 先确认工单已确认（CONFIRMED，待确认先 workorder_write(confirm)），订单未完结 |
| generate_workorder 报"缺少需求日期" | 补销售订单交货日期或在生产订单维护需求日期，或 payload.requestDate 指定 |
| generate_workorder 报"未配置生产工艺路线" | 按报错结构组到 mes-process 为产品关联工艺路线后重试 |
| generate_workorder 报"BOM配置校验未通过" | 先跑 spec_check 看缺失项，补齐快照规格/数量/工序产量后重试 |
| withdraw_release 被拒 | 任一任务已开工不可整体撤回；个别工单走 workorder_write(cancel)，整体走订单变更 |
| adjust/change 拦截"已领料未报工" | 展示 blockedWorkorders，引导先在制处置 |
| change 拦截"任务已开工未完工" | 做完并完工后重试；仅规格变化用 spec_adjust |
| bom_preview 缺版本 | `bom_query(scope=versions)` 确认启用版本（enableFlag=Y） |
| finish_withdraw 被拒"仅辅助任务" | 正常任务完工涉及线边库清线扣减，不可撤回；解释后维持完工 |
| 任务进度与报工不符 | `get_task_feedback(task_code)` 对账报工记录；进度看"已入"（入库驱动） |
| 订单编辑被拒 | 订单已下发/结构组 LOCKED，走变更链路（sales_diff → adjust/change） |
| fulfill_route 被拒"库存不足" | DIRECT_SHIP 要求可用库存≥接单量，改 MAKE/PURCHASE 或先补库存 |
| set_mode 被拒 | 采购/直发履约单不进生产执行不能切换；已有工单先 withdraw_release，任务已开工/已报工则不可切 |
