---
name: mes-equipment
description: 设备管理规范：设备台账/类型、点检保养方案与项目库、点检保养看板与记录、维修单全流程；查询用 dv_query，受控写入用 dv_write
version: 2.0.0
author: YouthClaw
tags: [设备, 点检, 保养, 看板, 维修]
agent: 通用
triggers:
  - "设备"
  - "设备台账"
  - "设备类型"
  - "点检"
  - "保养"
  - "点检表"
  - "保养计划"
  - "点检看板"
  - "设备维修"
  - "报修"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - dv_query   # 设备台账/类型/方案/项目库/分类/点检保养记录与看板/维修单
      - dv_write   # 受控写入：台账/类型/方案/项目/分类/维修单/点检保养记录与打点
    access: [read, write]
  need_approval: true
  approval_note: 写操作必须 confirm=true 且账号具备对应按钮权限（mes:dv:*:add/edit/remove）
---

# 设备管理操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

> 查询统一走 `dv_query`，写入统一走 `dv_write`。
> 写工具在调用前会按当前账号 `/getInfo` 权限做按钮级门禁，无权限账号直接拒绝（后端 `@PreAuthorize` 仍是最终防线）。
> 所有写操作：先查后写 → 向用户复述单据内容 → 用户明确同意后 `confirm=true`。

## 一、查询（dv_query）

| 需求 | 工具与参数 |
|---|---|
| 设备台账列表 | `dv_query(scope=machinery_list, machinery_code?, machinery_name?, machinery_type_id?, status?)` |
| 设备台账详情 | `dv_query(scope=machinery_detail, machinery_id)` |
| 设备类型列表/详情 | `dv_query(scope=machinery_type_list, machinery_name?, enable_flag?)` / `dv_query(scope=machinery_type_detail, machinery_type_id)` |
| 点检/保养方案列表 | `dv_query(scope=plan_list, plan_type=CHECK/MAINTEN, plan_code?, plan_name?, category_id?, status?)` |
| 方案详情 | `dv_query(scope=plan_detail, plan_id)` |
| 方案项目/人员/设备 | `dv_query(scope=plan_subjects/plan_users/plan_machineries, plan_id)` |
| 点检分类树 | `dv_query(scope=category_tree, count_type=plan/subject)` — 角标按方案数/项目数 |
| 分类列表 / 项目库 | `dv_query(scope=category_list)` / `dv_query(scope=subject_list, subject_code?, subject_name?, category_id?, enable_flag?)` |
| 点检/保养记录列表 | `dv_query(scope=check_record_list, biz_type=check/maniten, plan_id?, machinery_id?, status?, start_date?, end_date?)` |
| 记录详情/明细行 | `dv_query(scope=record_detail/record_lines, biz_type=check/mainten, record_id)` |
| 看板矩阵（对齐纸质表） | `dv_query(scope=board, biz_type=check/mainten, plan_id, start_date, end_date, machinery_id?)` |
| 今日任务统计（应检/已检/逾期） | `dv_query(scope=task_stat, biz_type=check/mainten)` |
| 维修单列表/详情/内容行 | `dv_query(scope=repair_list, repair_code?, machinery_code?, status?, start_date?, end_date?)` / `repair_detail/repair_lines(repair_id)` |
| 维修单状态计数 / 按设备查 | `dv_query(scope=repair_count)` / `dv_query(scope=repair_by_machinery, machinery_code)` |

- `biz_type`：check=点检（/mes/dv/checkrecord），mainten=保养（/mes/dv/maintenrecord），仅记录/看板/统计类 scope 适用。
- 看板格子符号：√ 正常(Y) / × 异常(N) / - 未开机(SKIP) / ／ 休息(REST)。
- board 必填 plan_id + start_date/end_date（yyyy-MM-dd）；plan_id 来自 plan_list。

## 二、写入（dv_write，confirm=true）

`kind` 与可用 `action`：

