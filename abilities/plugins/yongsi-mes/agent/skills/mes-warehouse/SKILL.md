---
name: mes-warehouse
description: 仓储全流程操作规范：库存查询汇总、备料预告、任务领料退料、产品入库、采购入库、其他出入库、单据审批执行与追溯
version: 3.8.0
author: YouthClaw
tags: [仓储, 库存, 领料, 退料, 入库, 出库, 备料, 追溯]
agent: 通用
triggers:
  - "库存"
  - "领料"
  - "备料"
  - "退料"
  - "入库"
  - "出库"
  - "其他入库"
  - "其他出库"
  - "盘点"
  - "批次追溯"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - query_stock            # 库存明细/汇总
      - list_transaction       # 出入库流水
      - transaction_statistics
      - stock_daily_query      # 库存日报/收发存
      - list_storage           # 仓库/库区/库位
      - list_batch             # 批次台账+追溯
      - list_roll / list_sn
      - wm_doc_query           # 9 类出入库单据查询
      - stocktaking_query      # 盘点查询（写入不接入，见九）
      - list_stock_alarm       # 库存预警
      - prep_notice_query      # 备料预告（工单BOM需求×领料进度×备料状态）
      - prep_notice_write      # 备料状态标记留痕
      - issue_write            # 生产领料写入
      - rt_issue_write         # 生产退料写入（任务退料/审核/执行退料）
      - product_recpt_write    # 产品入库写入
      - item_recpt_write       # 采购入库单写入（详见mes-purchase入库环节）
      - misc_doc_write         # 其他入库/出库写入（其他出库含 approve_and_execute/recall）
      - approval_write         # 单据审批（其他出入库/采购入库等）
      - item_query             # 批次属性配置(scope=batch_config)
      - get_barcode_url / get_item_recpt_print_data
    access: [read, write]
  need_approval: false
  approval_note: 每次写入前必须向用户复述单据内容并确认（confirm=true 硬约束）
---

# 仓储管理操作规范

> 调拨（transfer）与盘点（stocktaking）**MCP 不提供写入**，系统对这两块暂无进一步研发计划：
> 调拨/盘点单据可经 `wm_doc_query(doctype=transfer)` / `stocktaking_query` 只读查询，
> 需要新增或执行时引导用户走页面操作。

## 一、通用写入安全规范（必须遵守）

1. **先查后写**：taskId/itemId/materialStockId/warehouseId/locationId/areaId/单据 ID 先查询获取。
2. **复述确认**：出入库直接影响库存，必须复述物料/数量/货位后确认。
3. **confirm 硬约束**：所有写入必须 `confirm=true`（prefill 预填只读除外）。
4. 执行类动作（execute）才真正加减库存，提交/审核不动库存——向用户说清步骤。
5. **禁止越权造单**：写工具执行前按当前账号 `/getInfo` 按钮权限做门禁，账号没有对应按钮权限时直接拒绝。
   - 销售出库不能手工新建，必须由销售订单发货生成（`sales_order_write(action=ship/rt)`）；
     发货入口在 仓储管理→「销售发货」（mes:wm:salesship:*），登记转出库单时填运费/承担方（详见 mes-sales）；
   - 采购入库必须来自采购订单/到货链路（`purchase_order_write(action=create_recpt)` 或 `arrival_write(action=create_recpt)`）；
   - 生产领料必须挂任务（`issue_write`），产品入库必须来自任务/产出（`product_recpt_write`），不能用"其他出库/其他入库"替代。
   只有仓储查看权限的账号，查询可正常用，建单/改单/删单一律被拒。

## 二、查询规范

