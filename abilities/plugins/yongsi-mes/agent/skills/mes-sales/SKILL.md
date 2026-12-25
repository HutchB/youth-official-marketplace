---
name: mes-sales
description: 销售全流程操作规范：意向订单（录入/评审/转单）、销售订单查询、录入、流转（确认/接单下发/发货/通知发货/退货/退款/履约/完成）、客户改单变更、客户档案与收货地址簿
version: 3.7.0
author: YouthClaw
tags: [销售, 意向订单, 评审, 订单, 发货, 回款, 退款, 变更, 客户档案]
agent: 通用
triggers:
  - "销售订单"
  - "意向订单"
  - "意向单"
  - "评审"
  - "转单"
  - "新建订单"
  - "客户下单"
  - "确认订单"
  - "接单"
  - "下发生产"
  - "发货"
  - "通知发货"
  - "回款"
  - "退款"
  - "客户改单"
  - "退货登记"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - sales_order_query        # 订单/意向订单/台账/回款/发货退货登记/发货工作台/可用库存
      - intent_order_write       # 意向订单全流程（录入/提交/评审/转单）
      - sales_order_write        # 全流程写入（confirm 硬约束）
      - sales_refund_query       # 退款记录查询
      - refund_write             # 退款单写入（创建/确认/作废/删除）
      - production_order_query   # sales_diff 差异对比 / fulfill_pending 待接单池（变更、接单配套）
      - production_order_write   # 接单下发指定履约方式（fulfill_route）/ 生产侧承接变更
      - purchase_query           # 销售补货申请查重 / 采购进度
      - shortage_to_requisition  # 缺口生成采购申请
      - partner_query            # 客户档案 / 收货地址簿查询
      - partner_write            # 客户档案与收货地址簿写入
      - item_query               # 产品档案/规格
      - wm_doc_query             # 销售出库单查询（doctype=product_sales）
      - approval_write           # 销售出库/退货单审批（需审路径）
    access: [read, write]
  need_approval: false
  approval_note: 每次写入前必须向用户复述单据内容并确认（confirm=true 硬约束）
---

# 销售管理操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

## 一、通用写入安全规范（必须遵守）

1. **先查后写**：salesId/clientId/recordId 等一律先用查询工具获取，禁止编造。
2. **复述确认**：写入前向用户复述将写入的单据内容（订单号/客户/数量/金额等），用户明确同意后调用。
3. **confirm 硬约束**：所有写入动作必须传 `confirm=true`，缺省会被 MCP 直接拒绝。
4. **变更影响大**：改单/删除前必须展示影响（已接单/已出库情况）再确认。

## 二、查询规范

| 需求 | 工具与参数 | 注意 |
|---|---|---|
| 订单列表 | `sales_order_query(scope=list, sales_code/client_name/status...)` | 编号/名称/客户均模糊匹配；行带 `shippedQuantityTotal` 已出库合计、`purchaseStage` 外采采购阶段（按 so_code 关联的采购申请状态推导：REJECTED被驳回/PURCHASING采购中(待审核)/POOLED待下单/ORDERED已下单/ARRIVED已到货/STOCKING采购入库中/ALL_STOCKED待发货）、`purchaseArrived` 采购是否已到货（=1 禁止变更，只能到货后调整）、`productionFinished` 生产是否全部完成（计算列；页面单一"流程状态"标签由此推导：待下发/生产中/待发货/待采购/采购中/待下单/已下单/已到货/采购入库中/部分发货/已发货，底层 status 仍为状态机口径） |
| 订单详情（含行/回款/发票/技术要求） | `sales_order_query(scope=detail, sales_id=…)` | sales_id 来自列表；techRequirement 技术要求随详情返回 |
| 销售台账（一单一行全生命周期） | `sales_order_query(scope=ledger, ...)` | 签约月/回款/开票/归档聚合 |
| 回款流水 | `sales_order_query(scope=payment, payment_month/payment_type...)` | 退款为负金额行 |
| 发货登记列表 | `sales_order_query(scope=ship_records, sales_id=…)` | 取 recordId 用于转出库单 |
| 退货登记列表 | `sales_order_query(scope=rt_records, sales_id=…)` | 取 recordId 用于转退货单 |
| 发货批次与位置 | `sales_order_query(scope=shipment_batches, sales_id+item_id)` | 按物料查全部出库批次（去重倒序）；退货重提的批次可选范围 |
| 订单行可用库存 | `sales_order_query(scope=available_stock)` | 按产品+规格聚合、未冻结在库>0；缺口公式权威来源 |
| 发货工作台（仓库视角） | `sales_order_query(scope=ship_workbench, ship_notice_flag=Y/N, sales_code/client_name)` | 默认排除备货订单；行带 fulfillMode 履约方式、shipNoticeTime·By·Count 通知发货时间·人·次数、pendingShipCount 待出库登记数、outboundStage 出库阶段（AUDITING/CHECKING/TO_EXECUTE/EXECUTED/PARTIAL）；"已通知"的订单优先排序 |
| 采购进度（外采） | `sales_order_query(scope=purchase_progress, sales_id=…)` | 按工作令汇总已生成采购申请的行数量 [{itemId, specId, purchasedQuantity}]（排除已驳回/已取消申请）；补充采购缺口=订购-已出库-已采购 |
| 工作令纠错改号预检 | `sales_order_query(scope=rename_check, sales_id)` | 返回 can_rename 与 blockers（已开工/已发货/采购已下单会被拦）；通过后用 `sales_order_write(change)` 改 salesCode |
| 退款记录 | `sales_refund_query(...)` | |

