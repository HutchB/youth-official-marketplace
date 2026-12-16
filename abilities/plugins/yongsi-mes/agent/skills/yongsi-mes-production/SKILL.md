---
name: yongsi-mes-production
description: "涌思&城资MES 生产域流程说明书：生产工单 / 生产订单 / 工序任务 / 报工工时 / 生产领料与退料 / 产品入库 / 工艺路线。用户要下达、排产、推进、完工或追踪一张工单，报工，领料退料，产品入库，或维护工序与工艺路线时加载。"
---

# 生产域

写入工具：`mes_workorder_write` `mes_production_order_write` `mes_task_write` `mes_feedback_write`
`mes_issue_write` `mes_rt_issue_write` `mes_product_recpt_write` `mes_route_write`（全部 confirm 硬约束）。

## 工单主链路：下达 → 排产 → 领料 → 报工 → 完工 → 入库

| 步 | 做什么 | 工具与关键参数 |
| --- | --- | --- |
| 1 | 找工单 | `mes_workorder_query(scope=list, workorder_code=…)`；带工序进度用 `with_tasks` |
| 2 | 确认工单 | `mes_workorder_write(action=confirm, workorder_id)`：待确认 → CONFIRMED |
| 3 | 排产 | `mes_task_write`（自动排产 / 排产确认），生成工序任务；结构组子工单由系统自动生成，**不要手工拆分** |
| 4 | 领料 | `mes_issue_write`：预填 / 选料领料（`from_task_select` 预拣货：`lines=[{itemId, quantity, specId?}]`）→ 提交 → 审核 → 执行出库；退料走 `mes_rt_issue_write` |
| 5 | 报工 | `mes_feedback_write`：创建 / 提交 / 审核；会扣库存并更新任务与工单产量，**数量务必与用户核对** |
| 6 | 完工 | `mes_workorder_write(action=finish, workorder_id)` |
| 7 | 产品入库 | `mes_product_recpt_write`：提交 → 审核 → 执行入库 |

工单状态：`CONFIRMED` 待排产 / `SCHEDULED` 已排产 / `PRODUCING` 生产中 / `FINISHED` 已完工 /
`CANCELED` 已取消。`quantityReceipted` 是累计已入（入库驱动），`quantityProduced` 只是报工统计。

## 看进度的三条查询

- 工单全景：`mes_workorder_query(scope=full, workorder_id)` → 工单头 + 生产订单 + 任务进度 + 报工。
- 全链路追踪：`mes_trace_workorder(workorder_code)` → 创建 → 排产 → 报工 → 质检 → 入库。
- 某任务的报工：`mes_get_task_feedback(task_code)`。

## 缺料与采购衔接

`mes_workorder_query(scope=shortage, workorder_ids=…)` 给出物料级缺料汇总（应领 / 已领 / 缺口 / 在库 / 建议采购量）。
用户要「把缺料转采购」时：复述要转的行 → `mes_shortage_to_requisition(confirm=true, lines=[…])`（只取 ITEM 物料行）。

## 生产订单变更

`mes_production_order_write` 影响大：先用 `scope=sales_diff` 看差异，**复述差异**再改；
生成工单前先 `spec_check`，DISPOSE 路径先 `diff_dispose`。

## 卷号规则

入库 / 退料 / 发货行中物料 `rollFlag=Y` 时强制一行一卷：`rollCode` 必填、单内不重复、全局唯一
（`mes_list_roll` 查重），建议格式 物料编码-日期-流水。
