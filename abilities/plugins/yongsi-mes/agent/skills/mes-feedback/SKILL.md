---
name: mes-feedback
description: 生产报工全流程操作规范：生产/协助/其他辅助(AUX)/包装辅助(PACK)报工录入、提交审核、执行过账与工时统计
version: 4.1.0
author: YouthClaw
tags: [报工, 工时, 生产, 任务, 辅助报工]
agent: 通用
triggers:
  - "报工"
  - "完成了xx件"
  - "工单xxx报工"
  - "合格x件不合格x件"
  - "工时"
  - "辅助报工"
  - "包装报工"
  - "开工"
  - "完工"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - task_query          # 任务定位/工序进度
      - task_write          # 开工/完工/辅助完工撤回（报工前置与收口）
      - feedback_query      # 报工记录/工时查询
      - feedback_write      # 报工单全流程写入（含撤回/工时调整）
      - get_task_feedback   # 任务报工汇总
      - trace_workorder     # 工单全链路
      - org_query           # 工作站查询
    access: [read, write]
  need_approval: false
  approval_note: 每次写入前必须向用户复述报工数量并确认（confirm=true 硬约束）
---

# 报工管理操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

## 一、通用写入安全规范（必须遵守）

1. **先查后写**：taskId 必来自 `task_query`；报工数量禁止编造，以用户口述为准。
2. **复述确认**：报工直接驱动任务/工单产量与库存过账，必须复述
   工单/工序/报工数/合格数/不合格数后确认。
3. **confirm 硬约束**：所有写入必须 `confirm=true`。
4. **数量校验**：生产(UNI)/协助(ASSIST)报工须 合格+不合格=报工数量，且不超过任务剩余计划量
   （超出先向用户澄清）；**其他辅助(AUX)免数量校验**（不计产量）。

## 二、报工类型（mes_feedback_type，2026-11 重构）

| 类型 | 场景与规则 |
|---|---|
| UNI 生产报工 | 正常工序任务，计产量/工时，走完整保存→审核→执行链路 |
| ASSIST 协助报工 | 跨工序协助，计产量/工时（页面切"协助"自动清零数量与机器工时后重录） |
| AUX 其他辅助 | 辅助工序任务默认类型：仅记**人员工时**，不计产量/机器工时；**可免任务**（免任务时必选工作站）；执行时按任务 isAuxProcess 免数量校验，不生成产品产出与进度；工时计入**辅助工时列**；关联任务时走正常保存/审核/执行路径 |
| PACK 包装辅助 | 包装报工：**工作令必填**；工时计入**包装工时列** |
| OTHER 其他报工 | **已停用**——存量单据保留可查，新报工禁用；无工作令的零工走 AUX 免任务 |

工时统计口径：班组人员工时＝生产(UNI)+协助(ASSIST)；包装工时＝PACK；其他工时＝有工作令的 AUX；
无工作令 AUX 按班组单列"无工作令辅助工时"；机器工时按**报工单头 worker_count 摊薄**归入报工人班组。

## 三、查询规范

| 需求 | 工具与参数 |
|---|---|
| 找任务（报工定位） | `task_query(scope=list, workorder_code=..., process_name=...)` |
| 工序级进度 | `task_query(scope=progress, workorder_id=…)` |
| 报工记录列表/详情 | `feedback_query(scope=list/detail, feedback_type=UNI/ASSIST/AUX/PACK, ...)` |
| 某任务报工汇总 | `get_task_feedback(task_code)` |
| 工时明细/按人汇总/按工单汇总 | `feedback_query(scope=hour_detail/hour_stat/hour_order_stat, begin/end_time)` |
| 工时明细小计 | `feedback_query(scope=hour_detail_totals, …同 hour_detail 过滤)` → 笔数/参与人数/人员/机器工时合计 |
| 工作令×班组交叉表 | `feedback_query(scope=hour_team_stat, production_order_code/item_name, begin/end_time)` → 一行一工作令，列=各班组人员/机器工时+包装(PACK)/其他(AUX)/无班组+合计；行尾合计与无工作令辅助工时行（auxNoOrderTeams/auxNoOrderTotal）；分页以工作令为单位 |
| 无工作令辅助报工下钻 | `feedback_query(scope=hour_detail, no_workorder=Y)` |
| 工单全链路 | `trace_workorder(workorder_code)` |

## 四、标准报工链路

