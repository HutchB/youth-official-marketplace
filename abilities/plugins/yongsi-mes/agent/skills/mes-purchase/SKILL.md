---
name: mes-purchase
description: 采购订单环节操作规范：需求池、合并下单、到货、入库、退货、开票与订单全生命周期管理（申请与审批见mes-public）
version: 3.6.0
author: YouthClaw
tags: [采购, 需求池, 订单, 到货, 入库, 退货, 开票, 供应商]
agent: 通用
triggers:
  - "需求池"
  - "采购订单"
  - "下单给供应商"
  - "到货"
  - "采购入库"
  - "采购退货"
  - "退供应商"
  - "采购开票"
  - "供应商"
  - "缺料采购"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - purchase_query           # 需求池/订单查询（申请查询见mes-public）
      - demand_write             # 需求池写入（仅驳回）
      - purchase_order_write     # 采购订单写入（合并下单/到货前变更/撤销/关闭/开票/完成收货/生成入库单/完成）
      - arrival_notice_query     # 到货通知单查询
      - arrival_write            # 到货登记/生成入库单
      - item_recpt_write         # 采购入库单写入（手工建单/审核/执行入库）
      - rt_vendor_query          # 供应商退货查询（可退批次/复核）
      - rt_vendor_write          # 供应商退货单写入（建单/送审/执行）
      - purchase_board_query     # 采购看板
      - partner_query            # 供应商档案查询（本 Skill 归属）
      - partner_write            # 供应商档案写入（建档/维护，本 Skill 归属）
      - wm_doc_query             # 采购入库单查询(item_recpt)
      - qc_doc_query             # 来料检验单查询(iqc)
    access: [read, write]
  need_approval: false
  approval_note: 每次写入前必须向用户复述单据内容并确认（confirm=true 硬约束）
---

# 采购管理操作规范

> 采购申请的创建/送审/审批是公共能力，见 **mes-public**
> （含缺料转申请 shortage_to_requisition 入口）；本 Skill 从需求池开始承接。
> 外采/销售补货申请带 `soCode` 关联销售工作令：销售改单按下单进度自动同步申请
> （未下单自动撤销重写重提 / 已下单未到货打"销售已变更"标），采购侧按下文 ③ 用 sales_diff 跟进。

## 一、通用写入安全规范（必须遵守）

1. **先查后写**：reqId/demandId/orderId/vendorId/lineId 一律先查询获取，禁止编造。
2. **复述确认**：写入前复述单据内容（申请物料/数量/供应商/金额），用户同意后执行。
3. **confirm 硬约束**：所有写入必须 `confirm=true`。
4. 到货数量、开票金额属资金/实物敏感数据，必须逐字复述确认。
5. **权限门禁**：写工具先按账号 `/getInfo` 按钮权限校验，无权限直接拒绝；
   采购订单只能由需求合并生成（`create_from_demands`），不允许凭空新建订单或手工造入库单。

## 二、查询规范