注意：list/ledger/payment 受数据权限过滤（无 `mes:sales:order:viewAll` 只见本人创建/负责的订单及关联回款）。

## 三、录入规范（新建订单）

前置查询：`partner_query(partner=client)` 取 clientId/clientCode；`item_query(item_or_product=PRODUCT)` 取产品与规格。

```
sales_order_write(action=create, confirm=true, payload={
  salesCode 工作令编号(唯一), orderName,
  orderType 订单类型=履约方式（接单时由此推导自制/外协/采购/直发，转单后不可更改）：
    STANDARD标准 / SAMPLE样品 / EXPERIMENT实验（合同金额非必填）/
    STOCK备货（不发货，可免客户/合同要素）/
    OUTSOURCE外采（采购履约）/ OUTSOURCE_PROCESS外协 / DIRECT_SHIP直发（库存直发），以字典为准；
  clientCode/clientId, orderDate, deliveryDate,
  recipient/tel/address 收货信息（文本快照，取自 partner_query(partner=client, scope=addresses/default_address)）,
  techRequirement 技术要求(选填：客户总体要求纯文本，尺寸公差/外观/性能/包装等；
    接单下发时带出为生产订单快照，下发后修改走销售差异 TECH 承接),
  intentId/intentOrderCode?(由意向订单转单时自动带), remark(≤500),
  lines: [{itemId, specId?, quantity, amount? 行金额手填优先}]
})
```

- 行只传 ID 即可——物料编码/名称/单位按 itemId、规格型号/厚宽长按 specId 由后端自动补齐并校验规格归属；
  传错 itemId/specId（不存在或不属于该物料）会在保存时报错，不静默落空。
- 字段名与 `sales_order_query(scope=detail)` 返回同名（驼峰）。

### 客户档案与收货地址簿（本 Skill 归属）

```
查询：partner_query(partner=client, name=...) → clientId/clientCode（建单必带）
维护：partner_write(partner=client, create/update/delete)——客户不存在时先建档再建单，
  clientName 必填（全库唯一）、clientNick 建议必给（页面/单据显示用，唯一），
  clientCode 不传自动按 CLIENT_CODE 规则取号；建档成功返回 clientId 直接续用
地址簿：partner_query(partner=client, scope=addresses/default_address, partner_id)
       → addressId/addressLabel/recipient 收货人/tel 电话/address 地址/isDefault（默认地址优先）
  新增/修改/删除：partner_write(partner=client, action=address_add/address_update/address_delete)
   address_add：clientId + recipient/tel/address 必填，addressLabel?/isDefault?（客户首条地址强制为默认）
   address_update：address_id + payload（isDefault=Y 清掉同客户其它默认；未传的字段不更新）
   address_delete：address_id（删默认地址后不自动补默认）
开单选用地址：查出后把 recipient/tel/address 三个文本写进销售订单 payload（订单只存文本快照，地址簿后续改动不回写订单）。
```

## 四、意向订单（转正式订单前的内部评审单）