```
① 定位任务：task_query(workorder_code=MOxxx, process_name=合片) → taskId、
   剩余量 = quantity − quantityProduced（辅助任务看 isAuxProcess=Y）
② 开工（首次）：task_write(action=start, task_id, confirm=true)
   （已开工跳过；不开工不允许报工）
③ 创建报工：feedback_write(action=create, payload={
     taskId, feedbackType: UNI生产/ASSIST协助/AUX其他辅助/PACK包装辅助,
     quantityFeedback 报工数量, quantityQualified 合格数, quantityUnquanlified 不良数,
     workDuration 工时, workerCount 人数, workers 报工人员明细(工时调整用),
     approveUsers 审核人(必选), approveMode AND/OR
   }, confirm=true)
   AUX 免任务时：不传 taskId，必传 workstationId；PACK 必关联工作令（工单）
④ 提交审核：feedback_write(action=submit, record_id, confirm=true)
⑤ 审核：approve（或签一人过/会签全员过）｜驳回：reject(record_id, reject_reason)
   （AUX 辅助报工审核通过后任务即可完工——辅助无产出/无领料/无线边库）
⑥ 执行过账：feedback_write(action=execute, record_id, confirm=true)
   ——生成物资消耗单+产品产出单、扣库存、更新任务与工单产量
   （AUX/PACK 不生成产出与进度，仅工时入账）
⑦ 工序收口：数量齐后 task_write(action=finish, task_id, yield_rate?, confirm=true)
   误完工撤回（仅辅助任务）：task_write(action=finish_withdraw, task_id, confirm=true)
   FINISHED→IN_PRODUCTION，清完工痕迹（正常任务完工不可撤回）
```

注意：审核人审核走 `feedback_write(approve/reject)` 或页面审核中心；
执行（⑥）是唯一动库存的步骤，必须单独确认。

## 五、数值约束（与页面表单同口径）

- 报工数量：0<数量≤99999（AUX 辅助工序/ASSIST 协助免数量）；不良数/报废数≥0。
- 机器工时：0~24 小时（精度1、步进0.5、默认12）；辅助(AUX)/协助(ASSIST)可跳过。
- 人员工时：至少 1 人且每人工时>0（0~9999，默认12）。
- 备注≤250字；报工时间必填。
- 快速报工提交置：合格 quantityQualified＝报工数量、不良/报废＝0——质检判定发生在
  入库/检验环节，报工环节不做质检判定（两类"合格"口径勿混淆）。
- 产量㎡（管理页）：0~999999 精度2——共用段＝米数×幅宽或直录，分化段＝张数×单张面积。
- 编辑锁定：view/audit 全只读；edit 仅 PREPARE/REJECTED 可改；审核调整模式仅放行工时区。

## 六、自然语言报工示例

用户："工单 MO202610200001 合片工序完成 10 件，合格 10 件"

```
① task_query(workorder_code=MO202610200001, process_name=合片) → taskId、计划/已产
② 复述：工单 MO...001 合片，本次报工 10、合格 10、不合格 0，是否确认？
③ 未开工则 task_write(start) → feedback_write(create, payload, confirm=true)
④ 按用户要求决定是否继续 submit（草稿留存）或直接 submit 送审
⑤ 输出：任务进度 已产/计划、剩余量
```

用户："今天张三在包装岗位干了 6 小时"（无具体产量 → PACK 包装辅助，需工作令）

```
① 确认工作令（工单号）与人数/工时
② feedback_write(create, payload={feedbackType: PACK, workorderId/工作令, workDuration 6,
   workerCount 1, workers:[...]}, confirm=true)
```

## 七、更改规范

| 场景 | 动作 | 前置条件 |
|---|---|---|
| 改报工内容 | `feedback_write(update, payload 含 recordId)` | 草稿/驳回状态 |
| 撤回送审 | `feedback_write(withdraw, record_id)` | APPROVING→草稿 |
| 工时调整（人员明细整体替换） | `feedback_write(workhours, record_id, payload.workers)` | 仅待审核可调 |
| 驳回重报 | reject 后 update 再 submit | 审核人操作 |
| 删除 | `feedback_write(delete, record_ids)` | 仅草稿/已驳回 |
| 辅助完工撤回 | `task_write(finish_withdraw, task_id)` | 仅辅助任务 FINISHED |

## 八、异常处理

| 异常 | 处理 |
|---|---|
| 任务未开工 | 先 task_write(start)，再报工 |
| 报工数超剩余计划量 | 提示"报工 {N} 超过剩余 {M}"，向用户澄清（超产需线下确认；AUX 免校验不适用） |
| execute 失败 | 查 feedback_query(scope=detail) 状态与错误信息，常见为库存不足（消耗单扣料失败） |
| 工时统计对不上 | hour_detail 逐笔核对，注意仅统计已完成报工单；机器工时按单头 worker_count 摊薄 |
| finish_withdraw 被拒"仅辅助任务" | 正常任务完工有清线扣减不可回冲，解释后维持 |
| 传 OTHER 类型被拒 | OTHER 已停用；无工作令零工改用 AUX 免任务+工作站 |