| kind | 动作 | 关键 payload |
|---|---|---|
| machinery 设备台账 | create / update / delete | create 必填 machineryCode/machineryName/machineryTypeId；update 必填 machineryId；delete 传 record_ids |
| machinery_type 设备类型 | create / update / delete | create 必填 machineryTypeCode/machineryTypeName；update 必填 machineryTypeId |
| plan 点检保养方案 | create / update / delete | create 必填 planCode/planName/planType/startDate/endDate；update 必填 planId |
| plan_subject 方案项目 | create / update / delete / **add_row** | create 必填 planId+subjectName；add_row 方案内直接加项目（项目库不存在时自动建并挂方案）；update 必填 recordId |
| plan_user 方案人员 | create / update / delete | create 传 payload.userId（可配 plan_id）；update 必填 recordId |
| plan_machinery 方案设备 | create / update / delete | create 传 payload.machineryId（可配 plan_id）；update 必填 recordId |
| category 点检分类 | create / update / delete | create 必填 categoryName；update 必填 categoryId |
| subject 项目库 | create / update / delete | create 必填 subjectCode/subjectName；update 必填 subjectId |
| repair 维修单 | create / update / delete / **submit / finish / confirm / unconfirm / create_from_record** | create 必填 repairCode/repairName/machineryId/reportTime；finish 必填 repairResult；unconfirm 必填 confirmOpinion；create_from_record 必填 recordId+recordType=check/mainten |
| check_record 点检记录 | **save / mark_cell / confirm / delete** | save 传记录头 + `lines`；mark_cell 必填 plan_id/machinery_id/day/symbol + payload.subjectCode；confirm 必填 record_id+level=LEADER/DISPATCHER |
| mainten_record 保养记录 | **save / mark_cell / delete** | save 传记录头 + `maintenRecordLines`；mark_cell 同上 |

- `save`：传 `record_id` 或 `payload.recordId` 走修改（PUT /save），否则新增（POST /save），头+明细行一次事务保存。
- 维修单状态机：PREPARE 待确认 →(submit)→ 维修中 →(finish)→ 已完成 →(confirm)→ 已确认；unconfirm 退回维修中。仅 PREPARE 可删除。
- 打点符号：√=正常，×=异常，-=未开机，／=休息。
- 权限对应（任一满足）：台账/类型/方案/项目/分类/维修单/记录各自 `mes:dv:<模块>:add|edit|remove`；
  方案项目、人员、设备均挂 `mes:dv:checkplan`；记录打点与复核用 `edit`。

## 三、典型链路

```
用户："看下 11 月设备点检情况"
① dv_query(scope=category_tree) 选分类（可跳过）
② dv_query(scope=plan_list, category_id=…) 选方案 → plan_id
③ dv_query(scope=board, biz_type=check, plan_id, start_date=2026-11-01, end_date=2026-11-30)
④ 解读矩阵：异常格子（×）定位设备×日期，配合 task_stat 看今日逾期
```

```
用户："这台设备的点检发现异常，帮我报修"
① dv_query(scope=check_record_list, machinery_code=...) 找到异常记录 → record_id
② dv_write(kind=repair, action=create_from_record, payload={recordId, recordType:"check"}, confirm=true)
③ dv_query(scope=repair_list) 取 repair_id → dv_write(kind=repair, action=submit, repair_id, confirm=true)
```

## 四、异常处理

| 异常 | 处理 |
|---|---|
| board 缺 plan_id | 先 `dv_query(scope=plan_list)` 查方案，让用户选 |
| 记录/维修单 ID 不明 | 先列表查询，禁止编造 ID |
| 打点报方案/设备不存在 | 用 plan_list / machinery_list 核对 plan_id、machinery_id |
| 无权限被拒 | 说明需要 `mes:dv:*:add/edit/remove` 中对应按钮权限，请管理员在设备菜单下授权 |
| 点检与保养数据混了 | 确认 biz_type：check 点检 / mainten 保养 |
