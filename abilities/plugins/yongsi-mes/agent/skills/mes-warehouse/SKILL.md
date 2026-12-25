---
name: mes-warehouse
description: 仓储全流程操作规范：库存查询汇总与库龄滞留、备料预告、任务领料退料、产品入库、采购入库（先质检后入库）、外协发出/回货、其他出入库、销售发货两步出库、单据审批执行与追溯
version: 3.9.1
author: YouthClaw
tags: [仓储, 库存, 领料, 退料, 入库, 出库, 备料, 外协, 库龄, 追溯]
agent: 通用
triggers:
  - "库存"
  - "库龄"
  - "滞留"
  - "领料"
  - "备料"
  - "退料"
  - "入库"
  - "出库"
  - "其他入库"
  - "其他出库"
  - "外协"
  - "外协发料"
  - "外协回货"
  - "批次追溯"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - query_stock            # 库存明细/汇总/库龄滞留
      - list_transaction       # 出入库流水
      - list_storage           # 仓库/库区/库位
      - list_batch             # 批次台账+追溯
      - list_roll
      - wm_doc_query           # 10 类出入库单据查询（含外协发出/回货预填）
      - list_stock_alarm       # 库存预警
      - prep_notice_query      # 备料预告（工单BOM需求×领料进度×备料状态）
      - prep_notice_write      # 备料状态标记留痕
      - issue_write            # 生产领料写入
      - rt_issue_write         # 生产退料写入（任务退料/审核/执行退料）
      - product_recpt_write    # 产品入库写入
      - item_recpt_write       # 采购入库单写入（详见七）
      - arrival_write          # 到货登记/撤销到货/生成入库单（免检行）
      - qc_doc_query / pending_query / qc_doc_write   # 来料检验单与入库申请（先质检后入库）
      - outsource_write        # 外协发出单 / 外协入库单写入
      - task_write             # 任务标记外协 / 外协完工（outsource / outsource_close）
      - misc_doc_write         # 其他入库/出库写入（其他出库含 approve_and_execute/recall）
      - approval_write         # 单据审批（9 类单据）
      - sales_order_write      # 销售发货：登记→转出库单→执行出库
      - rt_vendor_query / rt_vendor_write   # 供应商退货（见 mes-purchase）
      - task_query / workorder_query / trace_workorder   # 任务、工单定位
      - partner_query          # 加工商（供应商）与准入状态
      - item_query             # 批次属性配置(scope=batch_config)
      - get_barcode_url / get_item_recpt_print_data
    access: [read, write]
  need_approval: false
  approval_note: 每次写入前必须向用户复述单据内容并确认（confirm=true 硬约束）
---

# 仓储管理操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

> 调拨（transfer）与盘点（stocktaking）页面已隐藏停用，对应表已列清理（生产清理清单 2026-12-23 确认），
> SN 码同理——MCP 不暴露这三块（铁律 6），相关操作/查询走页面或线下；历史单据不在 MCP 查询范围。

## 一、通用写入安全规范（必须遵守）

1. **先查后写**：taskId/itemId/materialStockId/warehouseId/locationId/areaId/单据 ID 先查询获取。
2. **复述确认**：出入库直接影响库存，必须复述物料/数量/货位后确认。
3. **confirm 硬约束**：所有写入必须 `confirm=true`（prefill 预填只读除外）。
4. 执行类动作（execute）才真正加减库存，提交/审核不动库存——向用户说清步骤。
5. **禁止越权造单**：写工具执行前按当前账号 `/getInfo` 按钮权限做门禁，账号没有对应按钮权限时直接拒绝。
   - 销售出库不能手工新建，必须由销售订单发货生成（`sales_order_write`：ship 发货登记 → ship_to_shipment 转出库单
     → shipment_execute 执行出库；默认免审两步，需审走审批中心）；发货入口在 仓储管理→「销售发货」（mes:wm:salesship:*），
     登记转出库单时填运费/承担方（详见 mes-sales 五）；
   - 采购入库必须来自采购订单/到货链路：免检行 `arrival_write(create_recpt)`；需检行先检验、
     再由来料检验发起入库申请 `qc_doc_write(iqc, apply_recpt)`；采购入库页已无手工建单入口；
   - 生产领料必须挂任务（`issue_write`），产品入库必须来自任务/产出（`product_recpt_write`），
     外协发料/回货必须挂已标记外协的生产任务（`outsource_write`），不能用"其他出库/其他入库"替代。
   只有仓储查看权限的账号，查询可正常用，建单/改单/删单一律被拒。

## 二、查询规范

