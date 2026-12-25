---
name: mes-purchase
description: 采购订单环节操作规范：需求池、合并下单、到货（先质检后入库）、入库、退货、开票与订单全生命周期，供应商认证与准入、供应商档案（申请与审批见mes-public）
version: 3.7.0
author: YouthClaw
tags: [采购, 需求池, 订单, 到货, 入库, 退货, 开票, 供应商, 认证]
agent: 通用
triggers:
  - "需求池"
  - "采购订单"
  - "下单给供应商"
  - "到货"
  - "采购入库"
  - "紧急放行"
  - "采购退货"
  - "退供应商"
  - "采购开票"
  - "供应商"
  - "供应商认证"
  - "寄样"
  - "认证单"
  - "供应商准入"
  - "缺料采购"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - purchase_query           # 需求池/订单/供应商认证单查询（申请查询见mes-public）
      - demand_write             # 需求池写入（仅驳回）
      - purchase_order_write     # 采购订单写入（合并下单/到货前变更/撤销/关闭/开票/完成）
      - arrival_notice_query     # 到货通知单查询（订单到货记录/到货信息）
      - arrival_write            # 到货登记/撤销到货/生成入库单（免检行）
      - item_recpt_write         # 采购入库单写入（存量补录/审核/执行入库）
      - qc_doc_query             # 来料检验单查询（按到货批次找单/入库申请）
      - qc_doc_write             # 来料检验发起入库申请/驳回重提（先质检后入库）
      - pending_query            # 来料检验待办/入库申请进度
      - rt_vendor_query          # 供应商退货查询（可退批次/复核）
      - rt_vendor_write          # 供应商退货单写入（建单/确认下发/送审/免审/执行）
      - vendor_cert_write        # 供应商认证单写入（发起/下单/质检反馈/采购评判；打样环节走页面）
      - approval_write           # 审批中心（入库单/退货单审批）
      - partner_query            # 供应商档案/准入状态查询（本 Skill 归属）
      - partner_write            # 供应商档案写入、核准准入/退出、客户地址簿（本 Skill 归属）
      - item_query               # 物料台账与开关（认证/来料检/卷号）
      - wm_doc_query             # 采购入库单查询(item_recpt)
      - list_roll                # 卷号查重
      - workorder_query          # 缺料查询（缺料转申请上游）
      - shortage_to_requisition  # 缺料转申请
    access: [read, write]
  need_approval: false
  approval_note: 每次写入前必须向用户复述单据内容并确认（confirm=true 硬约束）
---

# 采购管理操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

> 采购申请的创建/送审/审批是公共能力，见 **mes-public**
> （含缺料转申请 shortage_to_requisition 入口；统一接单的采购履约单由生产侧提交申请，同样入池走本流程）；
> 本 Skill 从需求池开始承接。
> 外采/销售补货申请带 `soCode` 关联销售工作令：销售改单按下单进度自动同步申请
> （未下单自动撤销重写重提 / 已下单未到货打"销售已变更"标），采购侧按下文 ③ 用 sales_diff 跟进。
> 供应商认证、供应商准入与供应商档案在本 Skill 的"供应商"三节；来料检验的录入细节见 **mes-quality**。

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
| 采购订单列表/详情 | `purchase_query(kind=order, ...)`（非超管仅见本人下单）；**默认不含认证样品单 SAMPLE**（样品单在供应商认证里管理，`include_sample=true` 才列出）；行带 `salesChanged`（1=关联销售订单已变更，待采购按差异调整）与 `salesChangedSummary` 差异摘要——为 1 先 scope=sales_diff 看差异再 change 改数量 |
| 采购订单销售变更差异 | `purchase_query(kind=order, scope=sales_diff, doc_id=采购订单ID)`——每条关联需求一行：`specification` 销售规格/`poSpecification` 本单采购规格/`specMismatch`/`orderQuantity` 本单订购/`requiredQuantity` 销售需要(订购−已出库)/`appliedQuantity` 申请量/`orderedQuantity` 已下单量/`purchasedQuantity` 已采购/`diffQuantity` 差异/`suggestQuantity` 建议订购(本单+差异)/`salesChanged`/`soCode`/`reqCode`；匹配键=物料ID+(规格ID｜规格文本) |
| 按订单到货记录 | `arrival_notice_query(scope=order_records, order_id=…)`（含各行明细/入库进度/来料检验单号，卷号管理物资的到货行带 `rollCodes`；登记返回的是**到货批次号**，记录 ID 按批次号在这里匹配） |
| 订单到货信息 | `arrival_notice_query(scope=order_info, order_id=…)`（订单头+行：订购/已到货/已入库数量；`arrivalFinished` 是否已收口） |
| 采购入库单 | `wm_doc_query(doctype=item_recpt, ...)` |
| 来料检验单 | `qc_doc_query(qc_type=iqc, ...)`；按到货批次找单加 `source_doc_type=ARRIVAL_RECORD, source_doc_id=到货记录ID`；某检验单的入库申请 `scope=recpt_apply, doc_id=检验单ID` |
| 来料检验待办/入库申请进度 | `pending_query(qc_type=IQC, recpt_status=PENDING/AUDITING/APPROVED/REJECTED/FINISHED)` |
| 供应商退货单/可退批次 | `rt_vendor_query(scope=list/detail/order_stock/check, order_id=…)` |