意向订单是销售先把客户需求录入、走内部评审、评审通过后再转成正式销售订单草稿的单据。
四个评审节点**串行**（每个节点对应一个审核组，组内或签）：SC 生产评审 → CK 仓库评审 → CG 采购评审 → SCJQ 生产交期确认。
状态：DRAFT 草稿 / REVIEWING 评审中 / PASSED 已通过 / REJECTED 已退回 / TERMINATED 已终止 / CONVERTED 已转单。

### 4.1 查询（`sales_order_query`）

| 需求 | scope 与参数 |
|---|---|
| 意向单列表 | `scope=intent_list`（sales_code=意向单号模糊、status、tag=标签文字、created_by=创建人账号、order_date_begin/end） |
| 意向单详情 | `scope=intent_detail, intent_id`（含产品行 lines、标签 tags、mine 是否本人提交） |
| 评审视图 | `scope=intent_review_view, intent_id`（roundNo 轮次 / currentNode 当前节点 / canReview 能否评审 / materials 本轮料单 / nodeResults / reviewHistory / presetTags / orderTypes 可选订单类型） |
| 评审工作台 | `scope=intent_workbench`（不分页；全部评审中的意向单按提交时间升序，canReview=待我评审） |
| 接下来由谁评审 | `scope=intent_groups`（四节点各对应一个审核组：nodeCode / members / accountCount / configured 是否已配置） |

### 4.2 录入与流转（`intent_order_write`，confirm=true）

```
create   新增草稿（payload：intentCode 意向单号(必填 ≤32 字、唯一)、requirementText 需求原文(必填)、
           lines 产品行(≥1 行：itemName 产品名称 / specification 规格型号 / quantityText 数量 三项必填，
           itemCode? 物料编码、techRequirement?、salesUser?、freightBearer?、remark?)；
           单头另可带 orderDate? / clientName? 客户名称(自由文本) / clientType? / salesUser? / remark?）
update   修改草稿/已退回（intent_id + payload，整单替换：行全删全插，必须传全量行）
submit   提交评审（intent_id；DRAFT/REJECTED→REVIEWING，轮次+1，只通知生产评审组）
review   评审（intent_id + payload{action: APPROVE 通过 / REJECT 驳回 / RETURN 退回销售, opinion 评审意见必填}）
convert  转正式销售订单（intent_id + payload；仅评审通过 PASSED 且只能转一次）
         → 生成草稿销售订单（PREPARE），data 带 {salesOrderId, salesOrderCode}
         → 之后走第五节：补客户/合同 → confirm 生效 → 接单下发
```

**各节点评审通过时要带的内容（review 的 payload）**

| 当前节点 | 通过时必带 |
|---|---|
| SC 生产评审 | `suggestType` 建议订单类型（取 reviewView.orderTypes 的 value）；`materials` 传全量料单 [{materialName, specification, roughQty, unit}]（整轮重写） |
| CK 仓库评审 | `productInStock` 成品是否有现货 Y/N；`materials` 回写带 materialId 的行 [{materialId, stockFlag ENOUGH够/SHORT不够/SUBSTITUTABLE可替代, buyFlag Y/N 能否买到, buyDays?, arrivalDate?, remark?}] |
| CG 采购评审 | `commitDate` 整单预计到货日期；非"够"的行 `buyFlag` 必填（有"买不到"的行不能通过） |
| SCJQ 生产交期确认 | `commitDate` 承诺交期（转单默认交期取它） |

- **通过前必须已有本节点的一个标签**：`tag`（intent_id + tag_text ≤10 字 + node_code=当前节点码；同节点同文字幂等），`untag` 删标签（tag_id，只能删自己打的）。
- SC 通过后料单 materialId 会重建：CK/CG 评审前必须重新取 `intent_review_view` 的 materials 再标注。
- REJECT=退给紧邻上一节点、同一轮次（生产节点驳回=退回销售）；RETURN=退回销售（REJECTED）。

**convert 的 payload**：`orderType`（必填，取 reviewView.orderTypes：STANDARD/SAMPLE/EXPERIMENT/STOCK/OUTSOURCE/OUTSOURCE_PROCESS/DIRECT_SHIP；转单后不可更改）+
`lines` 转单行（≥1：itemId/specId/quantity>0，intentLineId? 来源意向行，price?/sheetQuantity?/squareQuantity?）+
clientId?/clientName?（对外类型的客户，可后补）+ contractCode?/contractAmount?（标准订单生效时才校验）+ orderName?/deliveryDate?（默认取承诺交期）。