| 需求 | 工具与参数 | 注意 |
|---|---|---|
| 库存明细（批次/库位粒度） | `query_stock(scope=list, item_type_id=分类ID, ...)` | code 类精确匹配，名称模糊；item_type_id 按分类树含子分类过滤；行带 materialStockId |
| 库存汇总（物料+规格聚合） | `query_stock(scope=summary, include_virtual/group_by_spec, item_type_id?)` | 默认剔除线边虚拟仓；item_type_id 同样生效 |
| 库龄滞留清单 | `query_stock(scope=aging_list, category?, age_min/age_max?, move_status?)` | 批次粒度库龄：ageDays 库龄天数/lastOutDate 最后出库日/noOutDays 未动销天数；move_status=never 从未出库 或 传天数 N=未动销超 N 天；按库龄降序 |
| 滞留概览 / 某条滞留库存的出库记录 | `query_stock(scope=aging_overview / aging_outbound, …)` | overview：超 90/180/365 天批次数、最大库龄、从未出库数 + 五段分布；outbound 需 material_stock_id，最多 20 条 |
| 出入库流水 | `list_transaction(business_type=..., ...)` | 推荐按业务类型过滤 |
| 仓库/库区/库位 | `list_storage(level=warehouse/location/area)` | 建单前确认 ID 三件套 |
| 批次台账/正反向追溯 | `list_batch(trace=forward/backward, batch_code)` | 追溯必传完整批次号 |
| 10 类出入库单据 | `wm_doc_query(doctype=..., scope=list/detail/line)` | 采购入库/其他入库/其他出库/生产领料/生产退料/产品入库/销售出库/销售退货/外协发出单/外协入库单（调拨已随页面停用下线） |
| 外协发料/回货预填 | `wm_doc_query(doctype=outsource_issue/outsource_recpt, scope=prefill, task_id)` | 发出单：按任务 BOM 的建议发料行 + 线边料行，带可用库存；入库单：回货行建议 |
| 可回货的外协任务 / 外协可退行 | `wm_doc_query(doctype=outsource_recpt, scope=task_options)` / `scope=returnable_lines(task_id)` | task_options 按工单归组并自带 issueId；returnable_lines=已发出物料扣除已退数量 |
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

到货已改为**先质检后入库**：需检行先检验、检完再入库；免检行才能直接生成入库单（到货登记见 mes-purchase 三④）。

```
A 需检行（来料需检物料 / 供应商认证样品行）：登记到货时自动建待检来料检验单并挂待检虚拟仓
  → 检验 start → judge（合格/不合格/损耗，合计=到货数）
  → qc_doc_write(qc_type=iqc, action=apply_recpt, payload={iqcId, approveUsers 审核人(必填), …})
     生成入库单直接 AUDITING（强制审核）：合格数生成合格行 + 不合格数生成废料行
  → item_recpt_write(approve_and_execute, recpt_id, lines 逐行带库位三件套)   ← 见下"审核入库"
B 免检行 / 紧急放行行：arrival_write(create_recpt, order_id, lines=[{lineId, 仓库/库区/库位ID,
  produceDate?, lotNumber?, rolls?}], auto_submit=true 一步提交；need_audit=true 走审核(approve_users)，
  默认免审一步过账；卷号管理物资按卷录入 rolls=[{rollCode, quantity 卷净重, specId 本卷规格}]）
  ——需检未检行、已检行会被跳过；整单没有可生成的行才报"请由来料检验发起入库申请"
C 存量/补录（页面已无手工建单入口，单据一律由到货链路生成）：
  item_recpt_write(action=create, payload={recptCode?, poCode?, vendorId?, approveUsers?, approveMode?, lines:[...]}, confirm=true)
  → submit（免审单直接转待执行）→ approve / approve_and_execute（审核通过并执行，单事务）
  → reject（驳回置回草稿）→ resubmit（整单重送，质检结论保留不重检）
  → execute（加库存）；update/confirm/delete 仅草稿等可逆状态
```

**审核入库（A/B/C 相同）**：

```
item_recpt_write(approve, recpt_id, lines=[{lineId, quantityRecived?, warehouseId, locationId 库区, areaId 库位}])
或 approve_and_execute 一步完成；会签未齐返回 WAITING
```

- **来料检验发起的入库单本身没有库位**，而审核接口不校验库位——approve / approve_and_execute
  必须给每一行带齐库位三件套（漏传会把库存过账到空库位）。
- execute 前工具会先校验单据必须为 APPROVED（后端执行接口本身不校验状态）。
- 行剩余可入＝订购−已入库（可改小分批）；行数量>0、三级货位必选、规格必选；
  批次物料自动生成批次号需生产日期（≤今天），批次号默认 yyyyMMddHHmm，生成依赖 poCode。