## 三、全流程链路（核心）

```
① 需求池（上游：采购申请审批通过自动拆行入池，见mes-public；
   销售订单缺口生成的"销售补货 SALES"申请同样入池走本流程，带 soCode 关联工作令）：
   purchase_query(kind=demand, status=PENDING) 汇总物料
   管理动作：demand_write(reject 批量驳回；优先级/关闭已下线，需要时走页面)
② 合并下单·解耦模式：purchase_order_write(create_from_demands, [demand_ids] + payload{vendorId, freightBearer,
   freightAmount?, lines 下单行})
   ——采购订单唯一创建入口，禁止凭空新增。payload 必填项：
   · vendorId 供应商：须为准入供应商；物料开启供应商认证时该供应商须持该物料合格认证（样品单豁免）
   · freightBearer 运费承担方 OUR我方/VENDOR供应商（我方承担时 freightAmount 必填≥0）
   · lines 下单行（解耦下单契约）：
     [{itemId 物资台账 ID(必填，编码/名称/单位以台账为准——只写名称会被拒绝), specification 规格自由文本?,
       quantity>0, unitName?, expectedDate?,
       calcWay 计价口径(qty按数量默认/area按面积/weight按重量/manual手工；非qty须传 amount 金额),
       amount?, demandLinks?: [{demandId, convQuantity 折算需求量?, convUnit 折算单位?, convNote?}]}]
   · 一行可关联多条需求（一对多拆分覆盖）；自由下单行可不关联；顶层 demand_ids 为可选兼容字段
   · 规格自由输入，到货时由仓库确认实际规格；下单前用 vendor_suggestion / qualified_vendors 选供应商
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
④ 到货（认领确认口径，先质检后入库）：
   arrival_notice_query(scope=order_info, order_id) 核对剩余可到
   → arrival_write(register, order_id, lines=[{lineId 订单行ID, itemId 认领台账物资(必填，回写订单行),
       specId 仓库确认实际规格(必填), quantity 实到数量·台账单位(必填>0),
       qtyOrder? 折算需求量·订单需求口径(台账单位≠订单单位的行必须传，不传=同实到)}],
       freight_bearer?/freight_amount? 运费(不传沿用订单头))
   · 来料需检物料(iqcCheck=Y)与供应商认证样品行：自动建待检来料检验单（UNCHECK）并挂待检虚拟仓
     ——先检验、检完再入库（见 ⑤-A）
   · 免检行：qcState=NO_INSPECT，可直接生成入库单（见 ⑤-B）
   · 要先入库后补检：行上传 emergency="Y" + emergencyReason 原因(必填 ≤255 字)
     → 先正常入库并自动生成补检单（认证样品行紧急放行另需专门权限）
   · 撤销到货：arrival_write(delete_record, record_id)——须全部行未生成入库单、
     关联来料检验单仍为待检验 UNCHECK；已开检/已生成入库单的不能撤销
   订单收口：purchase_order_write(finish, order_id)——到货发生后即可人工收口，未到/未入库的数量不再处理；
   旧的 finish_arrival / create_recpt 两个动作已停用（传入报错并给出替代路径）
⑤ 入库（两条路）：
   A 需检行——由来料检验发起入库申请（唯一入口）：
     qc_doc_query(qc_type=iqc, source_doc_type=ARRIVAL_RECORD, source_doc_id=到货记录ID) 找检验单
     → qc_doc_write(iqc, start) → judge（items：合格/不合格/损耗，合计=到货数）
     → apply_recpt（approveUsers 审核人必填）生成 AUDITING 入库单
     → item_recpt_write(approve_and_execute, recpt_id, lines 逐行带库位三件套)
     入库申请被驳回：qc_doc_write(iqc, resubmit_recpt, …) 重提（质检结论保留）；详见 mes-quality 四
   B 免检行 / 紧急放行行——arrival_write(create_recpt, order_id,
     lines=[{lineId, 仓库/库区/库位ID, produceDate?, lotNumber?, rolls?}], auto_submit=true 一步提交；
     need_audit=true 走审核(approve_users)，默认免审一步过账；
     卷号管理物资按卷录入：rolls=[{rollCode 卷号, quantity 卷净重, specId 本卷规格(必填)}]，
     一卷一行拆入库行、各卷合计=本次生成量，过账前校验卷号全局唯一并登记卷档案（list_roll 查重）)
     需检未检行、已检行都会被跳过（只有整单没有可生成的行才报"请由来料检验发起入库申请"）
     ——调用前先看 order_records 行上的 qcState；行上的 iqcCheck/qcApply 不要再传（工具会剔除）
   item_recpt_write(create → submit → approve/approve_and_execute → execute) 的手工建单链路
   页面已无入口（采购入库页的新增/修改/删除/审核按钮已隐藏，单据一律由到货链路生成），只作存量单据的补录/审核
⑥ 退货（质检不合格/多到货退供应商）：
   rt_vendor_query(scope=order_stock, order_id) 取可退批次（合格/不合格已扣在途占用）
   → rt_vendor_write(create, payload 头+lines)
   → rt_vendor_write(issue, rt_id) 确认下发（PREPARE→CONFIRMED 待出库，必经步骤；由采购确认）
   → 二选一：skip_audit 免审出库（→APPROVED 待执行）｜update(payload 含 rtId + status=APPROVING) 送审
     → approval_write(doc_type=rtvendor) 审批
   → rt_vendor_write(execute, rt_id) 扣库存
⑦ 开票/收口：purchase_order_write(invoice 开票登记 → finish 手动完成)
订单"不要了"口径：未到货整单撤销 cancel（回退需求池、不计入统计）；
部分交付后剩余不要走 close 整单关闭；到货后的实物退出走 rt_vendor 退货
关闭需求：MCP 未提供，需在页面操作
```

