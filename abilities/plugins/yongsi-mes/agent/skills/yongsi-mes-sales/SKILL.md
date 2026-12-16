---
name: yongsi-mes-sales
description: "涌思&城资MES 销售域流程说明书：销售订单全流程（创建 / 修改 / 确认 / 撤销 / 完成 / 发货登记 / 转出库 / 退货转单 / 生成生产订单 / 变更 / 缺口转采购 / 回款登记 / 应收维护）、销售台账、回款流水、月度汇总、销售退款单、销售看板。用户要开销售订单、发货、登记回款、处理退款或看销售看板时加载。"
---

# 销售域

写入工具：`mes_sales_order_write` `mes_refund_write`（confirm 硬约束）。

## 主链路：创建 → 确认 → 生成生产订单 → 发货

| 步 | 做什么 | 关键点 |
| --- | --- | --- |
| 1 | 创建订单 | `mes_sales_order_write(action=create)`：客户 / 产品 / 规格 / 数量 / 价格 |
| 2 | 确认 | `action=confirm`；撤销 `revoke`、完成 `finish`、修改 `update` |
| 3 | 生成生产订单 / 工作令 | `action=generate_production`；自产走生产域，外采看下行 `purchaseStage` |
| 4 | 发货登记 | `action=ship`；**销售出库必须由发货生成，不能手工新建出库单** |
| 5 | 回款 / 应收 | `payment_register` / `receivable_set` |

外采订单列表行看 `purchaseStage`（待下单 / 已下单 / 已到货 / 采购入库中 / 待发货）与 `purchaseArrived`
（=1 只能到货后调整）。到货后调整 `adjust_after_arrival`：改数量 / 换规格新增行（新规格全量重新采购）/ 取消未发行。

## 查询口径（`mes_sales_order_query`）

`scope=list | detail | ledger 销售台账 | payment 回款流水 | monthly 月度汇总 | ship_records | rt_records`。
关联销售订单、归档历史、差异对比走 `mes_production_order_query(scope=sales_options | archive_history | sales_diff)`。

## 退货与退款

- 销售退货转单：`mes_sales_order_write(action=rt)`，生成销售退货单。
- 退款记录查询 `mes_sales_refund_query`；退款单创建 / 确认 / 取消 `mes_refund_write`。

## 补货

外采订单有缺口时 `action` 走「缺口转采购申请（销售补货）」，生成的申请在采购域继续走审批下单。

## 看板

`mes_sales_board_query`：KPI 汇总 / 趋势 / 状态分布 / 热门商品 / 客户 TOP / 销售员业绩。

## 复述模板

「客户 X，产品 Y / 规格 Z，数量 N，单价 P，交期 D；确认后生成生产订单并发货至…」——涉及变更时把**改前 / 改后**并列。