**其他动作**：`withdraw` 撤回（仅提交人；评审中→草稿，本轮无人评审不计轮次）/ `terminate` 终止（仅提交人；不可逆，评审中的待办一并作废）/
`urge` 催办（仅评审中；给当前节点每个待办人发站内信——不限频，勿重复调用）/ `delete` 删除（仅草稿，单个 ID）。

| 异常 | 处理 |
|---|---|
| 评审被驳回 | `intent_review_view` 看 nodeResults 的意见；REJECT 回上一节点、RETURN 回销售，改完 `submit` 重新评审 |
| convert 被拒 | 仅 PASSED 且只能转一次；看 currentNode 是否走完四节点 |
| 提交后想改内容 | `withdraw` 撤回（本轮无人评审不计轮次）→ `update` → `submit` |
| 不确定谁评审 | `scope=intent_groups` 看节点与成员；configured=false 说明审核组没配，请管理员到审核组配置里维护 |

## 五、流转规范（状态机）

```
PREPARE 草稿 ─confirm→ 已生效 ─generate_production（统一接单：按订单类型取默认履约方式）→ 履约单/生产订单（已计划）
  │                                    │
  │（未接单前可 update 多次编辑）        ├─ ship 发货登记 → ship_to_shipment 转销售出库单
  │                                    │   （默认免审：出库单停在"待执行"，此时尚未扣库存）
  │                                    │   → shipment_execute 执行出库（扣库存、回写订单已出库数量）
  │                                    │   需审（系统参数开启审核 / oqcCheck=Y）→ 审批中心 doc_type=productsales
  └─ delete（未出库/退货前可删）         ├─ notify_ship 通知发货（提醒仓库；发货工作台"已通知"优先）
  ↑                                    ├─ rt 退货登记 → rt_to_rtsales 转销售退货单并送审
  └─ revert 撤销（已生效→草稿，独立权限）  ├─ fulfill 履约信息（回款/发票/归档/物流，随时可维护）
                                       └─ finish 手动收口为已完成（完成后仍可退货）
客户改单（已接单后）：change（changeReason 必填）→ 生产侧 production_order_query(scope=sales_diff) 看差异
  → suggestedPath=LIGHT 走 adjust / CHANGE 走 change（见mes-production）
```

### 接单下发（已生效 → 履约单）

- `generate_production(sales_id + lines 产品行 [{itemId, specId?, quantity 数量须等于订购量}]，按产品合并)`：
  一键接单，履约方式按订单类型取默认（外采→PURCHASE 采购履约单、直发→DIRECT_SHIP、外协→OUTSOURCE_PROCESS，其余→MAKE 自制）；
  生成的履约单为已计划 PLANNED 并沿用销售订单名称，生产侧无需再转计划；
  payload 可选 `{techRequirement}`：下发确认值，空=回退销售订单已填要求，写入生产订单快照。
- 要**显式指定**履约方式：`production_order_write(fulfill_route, sales_id, payload{fulfillMode})`（见 mes-production 二·五）。
- 采购履约单的采购申请由生产侧 `production_order_write(fulfill_purchase_req)` 提交，之后走 mes-purchase。

### 外采订单（orderType=OUTSOURCE，以销定采）

不走自制：接单后生成采购履约单，或由页面「下采购申请」（仅已生效订单）一键下采购申请——
`shortage_to_requisition(sales_id + lines)` 按订购量（扣已出库）生成，产品行同样可转采购，订单转「采购中 PURCHASING」；
采购申请通过 `purchase_requisition.so_code`（关联工作令）与销售订单正式关联（销售下的申请自动带；历史无 so_code 的按备注含工作令兜底；
手工建的外采/销售补货申请可在申请页填"关联工作令"）。
采购中改内容按下单进度分三段：
① 未下单（申请为 草稿/待审核/已入池未转订单/已驳回）：change 后系统自动撤销原申请（待审核作废审批任务、已入池删需求池需求）→ 按新数量重写 → 重新提交（沿用原审核人；草稿保持草稿），采购侧无感；
② 已下单未到货（待收货）：原申请保留，打"销售已变更"标记（attr2=SALES_CHANGED，attr3 差异摘要）并站内通知申请人与采购员；
   采购订单列表/变更弹窗同步显示「销售已变更」红标+摘要（列表独立"销售变更"列+整行浅黄底），变更弹窗展示差异明细表（本单订购/销售需要/已采购/差异/建议订购，可一键按建议填充），
   MCP 取差异用 `purchase_query(kind=order, scope=sales_diff, doc_id=采购订单ID)`；采购订单「变更」可直接改订购数量（按关联需求折算比例同步需求已下单量，
   需求量随销售对齐、剩余不回需求池，保存后清除申请标记并留痕）；采购订单撤销后需求按折算量回退、来源申请回到已入池（重新下单仍关联原申请/销售订单）；
   销售订单查看抽屉「采购流程」按 so_code 展示 申请→需求（含采购订单 编号·状态）→ 全链路流转记录（提交/审核/撤销/变更/下单/订单撤销回退）；
