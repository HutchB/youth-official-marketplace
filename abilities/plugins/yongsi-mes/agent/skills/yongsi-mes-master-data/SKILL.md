---
name: yongsi-mes-master-data
description: "涌思&城资MES 主数据域流程说明书：物料 / 物料分类 / 规格 / 计量单位 / 车间 / 工作站 / 批次属性配置，以及往来单位（供应商 / 客户）、BOM 版本与工序工艺路线的维护。用户新增、修改、删除物料或规格，维护分类、单位、车间工作站，维护供应商客户档案或 BOM 时加载。"
---

# 主数据域

写入工具：`mes_md_write` `mes_partner_write` `mes_bom_write` `mes_route_write`（confirm 硬约束）。

## 新增物料的标准步骤

1. **取编码建议**：`mes_item_query(scope=next_code)`；确认分类 `itemTypeId` 与单位 `unitOfMeasure`（分类 / 单位先查：`mes_item_query(scope=分类)` / `mes_list_unit_measure`）。
2. **复述字段**：编码、名称、分类、物料/产品/备件（`itemOrProduct=ITEM | PRODUCT | SPARE`）、单位、规格、是否批次管理 `batchFlag`、是否卷号管理 `rollFlag`、安全库存（`safeStockFlag + minStock + maxStock`）、价格（需价格权限）。
3. **新增**：`mes_md_write(kind=item, action=create, payload)`。
4. **补规格**：`mes_md_write(kind=item_spec, action=create, payload={itemId, specName, 厚宽长, gsm, …})`，编码后端自动生成。
5. **回查**：`mes_item_query(scope=detail | 规格)`。

物料启停开关入口已下线：启停走完整编辑并受关联校验约束。

## 其它对象

| kind | 关键字段 | 约束 |
| --- | --- | --- |
| `item_type` | `itemTypeName` 必填 / `itemTypePrefix` / `parentTypeId` / `enableFlag` 必填 | 删除被引用或有子分类时拒绝 |
| `unit_measure` | `measureCode` 唯一 / `measureName` / `primaryFlag` / `changeRate` | 被物料引用后编码禁改 |
| `workshop` | `workshopCode / workshopName` 双唯一 / `area` / `charge` | — |
| `workstation` | `workstationCode / workshopName` 双唯一 / `workshopId` / 线边库三件套 | 未指定自动回退虚拟库 |
| `batch_config` | `itemId` + 各启用开关 | `update` 需带 `configId`（先 `item_query(scope=batch_config)`） |

删除类：`record_ids` 逗号分隔（`item_type` 用 `record_id`），**先查引用再删，删前再次确认**。

## 往来单位

`mes_partner_query(partner=vendor | client)` 查供应商 / 客户；`mes_partner_write(partner=…)` 增删改档案。

## BOM 与工艺

- BOM：`mes_bom_query(scope=版本列表 | 默认版本 | 子件明细 | 父项产品 | 完整树)`；`mes_bom_write` 维护版本与行。
- 工序 / 路线：`mes_route_query`（含工艺分类树）；`mes_route_write(kind=工序 | 路线 | 组成 | 分类)`。

## 回答格式

新增成功：编码 + 名称 + 规格 + 分类 + 单位；被拒绝：引用关系（谁在用它）+ 可执行建议（先改引用 / 停用而非删除）。