| 需求 | 工具与参数 |
|---|---|
| 采购申请列表/详情 | `purchase_query(kind=requisition, ...)`；已审核视角加 `status_scope=done`；备注查重用 `remark` 模糊；行带 `soCode` 关联工作令 |
| 按销售工作令查申请 | `purchase_query(kind=requisition, so_code=工作令)`——精确匹配；外采/销售补货申请与销售订单的正式关联键（变更同步/查重） |
| 申请全链路流转 | `purchase_query(kind=requisition, scope=detail, doc_id=申请ID, full_flow=True)`——flowRecords 合并 需求行 + 需求关联采购订单 的流转记录（提交/审核/撤销/变更/下单/订单撤销回退），时间倒序，与销售订单"采购流程"同口径 |
| 需求池（待下单） | `purchase_query(kind=demand, status=PENDING)`；统计 `scope=statistics`；父子表视图 `scope=group`；行带 `applyReason` 申请理由（联查申请单实时值） |
| 下单选供应商 | `purchase_query(kind=order, scope=vendor_suggestion, item_ids=物料ID逗号分隔)`——按物料集合推荐历史供应商 |
| 需求↔订单行对照 | `purchase_query(kind=order, scope=order_lines, demand_ids=需求ID逗号分隔)`——需求详情"下单情况"（实际下单物资/规格/单位/数量/金额与需求口径核销对照） |
| 采购订单列表/详情 | `purchase_query(kind=order, ...)`（非超管仅见本人下单）；行带 `salesChanged`（1=关联销售订单已变更，待采购按差异调整）与 `salesChangedSummary` 差异摘要——为 1 先 scope=sales_diff 看差异再 change 改数量 |
| 采购订单销售变更差异 | `purchase_query(kind=order, scope=sales_diff, doc_id=采购订单ID)`——每条关联需求一行：`specification` 销售规格/`poSpecification` 本单采购规格/`specMismatch`/`orderQuantity` 本单订购/`requiredQuantity` 销售需要(订购−已出库)/`appliedQuantity` 申请量/`orderedQuantity` 已下单量/`purchasedQuantity` 已采购/`diffQuantity` 差异/`suggestQuantity` 建议订购(本单+差异)/`salesChanged`/`soCode`/`reqCode`；匹配键=物料ID+(规格ID｜规格文本) |
| 到货通知单/按订单到货记录 | `arrival_notice_query(scope=order_records, order_id=…)`（卷号管理物资的到货行带 `rollCodes`）；订单到货汇总用 `scope=order_info`（默认 order_records） |
| 采购入库单 | `wm_doc_query(doctype=item_recpt, ...)` |
| 来料检验单 | `qc_doc_query(qc_type=iqc, ...)` |
| 供应商退货单/可退批次 | `rt_vendor_query(scope=list/detail/order_stock/check, order_id=…)` |
| 采购看板 | `purchase_board_query(scope=kpi/status_dist/.../invoice_dist)` |

## 三、全流程链路（核心）

```
① 需求池（上游：采购申请审批通过自动拆行入池，见mes-public；
   销售订单缺口生成的"销售补货 SALES"申请同样入池走本流程，带 soCode 关联工作令）：
   purchase_query(kind=demand, status=PENDING) 汇总物料
   管理动作：demand_write(reject 批量驳回；优先级/关闭已下线，需要时走页面)
② 合并下单·解耦模式：purchase_order_write(create_from_demands, [demand_ids] + payload{vendorId..., lines 下单行})
   ——采购订单唯一创建入口，禁止凭空新增。payload.lines 必填（解耦下单契约）：
   [{itemName 或 itemId, quantity>0, unitName?, expectedDate?,
     calcWay 计价口径(qty按数量默认/area按面积/weight按重量/manual手工；非qty须传 amount 金额),
     amount?, demandLinks?: [{demandId, convQuantity 折算需求量?, convUnit 折算单位?, convNote?}]}]
   · 一行可关联多条需求（一对多拆分覆盖）；行级 demandId 单关联也兼容；自由下单行可不关联
   · 行物资/规格/单位留空时从首条关联需求兜底；顶层 demand_ids 为可选兼容字段
   · 下单前建议 vendor_suggestion 选供应商；下单后需求↔订单行核销用 order_lines 对照
③ 订单流转：订单创建即生效（待收货），原 submit/approve/reject/send/update 动作已下线；
   审批动作统一走 approval_write。
   到货前生命周期（purchase_order_write，confirm=true）：
   · change 变更：改单价/改数量/改规格/换供应商（payload 换供应商平铺四件套+lines[{lineId, price?,
     quantity?(>0，按关联需求折算比例同步需求已下单量；来源申请带销售变更标记时需求量随已下单量对齐、
     剩余不回需求池，保存后清除申请标记并在申请留痕)，specification?, specId?, specCode?}]）；
     任一行到过货/已开票/已关闭整单拒绝，落 CHANGE 流转
   · 销售变更联动：销售改单处于"已下单未到货"段时关联申请打"销售已变更"标并站内通知采购员，
     订单行 salesChanged=1 → scope=sales_diff 取差异与 suggestQuantity → 按建议 quantity 走 change
   · cancel 撤销：整单不要了（payload {cancelReason 必填}）；仅未到货可撤（状态+delivered=0 双闸门），
     OPEN 行按关联需求折算量回退需求池、订单置已取消 CANCELED 不计入任何统计；
     来源申请若已无任何在途订单量则从待收货回到已入池 POOLED（销售订单流程显示待下单），
     需求行不删除、重新下单仍关联原申请/销售订单
   · close 关闭：部分交付后剩余不要（payload {closeReason 必填}），未交付量回退需求池、订单置 CLOSED
④ 到货（认领确认口径）：arrival_write(register 登记到货 lines[{lineId 订单行ID,
   itemId 认领台账物资(必填，回写订单行), specId 仓库确认实际规格(必填),
   quantity 实到数量·台账单位(必填>0), qtyOrder 折算需求量·订单需求口径(选填，不传=同实到)}])；
   完成收货用 purchase_order_write(action=finish_arrival, order_id)
⑤ 入库：到货链路生成 arrival_write(create_recpt, auto_submit=true 一步提交；
   need_audit=true 走审核(approve_users)，默认免审一步过账；卷号管理物资按卷录入：行传
   rolls=[{rollCode 卷号, quantity 卷净重}] 一卷一行拆入库行、各卷合计=本次生成量，过账前校验卷号
   全局唯一并登记卷档案（list_roll 查重），未按卷录入后端拦截)；
   手工/补录建单用 item_recpt_write(create → submit → approve/approve_and_execute → execute，
   reject 驳回置回草稿、resubmit 整单重送质检结论保留)——详见mes-warehouse 七
⑥ 退货（质检不合格/多到货退供应商）：
   rt_vendor_query(scope=order_stock, order_id) 取可退批次（合格/不合格已扣在途）
   → rt_vendor_write(create, payload 头+lines) → update(status=APPROVING) 送审
   → approval_write(doc_type=rtvendor) 审批 → rt_vendor_write(execute, rt_id) 扣库存
⑦ 开票/收口：purchase_order_write(invoice 开票登记 → finish 手动完成)
订单"不要了"口径：未到货整单撤销 cancel（回退需求池、不计入统计）；
部分交付后剩余不要走 close 整单关闭；到货后的实物退出走 rt_vendor 退货
关闭需求：MCP 未提供，需在页面操作
```

