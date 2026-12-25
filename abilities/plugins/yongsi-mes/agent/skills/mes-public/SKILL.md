---
name: mes-public
description: 通用工作方式与跨环节公共能力操作规范：先查后写、复述确认；采购申请（创建/送审/审批）、我的消息与审批中心（9 类单据）、主数据（物料/规格/分类/单位/车间/工作站）查询与维护
version: 2.5.0
author: YouthClaw
tags: [公共, 采购申请, 审批, 消息, 主数据, 物料]
agent: 通用
triggers:
  - "采购申请"
  - "提个申请"
  - "买点东西"
  - "申请采购"
  - "我的申请"
  - "审批"
  - "审核"
  - "催办"
  - "我的消息"
  - "未读消息"
  - "有什么通知"
  - "待办"
  - "物料"
  - "新建物料"
  - "产品档案"
  - "规格"
  - "物料分类"
  - "计量单位"
  - "车间"
  - "工作站"
  - "物料编码"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      # 采购申请（公共）
      - purchase_query           # kind=requisition 申请查询
      - requisition_write        # 申请创建/修改/提交/撤销/删除
      - approval_write           # 审批动作/记录/任务/催办/待办计数
      - workorder_query          # scope=shortage（缺料转申请上游）
      - shortage_to_requisition  # 缺料转申请
      # 消息
      - message_query            # 收件箱/未读数/发件箱/详情
      - message_write            # 已读/删除/撤回/发送
      # 主数据
      - item_query               # 物料/规格/分类/编码建议/批次配置
      - list_unit_measure        # 计量单位
      - org_query                # 车间/工作站
      - md_write                 # 主数据增删改/物料启停
      - get_barcode_url          # 物料条码
      - system_query             # 用户/角色/部门/岗位只读（选审核人用）
      # 正文引用的单据工具（审批前调单、各域专用审核）
      - wm_doc_query             # 调出待审单据（如 doctype=itemrecpt）
      - issue_write / rt_issue_write / product_recpt_write / feedback_write   # 领料/退料/产品入库/报工的专用审核
      - purchase_order_write     # 采购订单（审批流程已下线，仅作说明引用）
      - outsource_write         # 外协单据取消 / 审批通过后执行
    access: [read, write]
  need_approval: false
  approval_note: 审批/主数据/消息删除等写入前必须向用户复述内容并确认（confirm 硬约束）
---

# 公共事务操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

> 三块跨环节公共能力：**一、采购申请**（任何角色可发起）、**二、我的消息与审批中心**、
> **三、主数据**。供应商档案见mes-purchase，客户档案见mes-sales，BOM 见mes-production。

>
> 本说明书同时是涌思&城资MES 技能的对话入口：任何 MES 任务都先按下面的通用工作方式执行。

## 通用工作方式（所有 MES 任务先读）

1. **先定位，再加载对应说明书**：先判断任务属于哪个业务域，按需加载对应 skill：`mes-production`（生产订单与工单）、`mes-feedback`（报工工时）、`mes-process`（工艺）、`mes-warehouse`（仓储领退与出入库）、`mes-purchase`（采购订单到货）、`mes-sales`（销售订单）、`mes-quality`（质检）、`mes-equipment`（设备点检维修）；采购申请、审批、消息、主数据及无法归类的事项用本说明书。
2. **先查后写**：任何写入前，先用查询工具拿到真实对象与当前状态；ID、编码、数量只能来自查询结果或用户明说，不得编造。
3. **复述再确认**：写入前用用户语言复述：对哪个对象、改哪些字段、多少数量、会牵动什么（扣库存、生成下游单据等）。用户明确同意后才传 `confirm=true`；用户没同意就只做查询。用户说「先别动」时立即停。
4. **流程一步步走，每步核对**：一条完整业务链（申请→审批→下单→到货→入库；工单→排产→领料→报工→入库）按顺序推进，每步写入后用查询核对返回的单据号与状态，再做下一步。
5. **被拒绝时说清楚**：confirm 拒绝、按钮权限不足、状态不允许，都把原因原文讲给用户并给出可执行的下一步，不要重复撞同一次调用，更不要试图绕过权限。
6. **连接与边界**：用户问「连上了吗 / 为什么不能用」时调用 `mes_status`；未连接就调用 `mes_open_workbench` 把用户带去登录。不需要只做 MES：宿主已启用的通用能力（读文件、检索、解释代码、查资料等）照常可用，任务需要就直接做；MES 查询与写入仍按以上纪律执行。