### 供应商档案（本 Skill 归属）

```
查询：partner_query(partner=vendor, name=...) → vendorId/vendorCode（下单必带）；
     行带 vendorStatus 准入状态 APPROVED/POTENTIAL/EXIT（vendor_status=… 可按状态过滤）
维护：partner_write(partner=vendor, create/update/delete)——供应商不存在时先建档再下单，
  vendorName 必填（全库唯一）、vendorNick 建议必给（唯一），
  vendorCode 不传自动按 VENDOR_CODE 规则取号；建档成功返回 vendorId 直接续用
  （手工新建的供应商默认 POTENTIAL 潜在，下单前要先核准准入，见下）
```

### 供应商准入（下单认证闸门）

```
手工新建的供应商默认 POTENTIAL 潜在——下单/登记到货会被拒，须先核准：
  核准：partner_write(partner=vendor, action=approve, partner_ids=单个供应商ID, payload{approveRemark?})
        POTENTIAL→APPROVED（已退出可重新核准）
  退出：partner_write(partner=vendor, action=exit, partner_ids=单个供应商ID, payload{approveRemark 退出原因})
        置 EXIT（不校验在途订单与进行中的认证单）
认证评判合格会自动准入；历史档案准入状态为空视为准入。
物料开启供应商认证（item_query(scope=check_flags, item_ids) 的 certFlag=Y）时：
  供应商须已准入且持有该物料合格认证才能下单/登记到货（样品单豁免）；
  下单前预检：purchase_query(kind=vendor_cert, scope=qualified_vendors, item_ids=…)
  → cert_required=false 表示这些物料都没开认证；true 时 vendor_ids 为认证覆盖全部入参物料的供应商
  （后端不判供应商状态，需再用 partner_query(partner=vendor, vendor_status=APPROVED) 叠加过滤）
```