| 需求 | 工具与参数 | 注意 |
|---|---|---|
| 库存明细（批次/库位粒度） | `query_stock(scope=list, item_type_id=分类ID, ...)` | code 类精确匹配，名称模糊；item_type_id 按分类树含子分类过滤；行带 materialStockId |
| 库存汇总（物料+规格聚合） | `query_stock(scope=summary, include_virtual/group_by_spec, item_type_id?)` | 默认剔除线边虚拟仓；item_type_id 同样生效 |
| 出入库流水 | `list_transaction(business_type=..., ...)` | 推荐按业务类型过滤 |
| 收发存汇总/日报 | `stock_daily_query(scope=range/day)` | |
| 仓库/库区/库位 | `list_storage(level=warehouse/location/area)` | 建单前确认 ID 三件套 |
| 批次台账/正反向追溯 | `list_batch(trace=forward/backward, batch_code)` | 追溯必传完整批次号 |
| 9 类出入库单据 | `wm_doc_query(doctype=..., scope=list/detail/line)` | 含调拨(transfer)只读 |
| 盘点任务/结果 | `stocktaking_query(...)` | 仅查询 |
| 库存预警 | `list_stock_alarm(...)` | |
| 备料预告（工单×物料） | `prep_notice_query(workorder_code/item_name, only_shortage, prep_status)` | 仅自产且进行中工单；行含 应领/已领/可用/领料进度/库存规格分布 |

### 进度口径（入库驱动，2026-11 起）

任务/工单"已入 quantityReceipted"＝仅执行完成（FINISHED）的产品入库单计入，
草稿/待审核/已审核未执行/已驳回不算；报工累计 quantityProduced 仅用于报工统计。

## 三、备料预告规范（仓储备料工作台）

```
① prep_notice_query()                          ← 新工单在前；only_shortage=true 只看有缺口
② 核对行：requiredQty 应领(BOM快照) / issuedQty 已领 / availableQty 可用 /
   issueProgress(NONE未领/PARTIAL部分/FULL已领足) / stockSpecs 库存规格分布
   （在库够≠规格适用，缺料判定为物料级，规格适用性由仓库按分布人工判断）
③ 备齐标记：prep_notice_write(action=mark, workorder_id, item_ids=[...],
   prep_status=READY, prep_remark?, confirm=true)   ← 幂等 upsert 留痕（标记人/时间）
   回退待备料：prep_status=PENDING
数量不落表，需求/已领/可用始终实时联查；与 workorder_query(scope=shortage) 物料口径一致；
可用库存≥剩余应领时页面仅提示"建议确认备齐"，状态仍需手动 mark。
```

## 四、任务领料规范（生产领料，核心链路）

> 领料必须挂任务（taskId），不要用"其他出库"替代生产领料。

```
① task_query 找到任务 taskId（或 workorder_query(scope=with_tasks)）
② issue_write(action=prefill, task_id)          ← 只读预填：建议数量/可用库存
③ 展示建议，与用户确认本次领料行
④ issue_write(action=from_task_select, task_id, lines=[{itemId, quantity}], confirm=true)
   （前端已改为"选料领料"，一键 from_task 入口已下线）
⑤ issue_write(action=submit, issue_id)           ← 校验库存，待审核
   （提交时快照行"申请领料数 quantity_applied"，审核/执行调整不覆盖，重提刷新）
⑥ 审核：issue_write(action=approve/approve_and_execute, issue_id)
⑦ issue_write(action=execute, issue_id)          ← 执行出库，扣库存
```

- 单据状态用 `wm_doc_query(doctype=issue)` 跟踪；驳回带 reject_reason。
- 领料行 quantity_applied＝用户提交申请量（审核中心"申请领料数"列；历史单 NULL 回退应领量）。
- 卷号管理物料按卷余量拆行（第一卷回写申请行改卷余量，其余卷复制行）；行实发>需求仅超发警示不拦截。
- 需求单位：prefill 返回 unitOptions（计量单位主数据）供选择；行 unitName＝工单BOM usage_unit
  需求口径（如米，未配置为空，不回退物料台账单位）；审核/执行按台账单位归一留档。

## 五、任务退料规范（生产退料）