③ 已到货（任一关联申请进入 到货/检验/待入库/入库中/全部入库，`purchaseArrived=1`）：change 被拦截，只能走 `adjust_after_arrival`（页面「到货后调整」），三类可组合：
   改数量——按行传调整后数量（≥ 已出库），加量：订单行数量/平方数/行金额按比例同步调大并进追加采购申请；减量：订单行同步调小、发货按调整后数量；
   新增行（客户换规格/换产品）——`newLines [{itemId, specId, quantity, price?, amount?}]` 写入销售订单行（发货按销售单行），新规格**全量**进追加采购申请（需重新采购）；
   取消行——`cancelLineIds` 仅一件未出的行可置 CANCELED（已出库的拦截），原采购量进追减提示；
   发货按调整后的订单行执行（减量/新增行即时生效；取消行不进入发货工作台，ship 登记匹配开放行时直接拒绝）；
   待出库登记（PENDING 发货登记）不拦截调整（发货链路本身不校验超量）：减量/取消时页面确认框与站内消息提醒"登记仍按原数量出库，请仓库核对/撤销"；
   追加（加量+新增行）自动生成一张 so_code 关联的草稿采购申请（需采购提交审核）；追减（减量+取消行）关联申请打标"销售到货后追减…多余请采购退货"并站内通知；
   到货后不再提供原申请撤销重写（避免到货后撤单造成库存/在途不一致，减量统一走采购退货）。
采购申请被驳回会在订单流程状态显示"采购申请被驳回"（变更保存后自动重提）；
到货入库后由仓库在【仓储管理→销售发货】发货（采购中允许登记发货，首次出库执行转出库中）。

### 发货（两步出库）

发货入口在 仓储管理→「销售发货」（mes:wm:salesship:*）；下列 MCP 动作权限仍为销售侧。

```
① notify_ship(sales_id)  通知发货（可选）：提醒仓库，记录通知时间/人，通知次数+1（多次通知累加）
   备货订单不可通知；草稿/审批中/已取消/已关闭/已完成不可通知
② ship(sales_id + lines 本次发货行)  发货登记（FIFO 分配，不生成出库单）
③ ship_to_shipment(record_id, payload 可选：recipient 收货人 / tel / address / carrier 承运商 /
   freightAmount 运费金额 + freightBearer 运费承担方 OUR我方·CLIENT客户（填写后回写销售订单：
   运费=Σ未取消出库单运费，承担方/收货信息取本次出库单）/ remark / approveUsers + approveMode / oqcCheck)
   【默认免审】只生成"待执行 UNEXECUTE"的出库单——**此时尚未扣库存**；
   返回 data=出库单编号 + shipment{shipment_id, shipment_code, status} + next_step 提示
④ shipment_execute(shipment_id)  执行出库：扣库存、回写订单已出库数量，单据 FINISHED
   lines 可选（不传=后端先进先出跨批次自动分配）：[{lineId, quantitySales 出库数量, batchId|batchCode,
   warehouseId/locationId/areaId, rollCode 或 rolls:[{materialStockId, rollCode, quantity}], overReason 超发原因}]
   ——卷号管理物料须选卷整卷出库；要保留自动分配结果的行不必传
⑤ 仅以下情况走审核：系统参数 wm.salesship.approve.enabled=Y，或转单时传 oqcCheck="Y"（先质检后审核）
   → 出库单进入审批，由审核中心 approval_write(act, doc_type=productsales) 审批执行（见 mes-public）
```

履约抽屉"物流信息"按出库单查询回显（不再手工填运费/收货信息，仅维护承担方约定值与物流单号）；
出库单查询：`wm_doc_query(doctype=product_sales, scope=list/detail, doc_code=出库单编号)`。