**沟通习惯**：中文回答；先给一句结论，再给关键数据（编码、数量、状态、单据号），最后给下一步建议。表格只挑用户关心的列，不要整段贴 JSON。涉及金额、数量、交期、删除类操作，宁可多问一句。不替用户做业务决策（要不要下单、批不批），只把数据和影响摆清楚，由用户决定。

## 〇、通用写入安全规范（必须遵守）

1. **先查后写**：reqId/itemId/messageId 等一律先查询获取，禁止编造。
2. **复述确认**：写入前复述内容（申请物料数量/审批单据/档案字段），用户同意后执行。
3. **confirm 硬约束**：所有写入必须 `confirm=true`（消息已读类轻量动作除外）。
4. 审批动作前必须先调出单据内容复述；驳回必须带意见。
5. 主数据被全系统引用，写入前完整复述档案字段；删除被引用校验拒绝时向用户解释。

---

# 一、采购申请

采购申请是跨环节公共能力：生产缺料、办公物资、备件、服务类采购都从这里发起。
审批通过后自动拆行进入需求池，后续下单/到货/入库由**mes-purchase** 承接。

## 1.1 查询

| 需求 | 工具与参数 |
|---|---|
| 我的申请列表/详情 | `purchase_query(kind=requisition, ...)`（非审批人只看本人）；行带 `soCode` 关联工作令 |
| 已审核视角（审核工作台历史） | `purchase_query(kind=requisition, status_scope=done)`（通过+驳回） |
| 备注查重（缺料防重复申请） | `purchase_query(kind=requisition, remark=工单号)` |
| 按销售工作令查申请 | `purchase_query(kind=requisition, so_code=工作令)`——精确匹配；外采/销售补货申请查重、销售改单同步用 |
| 申请全链路流转 | `purchase_query(kind=requisition, scope=detail, doc_id=申请ID, full_flow=True)`——flowRecords 合并需求行+关联采购订单流转记录（口径见 mes-purchase 二） |
| 选审核人（核实账号） | `system_query(scope=user, nick_name=姓名)` → 取 userName 作 approve_users；角色 `scope=role`、部门 `scope=dept`、岗位 `scope=post` | 只读、不含联系方式字段；账号无 system:*:list 权限时后端拒绝 |
| 审批时间线 | `approval_write(action=record_list, biz_type=PURCHASE_REQUISITION, doc_id)` |
| 当前待审人 | `approval_write(action=task_list, biz_type=PURCHASE_REQUISITION, doc_id)` |

## 1.2 录入

```
① 定物料：item_query(item_name=...) → itemId（每行）
② requisition_write(action=create, payload={
     reqName, reqType: PRODUCTION生产物资/OFFICE办公/SPARE备件/SERVICE服务/SALES销售补货(系统生成),
     deptId 需求部门, applyUser 申请人, urgency: NORMAL/URGENT/VERY_URGENT,
     expectedDate 期望到货(yyyy-MM-dd), applyReason 申请原因(≤500字),
     soCode 关联销售订单工作令(外采/销售补货申请建议填写；销售下的申请自动带；销售改单时系统按此
       找到申请：未下单自动撤销重写重提 / 已下单未到货打"销售已变更"标),
     lines: [{itemId, quantity(>0, 2位小数), ...}]
   }, confirm=true)   ← 草稿；明细≥1条
③ requisition_write(action=submit, req_id, approve_users=审核人账号串,
     approve_mode=AND会签/OR或签, confirm=true)   ← 提交前必须已定审核人
```

