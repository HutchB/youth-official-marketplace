/**
 * 画布 operations 请求的坐标清洗。
 *
 * 画布前端做本地差量保存时，偶发把节点的 position 写成 `{}` 或只剩单轴
 * （例如 `"position.y": null`）。后端照单接收后节点坐标变成 NaN，整张画布
 * 只剩被聚焦的那个节点可见。这里在 shim 转发前把非法的 position 写入丢弃，
 * 让后端保留已有合法坐标；合法的拖拽/新建坐标原样放行。
 */

import { defaultNodeSize } from "./canvas-node-contract.ts";

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidPosition(value: unknown): boolean {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    isFiniteNumber((value as { x?: unknown }).x) &&
    isFiniteNumber((value as { y?: unknown }).y)
  );
}

export function sanitizeCanvasOperationsBody(body: any): { body: any; changed: number } {
  if (!body || typeof body !== "object" || !Array.isArray(body.operations)) return { body, changed: 0 };
  let changed = 0;
  const operations: any[] = [];
  for (const operation of body.operations) {
    if (!operation || typeof operation !== "object") {
      operations.push(operation);
      continue;
    }
    if (operation.type === "create_node" && operation.node && typeof operation.node === "object") {
      const node = operation.node;
      const fallbackSize = defaultNodeSize(node.type, node.metadata);
      const nextNode = { ...node };
      let touched = false;
      if (!isValidPosition(node.position)) {
        nextNode.position = { x: 0, y: 0 };
        touched = true;
      }
      if (!isFiniteNumber(node.width) || node.width <= 0) {
        nextNode.width = fallbackSize.width;
        touched = true;
      }
      if (!isFiniteNumber(node.height) || node.height <= 0) {
        nextNode.height = fallbackSize.height;
        touched = true;
      }
      if (touched) {
        operations.push({ ...operation, node: nextNode });
        changed += 1;
      } else {
        operations.push(operation);
      }
      continue;
    }
    if (operation.type !== "patch_node" || !operation.patch || typeof operation.patch !== "object") {
      operations.push(operation);
      continue;
    }

    const patch: Record<string, unknown> = { ...operation.patch };
    const before: Record<string, unknown> | null =
      operation.before && typeof operation.before === "object" ? { ...operation.before } : null;
    const dropped: string[] = [];

    if (Object.prototype.hasOwnProperty.call(patch, "position") && !isValidPosition(patch.position)) {
      delete patch.position;
      dropped.push("position");
    }
    if (Object.prototype.hasOwnProperty.call(patch, "width") && (!isFiniteNumber(patch.width) || patch.width <= 0)) {
      delete patch.width;
      dropped.push("width");
    }
    if (Object.prototype.hasOwnProperty.call(patch, "height") && (!isFiniteNumber(patch.height) || patch.height <= 0)) {
      delete patch.height;
      dropped.push("height");
    }
    for (const key of Object.keys(patch)) {
      if ((key === "position.x" || key === "position.y") && !isFiniteNumber(patch[key])) {
        delete patch[key];
        dropped.push(key);
      }
      if ((key === "width" || key === "height") && (!isFiniteNumber(patch[key]) || (patch[key] as number) <= 0)) {
        delete patch[key];
        dropped.push(key);
      }
    }
    if (dropped.length === 0) {
      operations.push(operation);
      continue;
    }
    changed += 1;
    if (before) for (const key of dropped) delete before[key];
    if (Object.keys(patch).length === 0) continue;
    operations.push({ ...operation, patch, ...(before ? { before } : {}) });
  }
  if (changed === 0) return { body, changed: 0 };
  return { body: { ...body, operations }, changed };
}