动作清单（均为 `sales_order_write`，confirm=true）：
`confirm` / `revert 撤销（sales_id；已生效→草稿，仅未接单、未发货、未回款、未履约的订单可撤，
独立权限 mes:sales:order:revert；撤销后需重新 confirm 生效）` /
`generate_production(sales_id + lines 产品行；数量须等于订购量；见上"接单下发")` /
`notify_ship(sales_id) 通知发货` /
`ship(sales_id + lines 本次发货行)` /
`ship_to_shipment(record_id, payload 收货人/承运商/运费/审核人)` → `shipment_execute(shipment_id, lines?)` /
`rt(sales_id + lines 退货行 [{itemId, specId?, quantity}])` → `rt_to_rtsales(record_id, payload 退货原因/备注)` 转退货单并送审 /
`fulfill(payload 含 salesId)` / `finish(sales_id)` /
`update`（草稿，或已生效且未接单；行全删全插须传完整行）/ `change`（已接单/采购中，见下）/
`delete_ship_record` / `delete_rt_record`（仅未转单的登记）/ `delete`（未出库/退货前）/
`shortage_to_requisition(sales_id + lines 缺口行)`——不走下发生产的补货：订单行缺口直接生成
销售补货采购申请（SALES，so_code 关联工作令），生成前按 `purchase_query(kind=requisition, req_type=SALES, so_code=工作令号)` 查重 /
`adjust_after_arrival(sales_id + lines 改数量行 [{lineId, quantity}] + payload {newLines 新增行, cancelLineIds 取消行})`——外采订单采购已到货后（`purchaseArrived=1`）替代 change 的调整入口，
改数量 / 换规格新增行（新规格全量重新采购）/ 取消未发行 可组合；追加自动生成关联采购申请、追减提示采购退货（见上"外采订单"三段式）

**change 的硬性要求**（变更专用表单，口径同页面）：
- payload 为**变更后的完整订单**（同 update），另必填 `changeReason` 变更原因（≤64 字；常用：客户改单/交期调整/规格修正/收货信息变更/合同信息修正/其他）+ 可选 `changeNote` 变更说明（≤255）；
- 字段分级锁定：`orderType` / `clientId` / `orderDate` 不可改（后端拦截；换履约方式或换客户请作废后重新下单）；
- `salesCode` 可改＝**纠错改号**，但已开工/已发货/已下单的订单会被拦截——先 `sales_order_query(scope=rename_check)` 看 blockers；
- 外采订单采购已到货（purchaseArrived=1）不能 change，改走 adjust_after_arrival；已发生出库/退货不可变更；
- 保存后系统同步采购/直发履约单，并通知生产（差异红点）与采购。

### 退款单（refund_write，本 Skill 归属）

```
查询：sales_refund_query(...) → refundId
写入（confirm=true）：
  create  新增退款单 payload={refundCode?(不传自动取号), salesId, rtId?, clientId,
            itemId, quantity, refundAmount 退款金额, ...}
  update  修改（payload 含 refundId；仅待处理可改）
  confirm 确认（payload 含 refundId 完整对象；现金类 REFUND/RT_REFUND 必选退款渠道，金额>0）
  cancel  作废（refund_id + cancel_reason 必填）
  delete  删除（refund_ids 逗号分隔；仅待处理可删）
退款金额敏感：逐字复述金额/客户/关联订单后再确认。
```

## 六、前端校验与计算对照（与页面同口径，操作前自查）

**订单行**：
- 数量>0；行规格二选一（specId 或 厚/宽/长全填）；≥1 行才能保存。
- 平方数＝长m×宽mm÷1000×数量（4位小数）；重量单位（千克/吨/克）不算平方。
- 行金额＝（按平方：平方数｜按数量：数量）×含税单价（2位）；口径随行存（QTY=按数量，空=按平方）；
  总数量/总金额/最终金额＝行合计。
- 精度：厚/宽/克重/数量/单价 2位、长 3位、平方数 4位。
- 签约要素：contractCode 合同编号选填（2026-11-30 起非必填）；contractAmount 合同金额：样品(SAMPLE)/实验(EXPERIMENT)
  订单选填（可为空或0），其余非备货订单必填>0；payableAmount 应付金额选填；备货(STOCK)豁免客户/渠道/合同要素（交期不豁免）。