申请行只传 itemId（可选 specId）即可——物料编码/名称/单位与规格文本由后端自动补齐并校验归属；
申请行文本是需求池→采购订单→到货→入库整条链路的源头，先 `item_query` 拿准 ID 再提交。
规格文本分段拼名＝厚/宽mm*长m*克重g/m²（`*` 分隔，见 3.4 规格解析）。

### 缺料转申请（生产侧快捷入口）

```
workorder_query(scope=shortage, workorder_ids/production_order_ids)
  → 展示缺口 → 勾选物料行
  → shortage_to_requisition(lines=缺料行, workorder_codes=[...], confirm=true)
  → 草稿（名称带"xx工单缺料补货申请"前缀）→ submit 送审
  提交前用 remark 查重避免重复申请；半成品行(PRODUCT)不可转采购
```

## 1.3 审批与流转

```
草稿 PREPARE ─submit(指定审核人)→ 待审核
  ├─ approval_write(act, doc_type=requisition, doc_id, approve_action=APPROVE)
  │    → 通过自动拆行入需求池（后续见mes-purchase）
  ├─ approve_action=REJECT（action_opinion 驳回原因）→ 退回申请人修改重提
  └─ requisition_write(cancel) 撤销（草稿/待审核/已入池；同时作废审批任务）
催办：approval_write(action=urge, biz_type=PURCHASE_REQUISITION, doc_id, confirm=true)
```

| 场景 | 动作 | 前置条件 |
|---|---|---|
| 修改申请 | `requisition_write(update, payload 含 reqId)` | 仅本人草稿/已驳回 |
| 撤销 | `requisition_write(cancel)` | 草稿/待审核/已入池 |
| 删除 | `requisition_write(delete, req_ids)` | 仅草稿/已驳回 |

| 异常 | 处理 |
|---|---|
| submit 缺审核人 | 用 system_query(scope=user, nick_name=姓名) 核实账号后补 approve_users；仍不确定再问用户，不猜 |
| 被驳回 | record_list 查原因，update 修改后重新 submit |
| 缺料行含半成品 | 不可转采购，提示走工单自制 |

---

# 二、我的消息与审批中心

## 2.1 消息查询

| 需求 | 工具与参数 |
|---|---|
| 我的收件箱 | `message_query(scope=my_list, title/message_type...)` |
| 未读数 | `message_query(scope=unread_count)` |
| 我发送的 | `message_query(scope=sent_list)` |
| 消息详情 | `message_query(scope=detail, message_id=…)` |
| 待办总览 | `approval_write(action=pending_counts)`（9 类单据待审批/待执行计数，按 level 降序处理） |

消息由业务动作自动推送（审批提醒/催办/撤回通知等带按单据类型的 jumpUrl 直达处理页，
报工送报工审核页），弹窗"去处理"按钮按 jumpUrl 跳转。

## 2.2 消息操作

| 动作 | 调用 | confirm |
|---|---|---|
| 标记已读（单条/批量/全部） | `message_write(action=read/read_batch/read_all)` | 不要求 |
| 标记未读 | `message_write(action=unread, message_ids)` | 不要求 |
| 删除我收到的/我发送的 | `message_write(action=delete_my/delete_sent, message_ids, confirm=true)` | 必须 |
| 撤回（2 分钟内） | `message_write(action=recall, message_id, confirm=true)` | 必须 |
| 撤回后重发 | `message_write(action=resend, message_id, payload?, confirm=true)` | 必须 |
| 再次通知 | `message_write(action=renotify, message_ids, confirm=true)` | 必须 |
| 发送新消息 | `message_write(action=send, payload={messageTitle, messageContent, jumpUrl?, recipientIds/deptIds/roleIds}, confirm=true)` | 必须（需权限） |

## 2.3 审批中心

```
待办总览：approval_write(action=pending_counts)  ← 9 类单据待审批/待执行计数
单据审批：approval_write(action=act, doc_type=…, doc_id=…,
          approve_action=APPROVE/REJECT/CANCEL, action_opinion=…, confirm=true)
审批时间线：approval_write(action=record_list, biz_type=…, doc_id=…)
当前待审人（会签/或签）：approval_write(action=task_list, biz_type=…, doc_id=…)
催办：approval_write(action=urge, biz_type=…, doc_id=…, confirm=true)
```