```
① rt_issue_write(action=prefill, task_id)        ← 只读预填：各物料可退数量
② rt_issue_write(action=from_task, task_id, lines=[{itemId, quantityRt, batchCode?, ...}],
   payload={rtType?, approveUsers?, approveMode?}, confirm=true)   ← 生成草稿
③ submit（行含待检质量状态 NT 时单据转待检验 UNCHECK，检验后再审）
   → approve（lines 可选行调整：lineId+quantityRt>0+areaId 退回库位必填）
   → execute（加回库存）；或 approve_and_execute 一步完成
```

- 退料数量不可超过实际已领数量（后端单据链兜底；页面另限在库快照）；
  批次管理物料必须带批次号；退回库位默认原领料库位，选库位先过混放校验，违规则拒绝；
  withdraw 可撤回送审（APPROVING→草稿）。单据查询：`wm_doc_query(doctype=rt_issue)`。

## 六、产品入库规范

```
① task_query / trace_workorder 确认任务与产出
② product_recpt_write(action=prefill, task_id)   ← 只读预填（含任务单位 unitName）
③ product_recpt_write(action=from_task_select, confirm=true)
   （前端已改为"选产出物入库"，一键 from_task / from_produce 入口已下线）
④ submit（自动生成上架明细，冻结/混放校验）→ approve → execute（加库存）
   或 approve_and_execute 一步完成
```

- 卷号管理物料行必填 rollCode；批次属性要求先 `item_query(scope=batch_config, item_id)`；
  行数量>0 且三级货位必选；上架建议量＝在库快照。
- 累计入库（已入库+本次）>任务数量时**仅提醒不拦截**（不与工单数量比较）；需检工序提交后先转 UNCHECK。
- 生产进度看"已入"：仅执行完成（FINISHED）的入库单计入。

## 七、采购入库规范

```
到货链路生成（首选）：arrival_write(create_recpt, ...) —— 见mes-purchase ⑤
手工/补录建单：item_recpt_write(action=create, payload={recptCode?, poCode?, vendorId?,
   approveUsers?, approveMode?, lines:[...]}, confirm=true)
  → submit（免审单直接转待执行）→ approve / approve_and_execute（审核通过并执行，单事务）
  → reject（驳回置回草稿）→ resubmit（整单重送，质检结论保留不重检）
  → execute（加库存）；update/confirm/delete 仅草稿等可逆状态
```

- 行剩余可入＝订购−已入库（可改小分批）；行数量>0、三级货位必选、规格必选；
  批次物料自动生成批次号需生产日期（≤今天），批次号默认 yyyyMMddHHmm，生成依赖 poCode。
- 单据查询：`wm_doc_query(doctype=item_recpt)`；审核也可走 `approval_write(act, doc_type=itemrecpt)`；
  标签打印：`get_item_recpt_print_data(recpt_id)`。
- 供应商退货查询与写入见 **mes-purchase ⑥**（rt_vendor_query / rt_vendor_write）。

## 八、其他入库/其他出库规范（整单事务）

```
misc_doc_write(doc_type=recpt/issue, action=create, payload={
  头: 编码/名称/miscType/日期/approveFlag(N 免审批=页面默认/Y 需审批)/
      approveUsers 审核人账号逗号串(status=APPROVING 必填,如"zhangsan,lisi")/approveMode(OR或签默认/AND会签),
  lines: [{itemId, specId?, quantityRecived(recpt)/quantityIssued(issue) 数量>0,
          batchCode?, rollCode?, warehouseId, locationId, areaId, unitOfMeasure?}]
}, confirm=true)
status 默认 PREPARE 草稿；APPROVED=免审保存并提交直达待执行（再 execute；
  其他出库可 approve_and_execute 一步完成）；APPROVING=提交审批（approveFlag=Y + approveUsers；
  与 approveFlag=N 同传会被 MCP 提前拦截）
```

- 行字段容错：数量字段 recpt 用 quantityRecived、issue 用 quantityIssued（传 quantity 别名自动归一）；
  行只传 ID 即可——物料编码/名称/单位按 itemId、规格按 specId 由后端自动补齐并校验归属；
  货位三级 warehouseId/locationId/areaId 均必填；新增必须带非空 lines。