- 单据查询：`wm_doc_query(doctype=item_recpt)`；入库申请进度：`qc_doc_query(qc_type=iqc, scope=recpt_apply, doc_id=检验单ID)`
  或 `pending_query(qc_type=IQC, recpt_status=…)`；入库申请被驳回由质检 `qc_doc_write(iqc, resubmit_recpt)` 重提。
- 标签打印：`get_item_recpt_print_data(recpt_id)`。
- 供应商退货查询与写入见 **mes-purchase 三⑥**（rt_vendor_query / rt_vendor_write）。

## 七·五、外协发出/回货规范（外协领料 / 外协回货）

外协＝把生产任务委托给外协加工商（加工商就是供应商台账，也允许台账外手填名称）。
外协任务不会自动完工：回货齐套后仍要 `task_write(outsource_close)` 才完工。
外协域没有免审开关：发出单只能走审批；入库单的"免审"是 `submit_direct`（提交即过账）。

```
【发出单 outsource_write(doc_type=issue)】状态：PREPARE 草稿 →PURCHASE 待采购处理→ APPROVING 待审核
                                               → APPROVED 待执行 → FINISHED；REJECTED 已驳回 / CANCELED 已取消
① 标记外协：task_write(outsource, task_id)（已标外协的工序任务免做；见 mes-production 二·五）
② 取建议发料行：wm_doc_query(doctype=outsource_issue, scope=prefill, task_id)
   ——source=BOM 按任务 BOM 的建议行 + source=LINE_SIDE 线边料行，带 availableQuantity 可用库存
③ 开单：outsource_write(doc_type=issue, action=create, task_id,
     payload={remark 外协加工/技术要求/规格/交付说明(必填), issueName?, issueDate?, expectRecptDate?}, confirm=true)
④ 写发料行：add_line(doc_id, lines=[{itemId, quantityIssued 发料数量>0, specification?, batchId?/batchCode?, remark?}])
   update_line / delete_lines 改删行（均仅草稿/已驳回；add_line 一次多行无整体事务，失败报错会带已建行数）
⑤ 提交采购处理：submit_purchase(doc_id)（PREPARE/REJECTED→PURCHASE；须已有加工要求与发料行）
⑥ 采购处理：purchase_handle(doc_id, payload={vendorName 加工商(必填，可手填台账外)/vendorCode?(命中台账时必带)/
     processFee? 加工费/freightFeeOut? 去程运费/freightFeeBack? 回程运费/feeRemark? 费用说明/expectRecptDate?/
     approveUsers 审核人账号串(必填)/approveMode OR或签·AND会签}, confirm=true)
   ——费用与费用说明是整组覆盖，不传即清空，每次全量带；PURCHASE→APPROVING
   页面的加工商下拉只列准入供应商（partner_query(partner=vendor, vendor_status=APPROVED)）
   采购退回生产：purchase_reject(doc_id, reason 退回原因必填 ≤500 字)→REJECTED，生产改单后重新 submit_purchase
⑦ 审核：approval_write(action=act, doc_type=outsourceissue, approve_action=APPROVE/REJECT)
   （仅 APPROVING；驳回须填意见；不支持 CANCEL——取消单据用 outsource_write(action=cancel)）
⑧ 执行出库：execute(doc_id)（仅 APPROVED；扣库存、行实发量回写）
   lines 可选 [{lineId, quantityIssued 实发量?, batchId?/batchCode?, warehouseId/locationId/areaId?, rollCode?,
   rolls?: [{materialStockId, rollCode, quantity}]}]——不传=全库先进先出自动分配；
   传了则匹配行的批次/卷号/位置一律以传入为准（要保留的整行回传）
取消/删除：cancel(doc_id)（未过账状态 PREPARE/REJECTED/PURCHASE/APPROVING）/ delete（仅草稿/已驳回）
页面无"直接提交审批"入口，MCP 不提供；"通过并执行出库"拆成审批、执行两步，多卷选卷走页面执行抽屉。

【外协入库单 outsource_write(doc_type=recpt)】状态：PREPARE → APPROVING 待审核 → UNEXECUTE 待执行 → FINISHED；REJECTED/CANCELED
① 找可回货任务：wm_doc_query(doctype=outsource_recpt, scope=task_options, item_name?)
   ——按工单归组 tasks[]，自带 issueId 已执行的外协出库单与 vendorName 加工商
   发出去的料没加工完要退回厂：scope=returnable_lines(task_id) 取可退行
② 开单：create(doc_type=recpt, task_id, issue_id, payload={recptName?, recptDate?, remark?}, confirm=true)
   ——回货必须对上该任务已执行的外协出库单；供应商随出库单带出不可改
③ 写回货行：add_line(doc_id, lines=[{itemId, quantityRecived 合格到货量>0, unqualifiedQuantity 不合格数?,
     warehouseId/locationId(库区)/areaId(库位) 入库位置三件套(提交前必填), batchId?+batchCode? 沿用原批次(退料),
     specId?, rollCode 卷号(卷号管理物料一行一卷), produceDate?/expireDate?/lotNumber?}], confirm=true)
   ——正常回货的实收明细由后端按行自动生成
④ 提交（二选一）：submit(doc_id, approve_users 审核人(必填), approve_mode) 送审
       → approval_write(action=act, doc_type=outsourcerecpt)（仅 APPROVE/REJECT，驳回须填意见）
     或 submit_direct(doc_id) 免审提交——同一调用内直接过账→FINISHED，**没有审核环节**，属写库存操作
⑤ 执行入库：execute(doc_id)（仅 UNEXECUTE；审核通过后；过账并回写行实收量）
⑥ 任务完工：task_write(outsource_close, task_id, payload{reason}, confirm=true)（见 mes-production 二·五）
查询：wm_doc_query(doctype=outsource_issue/outsource_recpt, scope=list/detail/line, task_id=…, partner_name=加工商)
```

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

