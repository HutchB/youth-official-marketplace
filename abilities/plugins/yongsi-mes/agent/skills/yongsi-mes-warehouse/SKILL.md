---
name: yongsi-mes-warehouse
description: "涌思&城资MES 仓储域流程说明书：库存现有量 / 出入库明细与统计 / 库存日报 / 仓库库区库位 / 批次卷号 SN 追溯 / 九类出入库单据 / 盘点 / 库存预警 / 备料预告 / 其他出入库。用户要查库存、追批次、办出入库单、盘点、备料或维护货位时加载。"
---

# 仓储域

写入工具：`mes_storage_write` `mes_misc_doc_write` `mes_prep_notice_write`（confirm 硬约束）。
采购入库、生产领料 / 退料、产品入库、销售发货分别属于采购域与生产域 / 销售域的写工具。

## 查库存：先选对口径

| 口径 | 工具 |
| --- | --- |
| 现有量（与系统「库存现有量」页同口径） | `mes_query_stock`；按物料 + 规格汇总 `scope=summary`；按分类 `item_type_id` |
| 流水 / 明细 | `mes_list_transaction`（所有出入库动作执行时由库存核心逐笔生成） |
| 汇总统计 | `mes_transaction_statistics`（物料 [+ 规格][+ 卷号] + 时间范围） |
| 某日快照 / 收发存 | `mes_stock_daily_query`（期初 / 入 / 出 / 期末） |

库存明细行较宽：`query_stock` / `list_transaction` 一页 10 行约 6–9KB，50 行约 32–42KB，已贴近或超过
工具结果的 32KB 内联预算（`workorder_query` 50 行约 55KB）。查全量先用 `scope=summary` 或统计口径；
必须看明细时按 `page_size=10–30` 配合 `page_num` 翻页，不要一次拉 500 行。

## 单据查询

九类出入库单据统一走 `mes_wm_doc_query(doctype=…, scope=list | detail | line)`。
doctype 取采购入库 / 其他入库 / 其他出库 / 生产领料 / 生产退料 / 产品入库 / 销售出库 / 销售退货 / 库存调拨。

## 批次追溯

- `mes_list_batch(trace=forward)` 去向，`trace=backward` 来源。
- 卷材按卷管理：`mes_list_roll`；单件序列号：`mes_list_sn`（物料 + 规格 + 批次 + 生成日期聚合）。

## 其他出库 / 其他入库（杂发杂收）

`mes_misc_doc_write(doc_type=recpt | issue)`，头 + 行整单保存：

1. `mes_query_stock` 确认物料 / 规格 / 批次 / 卷号可用，复述出库行。
2. 保存：默认免审批 `approveFlag=N` + `status=APPROVED` 直达待执行；需审批传 `approveFlag=Y` + `status=APPROVING` + `approveUsers`。
3. 执行：`action=execute`（其他出库可 `approve_and_execute` 一步到位）。
4. 误提交用 `recall` 撤回草稿；`mes_list_transaction` 核对过账。

## 货位维护

`mes_list_storage(level=warehouse | location | area)` 先查层级与 ID，再 `mes_storage_write(kind=…, action=create | update | delete)`。

## 备料工作台

`mes_prep_notice_query` = 工单 BOM 需求 × 领料进度。仓库标记状态：`mes_prep_notice_write(action=mark)`，留痕。

## 回答库存问题的格式

物料编码 + 名称 + 规格 → 现有量（单位）→ 所在仓库 / 库位分布 → 若有预警或缺口，给建议动作。
