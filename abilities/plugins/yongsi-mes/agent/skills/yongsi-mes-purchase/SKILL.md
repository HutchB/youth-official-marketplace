---
name: yongsi-mes-purchase
description: "涌思&城资MES 采购域流程说明书：采购申请 / 采购需求池 / 采购订单 / 采购到货 / 采购入库 / 供应商退货 / 采购看板。用户要提采购申请、审批后下单、登记到货、办采购入库、处理供应商退货或看采购看板时加载。"
---

# 采购域

写入工具：`mes_requisition_write` `mes_demand_write` `mes_purchase_order_write` `mes_arrival_write`
`mes_item_recpt_write` `mes_rt_vendor_write` `mes_shortage_to_requisition`（confirm 硬约束）。审批走 `mes_approval_write`。

## 主链路：申请 → 审批 → 下单 → 到货 → 入库

| 步 | 做什么 | 工具与关键参数 |
| --- | --- | --- |
| 1 | 创建申请 | `mes_requisition_write(action=create, payload)`：行纯文本化，`itemName` 必填，规格自由文本，`itemId/specId` 选传 |
| 2 | 提交送审 | `mes_requisition_write(action=submit)`；撤销 / 删除同工具 |
| 3 | 审批 | `mes_approval_write`（通过 / 驳回 / 催办） |
| 4 | 合并下单 | `mes_purchase_order_write`：订单创建即生效（待收货）；需求按关联折算同步已下单量 |
| 5 | 登记到货 | `mes_arrival_write(action=register)`：`lines=[{lineId, itemId 认领, specId 确认规格, quantity 实到·台账单位, qtyOrder? 折需求量}]`，卷号管理物资按卷 `rolls` 录入 |
| 6 | 生成入库单 | `mes_purchase_order_write(action=create_recpt)`，再 `mes_item_recpt_write`：创建 / 提交 / 审核 / 执行入库 |
| 7 | 完成收货 | `mes_purchase_order_write(action=finish_arrival)` |

到货是**认领确认**口径：仓库登记时认领台账物资 itemId 并确认实际规格 specId。

## 查询与核对

- `mes_purchase_query(kind=requisition | demand | order, scope=list | detail | 统计 | 下单辅助)`。
- 申请全链路：`kind=requisition, scope=detail, doc_id, full_flow=True`；按销售工作令查关联申请 `so_code=…`。
- 需求池履约：看 demand 行的 `orderCodes / orderDelivered / orderRecpted`。
- 销售变更差异：`kind=order, scope=sales_diff, doc_id=订单ID`。
- 看板：`mes_purchase_board_query`（KPI / 状态分布 / 金额趋势 / 部门 TOP / 供应商 TOP / 开票）。
- 到货记录：`mes_arrival_notice_query`。

## 订单变更四动作（`mes_purchase_order_write`）

- `change`：改单价 / 规格 / 订购数量 / 供应商；改数量按关联需求折算同步已下单量。
- `cancel`：需求按折算回退，来源申请无在途订单时回到已入池。
- `close`：整单关闭。
- `finish_arrival`：完成收货。

变更前先用 detail 复述当前值与新值。

## 供应商退货

`mes_rt_vendor_query`：退货单列表 / 详情 / 按采购订单可退库存批次 / 数量一致性复核；
`mes_rt_vendor_write`：建单 / 送审 / 执行 / 删除。

## 缺料转采购

来源必须是 `mes_workorder_query(scope=shortage)` 的 ITEM 物料行；复述后
`mes_shortage_to_requisition(confirm=true, lines=[…])` 生成**草稿**申请，再走上面的主链路。