- 其他出库数量上限＝选库存快照 quantityMax（在库量；历史行无值由后端实时兜底）。
- 保存端点已加防重复提交（@RepeatSubmit）：报"不允许重复提交"时稍候重试，不要连续快速保存。

- 同一物料多规格/多卷号=一行一项：规格一行一规格（specId 优先，或 specification 临时文本）；
  卷号管理物料一卷一行（rollCode），入库后一卷一条库存记录，领料时可按卷整卷领用。
- miscType：入库 STOCK_AJUSTMENT库存调整/MACHINE_PARTS机配件；
  出库 STOCK_ADJUSTMENT/SCRAP_OUTBOUND报废出库/MACHINE_PARTS。
- 批次（仅其他入库）：启用批次管理的行可不传 batchCode，执行入库时自动生成（宽松模式）——
  已开启批次属性缺失不拦截，按当前属性复用已有批次或生成新批次；
  编码规则不可用时回退时间戳批次号（yyyyMMddHHmmss）。
- 卷号（仅其他入库）保存/提交即校验：本单一行一卷不重复 + 全局唯一（已登记报错带来源单号）。
- 审核通过即执行（仅其他入库）：APPROVE 通过同一事务内直接执行入库（失败整体回滚、任务保持
  待处理），通过后无需 execute；仅免审单才用 execute。入库日期 recptDate 可不传——执行时写当前时间。
- 其他出库 approve_and_execute：审批通过后立即执行出库（单事务；会签未齐只完成审批）；
  其他入库无此动作（审批通过本就自动执行）。
- 其他出库 recall：待执行/审批通过未执行的单据退回草稿重新编辑（仅创建人可撤）；
  其他入库无 recall，待执行单直接 execute。

## 九、盘点（仅查询，不接入写入）

- `stocktaking_query(...)` 只读查盘点任务与结果。
- 盘点写入（创建/录行/录结果/差异过账）MCP 不接入，系统暂无进一步研发计划；
  需要盘点操作时引导用户走页面（注意：后端"执行盘点"端点与前端调用存在断层，见实施记录）。

## 十、更改规范

| 场景 | 动作 | 前置条件 |
|---|---|---|
| 改领料单头 | `issue_write(update)` | 仅草稿/已驳回 |
| 撤回送审 | `rt_issue_write(withdraw)` | APPROVING→草稿 |
| 审核改数量/货位 | `approve(lines 覆盖)` | 待审核状态 |
| 驳回 | 各写工具 `reject(reject_reason)` | 待审核 |
| 删除 | 各写工具 `delete` | 草稿等可逆状态 |
| 采购入库审批 | `approval_write(act, doc_type=itemrecpt)` | 走通用审批 |
| 其他出库撤回提交 | `misc_doc_write(issue, recall, doc_id)` | 待执行/审批通过未执行，仅创建人 |

## 十一、前端校验与状态机对照

- 单据行通用：数量>0（2位小数）、三级货位必选；审核中心统一状态机——
  待审批＝APPROVING/AUDITING、可执行＝APPROVED/UNEXECUTE，排除草稿+终态。
- 执行前 confirm 弹窗（MCP 对应 confirm=true 硬约束，等价执行）。
- 库存唯一性：仓库编码/名称全局唯一、库区仓库内唯一、库位库区内唯一
  （维护端点后端存在但 MCP 未接入，走页面）。

## 十二、异常处理

| 异常 | 处理 |
|---|---|
| submit 提示库存不足 | prefill/query_stock 核对，提示缺口，不擅自减量 |
| execute 提示状态不符 | wm_doc_query 查当前状态，按状态机走 |
| 上架校验失败（冻结/混放） | 换货位（list_storage 查可用库位）后重提 |
| 退料超已领数量 | prefill 核对各物料可退量，不擅自增量 |
| 库存对不上 | stock_daily_query 对账 + list_transaction 查流水定位 |
| 要求调拨/盘点操作 | MCP 无写入且暂无研发计划，引导走页面 |
