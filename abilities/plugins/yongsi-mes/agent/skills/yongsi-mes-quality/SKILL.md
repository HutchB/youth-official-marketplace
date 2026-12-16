---
name: yongsi-mes-quality
description: "涌思&城资MES 质量域流程说明书：待检任务、IQC / IPQC / OQC / RQC 检验单的创建与流转、结果录入，检测模板 / 检测项 / 常见缺陷等质检基础数据。用户要查待检、开检验单、录检验结果或维护检测项时加载。"
---

# 质量域

写入工具：`mes_qc_doc_write` `mes_qc_base_write`（confirm 硬约束）。

## 检验单流转

| 步 | 做什么 | 工具 |
| --- | --- | --- |
| 1 | 查待检 | `mes_pending_query`（类型中心待检列表 / 待检计数） |
| 2 | 创建并提交 | `mes_qc_doc_write(qc_type=iqc | ipqc | oqc | rqc, action=create / submit)` |
| 3 | 开始检验 | `action=start` |
| 4 | 完成并录入结果 | `action=complete` + 结果录入（检测项实测值、缺陷、判定） |
| 5 | 回查 | `mes_qc_doc_query(qc_type, scope=list | detail)` |

四类检验：IQC 来料、IPQC 过程、OQC 出货、RQC 退料。录入结果会影响后续入库 / 出货判定，
**判定与数量必须与用户逐项核对**。

## 质检基础数据

`mes_qc_base_query`：检测模板 / 检测项 / 常见缺陷；`mes_qc_base_write(kind=index | template | defect)` 增删改。
被检验单引用的检测项不要删除，改用停用或新增版本。

## 回答格式

待检：按类型分组给数量与最早到期；检验单：单号 + 类型 + 对象 + 当前状态 + 判定 + 关键实测值。