## 九、更改规范

| 场景 | 动作 | 前置条件 |
|---|---|---|
| 改领料单头 | `issue_write(update)` | 仅草稿/已驳回 |
| 撤回送审 | `rt_issue_write(withdraw)` | APPROVING→草稿 |
| 审核改数量/货位 | `approve(lines 覆盖)` | 待审核状态 |
| 驳回 | 各写工具 `reject(reject_reason)` | 待审核 |
| 删除 | 各写工具 `delete` | 草稿等可逆状态 |
| 采购入库审批 | `item_recpt_write(approve)` 或 `approval_write(act, doc_type=itemrecpt)` | 每行带库位三件套 |
| 撤销到货登记 | `arrival_write(delete_record, record_id)` | 全部行未生成入库单、检验单仍为待检验 |
| 外协单据改单头/行 | `outsource_write(update / add_line / update_line / delete_lines)` | 仅草稿/已驳回；采购处理后先 purchase_reject 退回 |
| 外协采购退回生产 | `outsource_write(doc_type=issue, purchase_reject, doc_id, reason)` | PURCHASE 待采购处理 |
| 外协取消 | `outsource_write(cancel, doc_id)` | 未过账状态 |
| 其他出库撤回提交 | `misc_doc_write(issue, recall, doc_id)` | 待执行/审批通过未执行，仅创建人 |

## 十、前端校验与状态机对照

- 单据行通用：数量>0（2位小数）、三级货位必选；审核中心统一状态机——
  待审批＝APPROVING/AUDITING、可执行＝APPROVED/UNEXECUTE，排除草稿+终态。
- 执行前 confirm 弹窗（MCP 对应 confirm=true 硬约束，等价执行）。
- 库存唯一性：仓库编码/名称全局唯一、库区仓库内唯一、库位库区内唯一
  （维护端点后端存在但 MCP 未接入，走页面）。

## 十一、异常处理

| 异常 | 处理 |
|---|---|
| submit 提示库存不足 | prefill/query_stock 核对，提示缺口，不擅自减量 |
| execute 提示状态不符 | wm_doc_query 查当前状态，按状态机走（execute 前工具会先校验 APPROVED/UNEXECUTE） |
| 上架校验失败（冻结/混放） | 换货位（list_storage 查可用库位）后重提 |
| 退料超已领数量 | prefill 核对各物料可退量，不擅自增量 |
| 到货后要入库，create_recpt 没生成 | 需检行不能直接入库：走检验 start→judge→apply_recpt；已检行同样跳过（见七、mes-purchase 三⑤） |
| approve_and_execute 后库位为空 | 来料检验发起的入库单没有库位，审核时每行必须带库位三件套 |
| 外协单据改不动 | 行增删改/单头修改仅草稿/已驳回；已在采购处理环节的先 purchase_reject 退回 |
| 要求外协"通过并执行"一步完成 | MCP 分审批、执行两步（避免触发全库先进先出）；多卷选卷走页面执行抽屉 |
| 库存对不上 | list_transaction 查流水定位（出入库逐笔核对）；库存日报/收发存报表在页面看，MCP 不接报表类工具 |
| 哪些库存压久了 | query_stock(scope=aging_overview) 看概览 → aging_list 看清单（age_min/age_max、move_status）→ aging_outbound 看近期出库 |
| 调拨/盘点/SN 码 | 页面已隐藏停用、表已列清理（生产清理清单确认），MCP 不暴露（铁律 6） |
