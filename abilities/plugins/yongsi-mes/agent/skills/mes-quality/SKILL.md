---
name: mes-quality
description: 质检全流程操作规范：待检任务、检验单创建、流转与结果录入（IQC来料/IPQC过程/OQC出货/RQC退料），含来料检验"先质检后入库"的入库申请
version: 3.2.0
author: YouthClaw
tags: [质检, IQC, IPQC, OQC, RQC, 检验结果]
agent: 通用
triggers:
  - "质检"
  - "检验"
  - "待检"
  - "来料检验"
  - "过程检验"
  - "出货检验"
  - "退料检验"
  - "合格率"
  - "入库申请"
  - "先质检后入库"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - pending_query      # 待检任务（类型中心列表/入库申请筛选）/计数
      - qc_doc_query       # 四类检验单查询
      - qc_base_query      # 检测模板/检测项/缺陷库
      - qc_doc_write       # 检验单创建/流转/结果录入/来料检验发起入库申请
      - item_recpt_write   # 来料检验入库单审核通过并执行（先质检后入库）
      - arrival_write      # 撤销到货登记（delete_record）
      - wm_doc_query       # 来源单据查询
      - feedback_query     # 报工来源追溯
      - item_query         # 物料档案
    access: [read, write]
  need_approval: false
  approval_note: 每次写入前必须向用户复述检验结果并确认（confirm=true 硬约束）
---

# 质检管理操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

## 一、通用写入安全规范（必须遵守）

1. **先查后写**：检验单 ID/来源单据先查询；缺 defectId/indexId 时先查 `qc_base_query`。
2. **复述确认**：检验结果直接影响下游流转（合格放行/不合格拦截），必须复述
   检验数量/合格数/不合格数/判定结论后确认。
3. **confirm 硬约束**：所有写入必须 `confirm=true`。
4. 合格数+不合格数应与检验数量对得上，不对时先向用户澄清。

## 二、查询规范

| 需求 | 工具与参数 |
|---|---|
| 待检任务/计数 | `pending_query(scope=list, qc_type=..., status=UNCHECK/INSPECTING/FINISHED, ...)` / `pending_query(scope=counts, qc_type=...)`。**不传 status 不是查全部**，而是"待办"口径：待检测/检验中 + 到货来源已完成但未发起入库申请的来料检验 + 全消耗未入库的来料检验 |
| 来料检验的入库申请进度 | `pending_query(qc_type=IQC, recpt_status=PENDING/AUDITING/APPROVED/REJECTED/FINISHED)` | 待发起/审核中/待执行/已驳回/已入库；列表行另带 recptApplyCode 入库单号与驳回原因 |
| 按到货批次找来料检验单 | `qc_doc_query(qc_type=iqc, source_doc_type=ARRIVAL_RECORD, source_doc_id=到货记录ID)` | 先质检后入库的入口 |
| 某检验单的入库申请 | `qc_doc_query(qc_type=iqc, scope=recpt_apply, doc_id=检验单ID)` | 返回关联入库单头+行；尚未发起为 applied=false |
| 检验单列表/详情 | `qc_doc_query(qc_type=iqc/ipqc/oqc/rqc, scope=list/detail, ...)` |
| 检测模板/检测项/常见缺陷 | `qc_base_query(kind=template/index/defect, ...)` |
| 来源追溯 | `wm_doc_query`（入库/退料单）、`feedback_query`（报工） |

## 三、检验类型与差异

| 类型 | 场景 | 建单关键字段 | 特有动作 | 勾稽基数 |
|---|---|---|---|---|
| iqc 来料 | 采购到货（需检行登记到货时自动建单，来源 ARRIVAL_RECORD） | vendorId、quantityRecived 接收数 | start 开始；judge 行录入（合格+不合格+损耗=到货数）；apply_recpt 发起入库申请 | 接收数 quantityRecived |
| ipqc 过程 | 工序报工 | workorderId/taskId、ipqcType、quantityCheck | start；judge 行录入+汇总 | 接收数 quantityRecived |
| oqc 出货 | 销售发货 | clientId、batchCode、quantityOut 发货数 | 无 start（submit 直接入检验中） | 发货数 quantityOut |
| rqc 退料 | 生产/委外/销售退货 | rqcType(PRQC/SRQC/CRQC)、sourceDocId | start；judge | 接收数 quantityRecived |

## 四、标准流转与结果录入

```
建单：qc_doc_write(create, payload 含 templateId/items, confirm=true)
提交：qc_doc_write(submit, doc_id)          ← 草稿→待检验（oqc 直接到检验中）
开始：qc_doc_write(start, doc_id)           ← iqc/ipqc/rqc；谁开始谁负责
录结果（二选一）：
  finish（完成检验，含来源单据回写）：
    payload={单据ID字段, quantityQualified, quantityUnqualified,
             cr/maj/minQuantity 缺陷数, checkResult(ACCEPT/REJECT),
             inspectDate, inspector}
  judge（判定即完成/行录入一步提交）：payload={单据ID字段, 行数据, 判定}
删除：delete（草稿等可逆状态）
```

**iqc 例外**：finish 不录数量（只把检验中的单置为完成），合格/不合格数量由 judge 的 items 逐行录入后汇总——
来料检验一律用 judge 完成检验。iqc 的 delete 只放行草稿（页面只给草稿删除按钮，且删掉到货来源的检验中单据后
待检虚拟仓挂账冲不掉）；要撤销到货用 `arrival_write(delete_record)`（须检验单仍为待检验 UNCHECK）。

### 来料检验先质检后入库（需检行入库的唯一入口）