### 供应商档案（本 Skill 归属）

```
查询：partner_query(partner=vendor, name=...) → vendorId/vendorCode（下单必带）
维护：partner_write(partner=vendor, create/update/delete)——供应商不存在时先建档再下单，
  vendorName 必填（全库唯一）、vendorNick 建议必给（唯一），
  vendorCode 不传自动按 VENDOR_CODE 规则取号；建档成功返回 vendorId 直接续用
```

### 缺料采购捷径（生产侧联动）

```
workorder_query(scope=shortage) → 展示缺口
  → shortage_to_requisition 生成草稿申请 → 后续见mes-public 送审审批
```

## 四、录入规范要点

- **下单 payload（解耦契约）**：vendorId 必带（来自 `partner_query(partner=vendor)`，可先 vendor_suggestion
  看历史推荐）+ lines 下单行必填（行结构见三②）；计价口径 calcWay 非 qty 时必须传 amount（金额留痕标记
  amountOverridden，保存汇总不按数量×单价重算）；需求折算量 convQuantity 不传按行数量等量计。
- **到货 lines**：[{lineId, itemId 认领台账物资, specId 确认实际规格, quantity 实到数量(台账单位),
  qtyOrder? 折算需求量}]——lineId 来自 `arrival_notice_query(scope=order_info)` 的订单行，
  本次数量不得超过（订购-已到货）；台账外自由物资先 item_query 查或建档。
- **采购入库 lines（item_recpt_write）**：approve/approve_and_execute 可传 lines 覆盖数量/货位；
  approve 会签未齐返回 WAITING。
- **开票 payload**：{invoiceAmount 必填, invoiceNo, invoiceTime}。

## 五、前端校验与计算对照（与页面同口径，操作前自查）

**申请**（录入见mes-public）：需求数量>0（2位小数）、明细≥1条、提交前须已选审核人、
申请理由≤500字；修改/提交/删除仅 草稿/已驳回/已取消，撤销仅 待审核/已入池，仅本人可操作。

**需求池**：
- 剩余可下＝需求数量−已下单（≥0）；可下单状态 PENDING/EVALUATING/EVALUATED
  （勾选另含 PARTIAL_ORDERED）；可驳回仅 PENDING/EVALUATING；驳回原因必填≤200字。
