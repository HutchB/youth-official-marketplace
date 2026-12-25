---
name: mes-process
description: 工艺管理操作规范：工序、工艺路线、路线工序组成、工艺分类的查询与维护
version: 1.0.0
author: YouthClaw
tags: [工艺, 工序, 工艺路线, 排产]
agent: 通用
triggers:
  - "工艺"
  - "工序"
  - "工艺路线"
  - "新增工序"
  - "新建工艺路线"
  - "工艺分类"
  - "关键工序"
status: ACTIVE
permissions:
  mcp:
    server: ktg-mes
    tools:
      - route_query    # 工序/路线/组成/产品工艺/分类树查询
      - route_write    # 四类对象增删改
      - org_query      # 工作站（工序绑定）
      - bom_query      # 产品 BOM（路线启用校验关联）
      - item_query     # 产品档案
    access: [read, write]
  need_approval: false
  approval_note: 工艺路线影响排产与执行，写入前必须复述工序序列并确认（confirm=true 硬约束）
---

# 工艺管理操作规范

> 对应 mes-mcp 1.7.0（工具名与参数以服务端 tools/list 为准；核对命令 `python skill/check_skill.py`）。

## 一、通用写入安全规范（必须遵守）

1. **先查后写**：processId/routeId/routeTypeId 先 `route_query` 获取。
2. **复述确认**：路线变更影响排产/报工/质检触发，必须复述完整工序序列
   （序号→工序→关键/质检/入库标志）后确认。
3. **confirm 硬约束**：所有写入必须 `confirm=true`。
4. 启用路线（enableFlag=Y）有强校验，不满足时按校验提示补齐再启用。

## 二、查询规范

| 需求 | 工具与参数 |
|---|---|
| 工序列表 | `route_query(scope=process, process_name..., enable_flag)` |
| 工艺路线列表 | `route_query(scope=route, route_name/route_type_id...)` |
| 路线详情 | `route_query(scope=route_detail, route_id=…)` |
| 路线工序组成（按序号正排） | `route_query(scope=route_process, route_id=…)` |
| 产品工艺组成（产品→路线→工序） | `route_query(scope=product_process, product_id, bom_manage_id?, workorder_id?)` |
| 工艺分类树 | `route_query(scope=route_type, tree=true)` |

组成行关键字段：orderNum 序号、keyFlag 关键工序（全路线唯一）、isCheck 是否质检、
inboundFlag 完工触发产出入库、specSplitFlag 规格分化起始工序（每路线仅一道）、
linkType 与下道工序关系、defaultPreTime/defaultSufTime。

## 三、录入规范

### 新建工序

```
md 主数据先备好工作站（org_query 查可绑定工作站）
route_write(kind=process, action=create, payload={
  processCode/processName（双唯一）, processTypeId 工序大类,
  resourceType 资源类型(人/机/人和机), attention 工艺要求,
  enableFlag, workstationIds 绑定工作站
}, confirm=true)
```

### 新建工艺路线（标准链）

```
① route_query(scope=route_type, tree=true) 选分类 → routeTypeId
② route_write(kind=route, action=create, payload={
     routeCode（唯一）, routeName, routeTypeId, routeDesc,
     enableFlag: 'N' 先建草稿停用,
     processList: [{processId, orderNum, keyFlag?, isCheck?, inboundFlag?, specSplitFlag?, linkType?}]
   }, confirm=true)
③ 逐道核对工序序列，补组成：route_write(kind=route_process, action=create,
     payload={routeId, processId, orderNum, ...}, confirm=true)
④ 启用前自检（后端强校验）：必须有组成工序、必须存在关键工序(keyFlag=Y)、
   路线下每个产品必须已配置工序 BOM 消耗（bom_query 核对）
⑤ route_write(kind=route, action=update, payload={routeId, enableFlag: 'Y'}, confirm=true)
```

### 新建工艺分类

```
route_write(kind=route_type, action=create, payload={
  typeCode 必填(≤64), typeName 必填(≤255), parentTypeId(空则根), orderNum, enableFlag
}, confirm=true)   ← 同父下编码/名称唯一
```

## 四、更改规范

| 场景 | 动作 | 前置条件/校验 |
|---|---|---|
| 改工序 | `route_write(kind=process, update)` | code+name 双唯一 |
| 改路线/启用 | `route_write(kind=route, update)` | 启用强校验（组成/关键工序/产品 BOM 消耗） |
| 调整工序顺序 | 改组成的 `orderNum`（`kind=route_process, update`） | 同路线序号唯一，无独立排序接口 |
| 换关键/质检/入库标志 | `kind=route_process, update` 改 keyFlag/isCheck/inboundFlag | keyFlag 全路线唯一；specSplitFlag 每路线仅一道 |
| 删除 | 各 kind `delete`（route_type 单 ID） | 分类被路线引用或有子分类拒绝 |

## 五、异常处理

| 异常 | 处理 |
|---|---|
| 启用被拒"缺少关键工序" | 组成中指定一道 keyFlag=Y |
| 启用被拒"产品未配置工序 BOM 消耗" | 先到 BOM 维护工序分配（bom 相关页面），再启用 |
| 组成添加被拒"工序重复/序号唯一" | route_process 查现有组成，换序号或确认是否重复添加 |
| 删除工序被拒 | 工序被路线组成引用，先清理引用 |