**doc_type（可审批单据）**：miscrecpt 其他入库 / miscissue 其他出库 / itemrecpt 采购入库 /
productsales 销售出库 / rtvendor 供应商退货 / rtsales 销售退货 / requisition 采购申请 /
outsourceissue 外协发出单 / outsourcerecpt 外协入库单（后两类仅 APPROVE/REJECT、驳回必须填意见；
取消单据用 outsource_write(action=cancel)，通过后用 outsource_write(action=execute) 执行）。
**通过即执行**：其他入库（miscrecpt）APPROVE 通过时同一事务内直接执行入库——失败连同通过一起
回滚、任务保持待处理并反馈原因，通过后无需再 execute。
**领料明细口径**：生产领料(ISSUE)审批物料明细展示"申请领料数"（用户提交审核时快照
quantity_applied，审核/执行调整不覆盖、重提刷新；历史单无快照回退应领量 quantityRequired）。
**biz_type 字典（记录/任务/催办）**：MISC_RECPT / MISC_ISSUE / ITEM_RECPT / PRODUCT_SALES /
ISSUE 生产领料 / RT_ISSUE 生产退料 / PRODUCT_RECPT 产品入库 / PURCHASE_REQUISITION /
PURCHASE_ORDER / RT_VENDOR / FEEDBACK 报工 / RT_SALES / OUTSOURCE_ISSUE 外协发出 / OUTSOURCE_RECPT 外协入库。

注意：领料/退料/产品入库/报工有各自专用审核工具
（issue_write / rt_issue_write / product_recpt_write / feedback_write 的 approve/reject），
优先用专用工具；其余单据审批走 approval_write(act)。
采购订单审批流程已下线（创建即生效·待收货），不要再调用 purchase_order_write 的审核动作。
审批可操作判定与页面同口径：状态在待审批集合且当前账号在审核人名单（驳回必填意见，通过可选）。

### 审批标准动作链

```
① pending_counts 看有哪些待办
② 用对应模块查询工具调出单据（如 wm_doc_query(doctype=itemrecpt, doc_id=…)）
③ 复述单据关键内容（供应商/物料/数量/申请人）
④ 用户同意 → approval_write(act, confirm=true)；驳回带意见
⑤ 需要时 record_list 展示审批历史
```

| 异常 | 处理 |
|---|---|
| 会签未齐显示待审核 | task_list 查剩余待审人，可 urge 催办 |
| 撤回超时（>2分钟） | 只能发新消息更正 |
| 发送消息无权限 | send 需 system:message:add 权限，提示走页面 |

---

# 三、主数据

覆盖：物料/产品、规格、物料分类、计量单位、车间、工作站。
**先查重后新建**：编码/名称唯一（item 是 code+name 双唯一，车间/工作站同）。

## 3.1 查询

| 需求 | 工具与参数 | 注意 |
|---|---|---|
| 物料/产品列表 | `item_query(scope=list, item_name/specification..., with_specs=true)` | 编码/名称/规格均模糊 |
| 物料详情（规格+批次配置+SIP/SOP） | `item_query(scope=detail, item_id=…)` | |
| 规格明细 | `item_query(scope=spec, item_id/spec_name...)` | |
| 物料分类树 | `item_query(scope=type, tree=true)` | |
| 新物料编码建议 | `item_query(scope=next_code, item_type_id=…)` | 前缀.3位流水，含空缺回填 |
| 批次属性配置 | `item_query(scope=batch_config, item_id=…)` | 入库加行前必查 |
| 物料开关（认证/来料检/卷号） | `item_query(scope=check_flags, item_ids=逗号分隔)` | 下单/登记到货前判断认证闸门、来料检验、卷号录入约束 |
| 计量单位/换算 | `list_unit_measure(primary_id=…)` | 主单位下查子单位换算率 |
| 车间/工作站 | `org_query(org=workshop/workstation, ...)` | 工作站带线边库三件套 |
| 物料条码 | `get_barcode_url(barcode_type=ITEM, ...)` | |