```
① 找单：qc_doc_query(qc_type=iqc, source_doc_type=ARRIVAL_RECORD, source_doc_id=到货记录ID)
   或 pending_query(qc_type=IQC)（不传 status=待办口径）
② qc_doc_write(qc_type=iqc, action=start, doc_id, confirm=true)          ← 待检验→检验中
③ qc_doc_write(qc_type=iqc, action=judge, payload={iqcId, items:[{itemLineId,
     quantityQualified 合格数, quantityUnqualified 不合格数, quantityLoss 检验损耗, checkResult}],
     remark?}, confirm=true)   ← 三者合计须等于到货数量；全消耗（合格=不合格=0）的单据不能发起入库
④ qc_doc_write(qc_type=iqc, action=apply_recpt, payload={iqcId, approveUsers 审核人账号串(必填),
     approveMode?, produceDate?/lotNumber?(批次规则需要时必填), 可选 warehouseId+locationId+areaId
     （三组 ID 全带才生效）}, confirm=true)
   ——生成入库单直接 AUDITING 审核中：合格数生成合格行 + 不合格数生成废料行；data={recptId, recptCode, status}；
   卷号管理物料不支持此入口；判定需要打样的单据发起入库时合格数必须>0
⑤ item_recpt_write(action=approve_and_execute, recpt_id, lines=[{lineId, warehouseId, locationId 库区,
     areaId 库位}], confirm=true)
   ——该入库单本身没有库位，审核时每一行必须带齐库位三件套（审核接口不校验库位，漏传会直接过账到空库位）
被驳回：整单重提——qc_doc_write(qc_type=iqc, action=resubmit_recpt, payload={recptId,
   lines[每行库位三件套], approveUsers?, approveMode?}, confirm=true)，质检结论保留不重检，回到 AUDITING
```

免检行不走这里：登记到货后直接 `arrival_write(create_recpt)`（见 mes-purchase ⑤）。

### 供应商认证样品的检验

认证样品的来料检验（iqc 头带 vendorCertId）在 MCP 里只做质检本身：start → judge 录合格/不合格/损耗。
打样判定（certNeedTrial 等 cert* 内联字段）不适合给 agent 调用，MCP 不传——工具会把 payload 里的
cert* 字段剔除，认证单会停在"待试制判定/待评判"，由页面继续推进（试制判定/打样登记/打样承接/质检反馈）。

- 单据 ID 字段名按类型：iqcId / ipqcId / oqcId / rqcId（payload 里带上）。
- 建单头与物料行 items 只传 itemId 即可——物料编码/名称/规格/单位由后端自动补齐
  （ipqc 头从工单强制带出；行未传 itemId 时跟随头物料），传错 ID 保存时报错不静默落空。
- 结果回写：iqc 回写采购入库待检行、ipqc 关联报工、oqc 回写销售出库、rqc 回写退料单。

## 五、前端校验与计算对照（与页面同口径，录结果前自查）

**应检量（calcSampleQty，按模板方案）**：
- ALL 全检 / SKIP 免检 ＝ 接收数（oqc 为发货数）；
- SAMPLE 抽检：比例方案＝ceil(基数×比例/100)，固定值方案＝固定数；
  再取 max(最低检测数)（模板检测项 quantityCheck，≥1），最后 min(基数) 封顶。

**行级勾稽（检验项录入）**：
- 合格默认＝检测−不合格（未填或 0 时自动带出，保存前强制重算）；
- 约束：不合格≤检测、检测≤基数（接收/发货数）；提交校验 合格+不合格≤基数。
- IQC 不得少检：合格+不合格 ≥ 方案应检量；到货来源的待检单 judge 录入：合格+不合格+损耗 = 到货数量。
- 行结论自动翻转：不合格>0 → REJECT，否则 ACCEPT；未落结论默认 ACCEPT。
- 待检中心提交：方案必选（否则检测项为空）；至少一行数量>0；合格/不合格联动互压不超上限。
- 单据落库：行 quantityCheck＝合格+不合格，完成检验由后端从行表汇总回写来源单据。

**来源基数提醒**：报工数量与合格数的关系在报工环节（提交即置 合格=报工数，见mes-feedback），
质检判定发生在入库/检验环节——两类"合格"口径不要混淆。

## 六、自然语言结果录入示例

用户："工单 MOxxx 合片工序检 10 件合格 8 件，2 件表面气泡"

```
① pending_query(qc_type=PQC) 或 qc_doc_query(qc_type=ipqc, workorder_code=MOxxx)
   找到检验中/待检验的单据（无则先建单）
② qc_base_query(kind=defect, name=气泡) 找缺陷依据（向用户确认缺陷归类）
③ 复述：检验10 合格8 不合格2（气泡/外观类），判定=？
④ qc_doc_write(qc_type=ipqc, action=finish/judge, payload={ipqcId, ...}, confirm=true)
```

## 七、异常处理

| 异常 | 处理 |
|---|---|
| 找不到检验单 | 从 pending_query 待检入口走，或按来源单（wm_doc_query）反查 |
| oqc 调 start 报错 | oqc 无开始环节，submit 后直接 finish/judge |
| 缺陷不知道归类 | qc_base_query(kind=defect) 列缺陷库让用户选 |
| 结果数量矛盾 | 合格+不合格 ≠ 检验数时先澄清，禁止自行凑数 |
| IQC 提示少检 | 合格+不合格须≥方案应检量，补足检测数或与用户确认漏检原因 |
| 到货来源的检验单删不掉 | iqc 仅草稿可删；要撤销到货用 arrival_write(delete_record)（检验单须仍为待检验） |
| apply_recpt 被拒"全消耗" | 合格与不合格都为 0 的单据不能发起入库，向用户确认是否损耗记账 |
| 入库申请被驳回 | qc_doc_query(scope=recpt_apply) 看驳回原因 → resubmit_recpt 带每行库位三件套重提 |