### 供应商认证（本 Skill 归属）

新供应商/新物料准入前的闭环：发起认证 → 提交 → 认证单内下单（生成样品采购单）→ 样品到货登记（自动建来料检验）
→ 来料质检 →（需要则）打样 → 采购评判 合格/不合格。评判合格即取得该物料认证，潜在供应商自动准入。
打样环节（试制判定/打样登记/打样承接）不在 MCP 暴露范围，在页面操作；
来料质检完成后认证单停在"待试制判定/待评判"时，由采购在页面继续推进。

```
查询：purchase_query(kind=vendor_cert)——scope=list(默认) / detail(doc_id=认证单ID)
     stock=认证出入库台账（SAMPLE_IN 样品入库 / ISSUE_OUT 打样领料出库 / PRODUCT_IN 样品产出入库 /
          SEND_OUT 送检消耗 / RTV_OUT 退供出库；台账由各模块过账后异步回写，可能缺行）
     vendor_items=供应商的认证物料清单（doc_id 传供应商 ID；每个物料只保留最新一张认证单，
          conclusion=QUALIFIED 即该物料已认证可买）
     qualified_vendors=下单前供应商预检（见上"供应商准入"）

写入（vendor_cert_write，confirm=true）：
  create   发起认证（payload：itemId 认证物料、vendorId 供应商 必填（潜在/准入均可）；
           报价 quotePrice?/quoteMoq? 起订量/quoteLeadDays? 交期天数；
           样品配置 sampleSource FREE免费寄样·PAID付费试供 / sampleQty? / sampleUnitName? / samplePrice?；
           freightBearer? OUR我方·VENDOR供应商 / freightAmount?；换供信息 oldVendorId? 等；
           同供应商同物料同时只允许一张进行中的认证单；建议样品配置一次带全）
  submit   提交认证（DRAFT→TO_ORDER 待下单）
  order    认证单内下单·生成样品采购单（TO_ORDER→WAIT_ARRIVE 待到货）
           ——不带 sampleSource 时沿用单上已保存的样品配置；带了则全部以本次为准
           （PAID 时 samplePrice 必填、我方承担运费时 freightAmount 必填）；
           生成 orderType=SAMPLE 的采购单，免审批即生效、不进需求池
  → 样品到货：arrival_write(register)——认证样品行自动建待检来料检验
  → 来料质检：qc_doc_write(iqc, judge)（只做质检本身，cert* 打样判定不传——见 mes-quality 四）
  feedback  质检反馈（payload {qcSuggestion USABLE可用/CONDITIONAL有条件可用/UNUSABLE不可用,
           materialFeedback 料况说明·加工评价, scrapQty? 废品数≥0}；仅 FEEDBACK→CONCLUDING；
           入口在检验中心，不在供应商认证页）
  → 需要打样：试制判定/打样登记/打样承接在页面操作（MCP 不接打样，见铁律说明）；
           打样产品入库/过程检验仍走 mes-warehouse / mes-quality
  conclude  采购评判（payload {conclusion QUALIFIED合格/UNQUALIFIED不合格, rejectReason 不合格时必填,
           conclusionRemark?}；仅 CONCLUDING；合格→潜在供应商自动准入；不合格→可 reopen 开下一轮）
  其他：update（仅草稿/待下单；payload 里的 status/conclusion/needTrial 等过程字段会被工具剔除，不会写库）/
       cancel（草稿/待下单→取消并撤销样品单；待到货且样品未登记到货→退回草稿）/
       delete（仅草稿）/
       reopen（仅不合格单；复制物料/供应商/报价/样品配置开一张新草稿，轮次+1）
  「重新送样」(resample) 前端入口已下线，MCP 不提供——整改后用 reopen。
收口：样品采购单不会自动收口，评判后到采购订单页点【完成】：purchase_order_write(finish, order_id)。
```