## 3.2 录入

### 新建物料（标准链）

```
① item_query(scope=type, tree=true) 选分类 → itemTypeId
② item_query(scope=next_code, item_type_id) 取编码建议 → itemCode（向用户确认）
③ list_unit_measure 确认单位 → unitOfMeasure
④ md_write(kind=item, action=create, payload={
     itemCode(≤64), itemName, itemTypeId, itemOrProduct: ITEM物料/PRODUCT产品/SPARE备件,
     unitOfMeasure, specification 默认规格, batchFlag 批次管理 Y/N, rollFlag 卷号管理,
     iqcCheck 来料检验 Y/N、certFlag 供应商认证 Y/N(开启后只能向持有该物料合格认证的准入供应商下单),
     safeStockFlag+minStock+maxStock 安全库存(2位小数), specs: [规格集合], remark(≤250)
   }, confirm=true)
⑤ 单独补规格：md_write(kind=item_spec, action=create,
   payload={itemId, specName(必填), specThickness/Width/Length, gsm?, ...}, confirm=true)
   ——规格编码后端自动生成；面积/克重等历史字段页面已无维护入口，仅透传
```

### 新建分类 / 单位 / 车间 / 工作站

| 对象 | payload 关键字段 | 说明 |
|---|---|---|
| item_type | itemTypeName 必填、itemTypePrefix 编码前缀、parentTypeId、orderNum、enableFlag 必填 | 编码系统生成；前缀仅字母数字（`^[A-Za-z0-9]+$`）；删除单 ID |
| unit_measure | measureCode(≤64) 唯一、measureName(≤100)、primaryFlag 归属主单位必选、primaryId、changeRate 必填>0 | 被引用后编码禁改 |
| workshop | workshopCode(≤64)/workshopName(≤100) 双唯一、area、charge(≤32)、enableFlag | 支持编码自动生成；新建自动生成条码 |
| workstation | workstationCode/Name 双唯一、workshopId 必选、enableFlag；人员子表（工作站/岗位/数量必填）、工装子表（工作站/工装类型/数量必填） | 线边库缺省自动回退虚拟库 |

## 3.3 更改

| 场景 | 动作 | 前置条件 |
|---|---|---|
| 改物料档案 | `md_write(kind=item, update, payload 含 itemId)` | 动态非空更新；价格字段需价格权限 |
| 物料启停 | 走完整编辑 `md_write(kind=item, update, payload 含 itemId+enableFlag)`（`toggle_enable` 已下线，启停须过关联校验） |
| 改规格/分类/单位/车间/工作站 | 对应 kind 的 `update` | 单位被引用后编码禁改 |
| 删除 | 各 kind `delete`（item_type 单 ID，其余批量） | 引用校验，被拒时解释 |

## 3.4 规格解析与重量计算（前后端同口径，specCalc）

- 规格文本四段：`厚mm*宽mm*长m*克重g/m²`，`*` 分隔；**单位即角色**——
  g/m²=克重、m=长、mm 按序=厚/宽（仅一段 mm 时该段=宽，厚度省略）、无单位数值归厚。
- 合法定义：宽/长/克重均>0；不合法的规格文本不参与面积/重量计算。
- 重量kg＝宽(mm)×长(m)×克重÷1000（不取整）；采购申请/订单规格拼名同此四段格式。
- 拆分拼回时厚/宽互补 0 占位（如 `0mm*2380mm*2.12m`）。

## 3.5 异常处理

| 异常 | 处理 |
|---|---|
| 编码已存在 | next_code 重取（空缺回填时弹选择：复用空缺或最新递增号）或换前缀 |
| 删除被拒（有引用） | 列出引用来源提示用户，先处理业务数据 |
| 分类下建物料无编码 | 分类必须先配 itemTypePrefix（仅字母数字） |
| 规格解析失败（宽/长/克重非全>0） | 提示按四段格式重填规格文本，面积/重量相关计算暂不可用 |