- 合并行＝按物料+规格文本分组；下单数量默认＝各来源剩余合计；数量/单价均>0（2位）。
- 数量按来源期望到货升序 FIFO 分摊回需求行，超量全部计入最早来源行；
  期望交货默认＝所选需求最早期望到货日。
- 行金额三口径：qty=数量×单价｜area=宽mm×长m÷1000×单价（不乘数量）｜manual 手填>0，均 2位。
- 实际单价＝采买金额÷下单数量；逾期＝期望到货<今天且状态未收口。

**订单/到货/入库/开票**：
- 剩余未到＝订购−已到货（≥0）；行可入库＝已到货−已入库（≥0，可改小分批）。
- 到货登记至少一行>0；入库进度＝min(round(已入÷分母×100),99)，收口后=100。
- 开票：金额必填>0（2位）、发票号≤64、开票日期≤今天；可开票=未开票且状态已发送后；
  可手动完成=到达货后各状态；可退货=未关闭且已入库>0。
- 采购入库单：批次号默认 yyyyMMddHHmm（需 poCode+生产日期≤今天）。
- 变更/撤销：可变更=未关闭且未开票且整单 delivered 合计=0（行按 lineId 精确匹配，CLOSED 行拒绝；
  改数量>0 且按关联需求折算比例同步需求已下单量）；
  可撤销=状态∈{草稿,审批中,已审批,待收货} 且 delivered 合计=0，cancelReason 必填；
  撤销单不计入看板/统计（CANCELED 过滤）。

**供应商退货（rt_vendor）**：
- 可退量＝合格 okQty−在途占用 / 报废 scrapQty−在途占用（在途=审批中/已审批单占用量）；
  本次退货≤可退量（2位）、至少一行>0、审核人必选；同物料退货合计≤库存池总量，按批次/库位拆行。
- 行必带 batchId（批次管理物料）+ 退出货位三件套；送审前行必须就绪；
  执行后扣减库存；删除仅草稿/已驳回。

## 六、更改规范

| 场景 | 动作 | 前置条件 |
|---|---|---|
| 到货前改订单（价/数量/规格/换供应商） | `purchase_order_write(change, payload+lines)` | 未关闭/未开票且整单无到货 |
| 销售改单后采购跟进 | `purchase_query(kind=order, scope=sales_diff, doc_id)` 看差异 → `purchase_order_write(change, lines[{lineId, quantity}])` | 订单行 salesChanged=1（已下单未到货） |
| 撤销订单（整单不要） | `purchase_order_write(cancel, payload={cancelReason})` | 未到货（状态+delivered=0） |
| 整单关闭（剩余不要） | `purchase_order_write(close, payload={closeReason})` | 待收货/履约中状态 |
| 改采购入库单 | `item_recpt_write(update/resubmit)` | 仅草稿/已驳回 |
| 修改/送审供应商退货 | `rt_vendor_write(update, payload 含 rtId+status)` | 仅草稿/已驳回 |
| 驳回需求 | `demand_write(reject)` | 原因必填 |
| 关闭需求 | 页面操作（MCP 未提供） | |
| 申请类修改/撤销 | 见mes-public | |

## 七、异常处理

| 异常 | 处理 |
|---|---|
| submit 提示缺审核人 | 补 approve_users（账号串，AND会签/OR或签） |
| 到货数量超剩余 | 用 order_info 核对已到货量，向用户提示后按剩余量登记 |
| 审批被驳回 | 告知驳回原因（approval_write(action=record_list) 查时间线），改单重提 |
| 入库单会签未齐 | approve 返回 WAITING 属正常，task_list 查剩余待审人可催办 |
| 退货超可退量 | rt_vendor_query(scope=order_stock) 核对在途占用，按剩余可退量登记 |
| 缺料行含半成品(PRODUCT) | 不可转采购，提示走工单自制 |
| 订单行 salesChanged=1 | 关联销售订单已变更（已下单未到货段）：scope=sales_diff 看差异，按 suggestQuantity 改数量走 change；已到货的由销售侧走 adjust_after_arrival（见 mes-sales） |