**数量勾稽**（所有公式与页面一致）：
- 剩余可发＝订购−已出库−出库中（≥0；仅参考，允许超发）；
  出库中＝登记未转单＋已转单未完成/未取消的在途占用。
- 缺口＝订购−已出库−出库中−可用库存（>0 才列；可用库存取 `scope=available_stock`）；
  仅物料行可转采购申请，产品行走接单下发。
- 可退＝已出库−已退货−退货中（≥0）；本次退回≤可退量；批次范围＝`scope=shipment_batches`。

**回款/履约**：
- 净出库＝已出库−已退货；出库平方＝订购平方×净出库÷订购数量；
  按实出库＝净出库×单价 或 出库平方×(行金额÷订购平方)；差价>0.004 红显。
- 待回款＝按实出库应收−已回款（>0.005 预填）；应收默认按实出库可改；口径＝按数量行金额占比>50%→按数量否则按平方。
- 履约保存：每笔回款、每张发票金额>0；发票税率 0-100 默认 13；付款比例＝已回款÷应收×100；
  开票差额＝应收−开票金额；台账差额≠0 红显；回款流水净额＝流入−流出（退款为负行）。

**状态机拦截**（页面口径，MCP 同样遵守）：
编辑限 PREPARE 或已生效未接单；变更限已接单的订单（已下发＋APPROVED/PRODUCING）或采购中（PURCHASING）的外采订单；删除/确定仅 PREPARE；
发货限 APPROVED/SHIPPING；退货限 SHIPPING/FINISHED；通知发货限已生效及之后且未完成（备货订单不可通知）；
履约/回款限非草稿/取消/关闭；完成仅 SHIPPING。

## 七、更改规范

| 场景 | 动作 | 前置条件 |
|---|---|---|
| 未接单前改内容 | `update` | 草稿/已生效均可，已出库/退货后锁定 |
| 已接单后改内容 | `change`（changeReason 必填） | 未发生出库/退货；外采已到货走 adjust_after_arrival；改后提醒用户去生产侧看销售差异 |
| 工作令号写错 | `rename_check` → `change` 改 salesCode | 已开工/已发货/采购已下单会被拦截 |
| 撤销订单回草稿 | `revert` | 已生效且未接单、未发货、未回款、未履约；独立权限 mes:sales:order:revert |
| 回款/发票/归档 | `fulfill` | 已生效订单 |
| 提醒仓库发货 | `notify_ship` | 已生效且未完成；备货订单不可通知 |
| 退款单删除 | `refund_write(delete)` | 仅待处理（`update` 已下线，改内容走页面） |
| 删除 | `delete` | 未发生出库/退货 |

## 八、异常处理

| 异常 | 处理 |
|---|---|
| 订单编号已存在 | 提示换号（salesCode 唯一校验在后端） |
| revert 被拒 | 订单已接单/已发货/已回款/已履约之一，不可撤销回草稿；说明原因，改走 change 或人工流程 |
| generate_production 无产品行 | 先确认订单行，传 lines=[{itemId, quantity 计划生产数量}] |
| 发货库存不足 | 先 `scope=available_stock` 核对可用量，向用户提示缺口，不擅自减量 |
| 转出库单后库存没扣 | 正常：默认免审两步，出库单停在"待执行"，必须再 `shipment_execute` |
| shipment_execute 卷号物料被拒 | 卷号管理物料须选卷整卷出库：lines 里带 rollCode 或 rolls；多卷整卷执行走页面执行抽屉选卷 |
| change 报"已发生出库/退货" | 解释锁定原因，走人工线下流程 |
| change 报"采购已到货" | 外采订单 purchaseArrived=1，改走 `adjust_after_arrival` |
| change 缺变更原因 | `changeReason` 必填 ≤64 字，向用户确认原因后再提交 |
| 用户要"催一下仓库发货" | 用 `notify_ship` 通知发货（发货工作台按"已通知"优先）；页面已无【催处理】按钮，MCP 不提供催处理 |
| 卷号物料一行多卷出库 | MCP 审批执行不传执行明细（rolls 多卷），多卷整卷执行走页面执行抽屉选卷；单卷行/普通物料行 MCP 审批执行不受影响 |
| 退款单改/删被拒 | 单据已确认非待处理状态，确认后走 cancel 作废留痕 |