### 缺料采购捷径（生产侧联动）

```
workorder_query(scope=shortage) → 展示缺口
  → shortage_to_requisition 生成草稿申请 → 后续见mes-public 送审审批
```

## 四、录入规范要点

- **下单 payload（解耦契约）**：vendorId 必带且须准入（来自 `partner_query(partner=vendor)`，可先 vendor_suggestion
  看历史推荐、qualified_vendors 预检认证）+ freightBearer 运费承担方必带 + lines 下单行必填（行结构见三②）；
  行物资必须传台账 itemId（下单物资台账化）；计价口径 calcWay 非 qty 时必须传 amount（金额留痕标记
  amountOverridden，保存汇总不按数量×单价重算）；需求折算量 convQuantity 不传按行数量等量计。
- **到货 lines**：[{lineId, itemId 认领台账物资, specId 确认实际规格, quantity 实到数量(台账单位),
  qtyOrder? 折算需求量, emergency?/emergencyReason? 紧急放行}]——lineId 来自 `arrival_notice_query(scope=order_info)` 的订单行，
  本次数量不得超过（订购-已到货）；台账外自由物资先 item_query 查或建档。
- **入库审核（item_recpt_write）**：approve/approve_and_execute 可传 lines 覆盖数量/货位；
  来料检验发起的入库单本身没有库位，审核时每一行必须带齐 warehouseId/locationId/areaId；approve 会签未齐返回 WAITING。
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
- 到货登记至少一行>0；实到按台账单位、进度按 qtyOrder 需求口径折算（双口径）；
  入库进度＝min(round(已入÷分母×100),99)，收口后=100。
- 开票：金额必填>0（2位）、发票号≤64、开票日期≤今天；可开票=未开票且状态已发送后；
  可手动完成=到货发生后各状态；可退货=未关闭且已入库>0。
- 采购入库单：批次号默认 yyyyMMddHHmm（需 poCode+生产日期≤今天）。
- 变更/撤销：可变更=未关闭且未开票且整单 delivered 合计=0（行按 lineId 精确匹配，CLOSED 行拒绝；
  改数量>0 且按关联需求折算比例同步需求已下单量）；
  可撤销=状态∈{草稿,审批中,已审批,待收货} 且 delivered 合计=0，cancelReason 必填；
  撤销单不计入看板/统计（CANCELED 过滤）。

**供应商退货（rt_vendor）**：
- 可退量＝合格 okQty−在途占用 / 报废 scrapQty−在途占用（在途=草稿/待出库/待审核/待执行的单据都占用量，
  已驳回/已取消不占）；本次退货≤可退量（2位）、至少一行>0、审核人必选；同物料退货合计≤库存池总量，按批次/库位拆行。
- 行必带 batchId（批次管理物料）+ 退出货位三件套；执行时按上限兜底；
  新建后必须先由采购 issue 确认下发，仓库才能送审/免审出库；已下发要改内容先 withdraw 撤回下发；
  执行后扣减库存；删除仅草稿/已驳回。

## 六、更改规范

