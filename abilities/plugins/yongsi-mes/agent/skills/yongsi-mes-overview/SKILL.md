---
name: yongsi-mes-overview
description: "涌思&城资MES（KTG-MES）操作总览与写入纪律。任何要查询或操作 MES 数据的任务（库存、工单、采购、销售、质量、设备、主数据、排班、审批、消息）都先加载本 skill：它给出 72 个 mes_* 工具的业务域地图、中文问法到工具的速查、以及「先查后写 → 复述 → confirm=true」的硬约束；具体域的流程再加载对应 skill（yongsi-mes-production / yongsi-mes-warehouse / yongsi-mes-purchase / yongsi-mes-sales / yongsi-mes-quality / yongsi-mes-master-data）。"
---

# 涌思&城资MES 操作总览

你通过 `mes_*` 工具操作一套 KTG-MES 制造执行系统。工具分查询（只读）与写入两类，
**写工具必须传 `confirm=true`，缺省时服务端直接拒绝**，拒绝文案会提示你先复述再确认。

## 三条铁律

1. **先查后写**：工单 / 物料 / 单据 / 任务的 ID 必须来自查询结果，禁止编造。查询类工具的
   `code` 参数多为精确匹配、`name` 多为模糊匹配，精确值先 list 再取。
2. **复述再确认**：写入前用用户语言复述「对哪个对象、改哪些字段、多少数量、会牵动什么」，
   用户明确同意后才传 `confirm=true`。用户说「先别动」「看看就行」时只做查询。
3. **按钮级权限**：服务端按当前账号的按钮权限校验，无权限会被拒绝。这不是故障，
   不要绕路；告诉用户需要哪个权限，或换有权限的账号在工作台重新登录。

## 查询分页与结果大小

- 列表 / 明细查询默认 `page_size=10`；需要更多行时用 `page_num` 翻页，单页建议 10–50 行，并按返回的
  `total` / `has_more` 判断是否继续。**不要一次传 `page_size=500` 拉全量**：单行数据偏大时一页就会超过
  工具结果的 32KB 内联预算，模型只会看到截断后的头尾，还会浪费上下文。
- 要总数、合计或分组统计时用汇总口径（如 `scope=summary`、`*_statistics`、`scope=range` 聚合），不要先拉明细再心算。
- 结果超过 32KB 时宿主会把完整 JSON 落盘并在工具结果里给出文件路径，界面结果卡片仍可预览完整数据；
  模型侧需要明细时应改用更小的分页或翻页，而不是依赖截断文本。

## 业务域 → 工具速查

| 用户会这样说 | 用什么 |
| --- | --- |
| 库存还有多少 / 查库存 / 库存合计 | `mes_query_stock`（汇总加 `scope=summary`） |
| 出入库明细 / 库存流水 / 入出统计 | `mes_list_transaction` / `mes_transaction_statistics` |
| 库存日报 / 收发存汇总 | `mes_stock_daily_query` |
| 仓库 / 库区 / 库位 | `mes_list_storage`；增删改 `mes_storage_write` |
| 批次追溯 / 卷号 / SN 码 | `mes_list_batch(trace=forward/backward)` / `mes_list_roll` / `mes_list_sn` |
| 出入库单据（采购入库 / 领料 / 退料 / 产品入库 / 销售出库 …） | `mes_wm_doc_query(doctype, scope=list/detail/line)` |
| 盘点 / 库存预警 / 备料预告 | `mes_stocktaking_query` / `mes_list_stock_alarm` / `mes_prep_notice_query` |
| 工单列表 / 工单进度 / 缺料 / 全链路 | `mes_workorder_query(scope=list/with_tasks/shortage)` / `mes_trace_workorder` |
| 生产任务 / 报工 / 工时 | `mes_task_query` / `mes_feedback_query` / `mes_get_task_feedback` |
| 生产订单 / 订单全景 | `mes_production_order_query` / `mes_get_production_order_full` |
| 工序 / 工艺路线 / BOM | `mes_route_query` / `mes_bom_query` |
| 物料 / 规格 / 分类 / 单位 / 编码建议 | `mes_item_query` / `mes_list_unit_measure` |
| 供应商 / 客户 | `mes_partner_query` |
| 采购申请 / 需求池 / 采购订单 / 到货 | `mes_purchase_query(kind=requisition/demand/order)` / `mes_arrival_notice_query` |
| 销售订单 / 台账 / 回款 | `mes_sales_order_query(scope=list/ledger/payment/detail)` |
| 待检 / 检验单 | `mes_pending_query` / `mes_qc_doc_query` |
| 设备台账 / 点检保养 / 维修单 | `mes_dv_query` |
| 今天概况 / 有什么待办 | `mes_home_summary` |
| 我的消息 / 未读 | `mes_message_query` |
| 连上了吗 / 用哪个账号 | `mes_status` |

## 多步流程的推进方式

一条完整业务链（如 工单 → 排产 → 领料 → 报工 → 入库）按下面的节奏走：

1. 先用查询把**起点对象**找出来，并把它当前的**状态**讲给用户听（很多动作只对特定状态开放）。
2. 列出这条链接下来要经过的步骤，每步只做一件事；写步骤前复述。
3. 每一步写入后，**用查询核对**返回的单据编号 / 状态，再做下一步。上一步没核对就不要往下走。
4. 遇到拒绝（confirm、权限、状态不允许）：把原文讲给用户，给出可执行的下一步，不要重复撞同一次调用。

删除类动作只对草稿 / 已驳回等可逆状态可用，并且必须再次确认。

## 回答格式

先给结论（一句话），再给关键数据（对象编码、数量、状态、单据号），最后给下一步建议。
表格数据只挑用户关心的列，不要整段贴 JSON。