| 场景 | 动作 | 前置条件 |
|---|---|---|
| 到货前改订单（价/数量/规格/换供应商） | `purchase_order_write(change, payload+lines)` | 未关闭/未开票且整单无到货 |
| 销售改单后采购跟进 | `purchase_query(kind=order, scope=sales_diff, doc_id)` 看差异 → `purchase_order_write(change, lines[{lineId, quantity}])` | 订单行 salesChanged=1（已下单未到货） |
| 撤销订单（整单不要） | `purchase_order_write(cancel, payload={cancelReason})` | 未到货（状态+delivered=0） |
| 整单关闭（剩余不要） | `purchase_order_write(close, payload={closeReason})` | 待收货/履约中状态 |
| 订单收口 | `purchase_order_write(finish, order_id)` | 到货发生后即可（不依赖到货/入库进度） |
| 撤销到货登记 | `arrival_write(delete_record, record_id)` | 全部行未生成入库单、检验单仍为待检验 |
| 改采购入库单 | `item_recpt_write(update/resubmit)` | 仅草稿/已驳回 |
| 入库申请被驳回重提 | `qc_doc_write(iqc, resubmit_recpt, …)` | 仅 REJECTED 的入库单 |
| 退货单确认下发/撤回下发 | `rt_vendor_write(issue / withdraw, rt_id)` | issue：草稿且有行；withdraw：已下发且仓库未开始办理 |
| 修改/送审供应商退货 | `rt_vendor_write(update, payload 含 rtId)`（送审时 payload.status 传 APPROVING） | 改内容仅草稿/已驳回；送审须已确认下发 |
| 驳回需求 | `demand_write(reject)` | 原因必填 |
| 关闭需求 | 页面操作（MCP 未提供） | |
| 供应商核准/退出 | `partner_write(partner=vendor, approve/exit)` | 单个供应商 ID |
| 认证单修改/取消 | `vendor_cert_write(update / cancel)` | update 仅草稿/待下单 |
| 申请类修改/撤销 | 见mes-public | |

## 七、异常处理

| 异常 | 处理 |
|---|---|
| submit 提示缺审核人 | 补 approve_users（账号串，AND会签/OR或签） |
| 下单被拒"供应商未准入/未认证" | `partner_query(partner=vendor)` 看 vendorStatus（POTENTIAL 须先 approve）；物料开认证时用 qualified_vendors 找已认证供应商，或先走供应商认证 |
| 下单被拒"物资必须取自台账" | lines 每行传台账 itemId（只写名称会被拒），先 `item_query` 取 ID 或建档 |
| 到货数量超剩余 | 用 order_info 核对已到货量，向用户提示后按剩余量登记 |
| 登记到货被拒（认证闸门） | 物料 certFlag=Y：供应商须已准入且持该物料合格认证；样品单豁免 |
| 想入库但 create_recpt 没生成 | 需检行不能直接入库：走检验 start→judge→apply_recpt；已检行同样跳过（见三⑤） |
| 审批被驳回 | 告知驳回原因（approval_write(action=record_list) 查时间线），改单重提 |
| 入库单会签未齐 | approve 返回 WAITING 属正常，task_list 查剩余待审人可催办 |
| 退货送审被拒"未确认下发" | 新建的退货单先 `rt_vendor_write(issue, rt_id)` 确认下发，再送审或免审 |
| 退货超可退量 | rt_vendor_query(scope=order_stock) 核对在途占用，按剩余可退量登记 |
| 缺料行含半成品(PRODUCT) | 不可转采购，提示走工单自制 |
| 订单行 salesChanged=1 | 关联销售订单已变更（已下单未到货段）：scope=sales_diff 看差异，按 suggestQuantity 改数量走 change；已到货的由销售侧走 adjust_after_arrival（见 mes-sales） |
| 认证单停在"待试制判定/待评判" | 打样环节 MCP 不接：采购在页面做试制判定/打样登记/打样承接，MCP 只推进到质检与评判 |
| 认证评判后样品单还挂着 | 样品采购单不自动收口，采购订单页【完成】：`purchase_order_write(finish)`（`include_sample=true` 才能在订单列表看到样品单） |
