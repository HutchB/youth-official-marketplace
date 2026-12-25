/**
 * 画布节点自动避让布局。
 *
 * 画布节点的高度随类型与比例变化（竖版图片 520、视频 720），固定行列步长
 * 必然让上下相邻节点重叠。这里用真实宽高做碰撞检测，在不覆盖显式坐标的前提下
 * 把冲突节点挪到最近的空位；编译工作流、新建、复制与布局守卫共用同一套规则。
 */
import { defaultNodeSize } from "./canvas-node-contract.ts";

export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DEFAULT_GAP = 24;

export function nodeRect(node: any) {
  const fallback = defaultNodeSize(node?.type, node?.metadata);
  const width = Number(node?.width);
  const height = Number(node?.height);
  return {
    x: Number.isFinite(Number(node?.position?.x)) ? Number(node.position.x) : 0,
    y: Number.isFinite(Number(node?.position?.y)) ? Number(node.position.y) : 0,
    width: Number.isFinite(width) && width > 0 ? width : fallback.width,
    height: Number.isFinite(height) && height > 0 ? height : fallback.height,
  };
}

export function rectsOverlap(a: CanvasRect, b: CanvasRect, gap = DEFAULT_GAP) {
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}

/**
 * 从 preferred 开始找第一个不与 occupied 冲突的位置。
 * 先在同一行向右找，再换到下一行；搜索步进取节点自身宽高加间距，
 * 因此不会为了避开 720 高的视频而多跳几行。最多扫描 40 行 × 4 列。
 */
export function findFreePosition(preferred: { x: number; y: number }, size: { width: number; height: number }, occupied: CanvasRect[], gap = DEFAULT_GAP) {
  const stepX = Math.max(120, Math.round(size.width + gap));
  const stepY = Math.max(120, Math.round(size.height + gap));
  const startX = Number.isFinite(preferred.x) ? preferred.x : 0;
  const startY = Number.isFinite(preferred.y) ? preferred.y : 0;
  // 先沿当前列向下找（竖向工作流应保持一列），整列都冲突时才向右换列。
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 40; row += 1) {
      const candidate = { x: startX + col * stepX, y: startY + row * stepY };
      const rect: CanvasRect = { ...candidate, ...size };
      if (!occupied.some((other) => rectsOverlap(rect, other, gap))) return candidate;
    }
  }
  return { x: startX, y: startY + 40 * stepY };
}

/** 给一批既有节点（含本次将保留的节点）整理出占用区。 */
export function occupiedRects(nodes: any[]) {
  return nodes.map((node) => nodeRect(node));
}

/** 在画布现有节点之外给新节点找一个空位（默认放在最右侧/最下方）。 */
export function nextFreePosition(nodes: any[], size: { width: number; height: number }, gap = DEFAULT_GAP) {
  const occupied = occupiedRects(nodes);
  if (occupied.length === 0) return { x: 0, y: 0 };
  const maxRight = Math.max(...occupied.map((rect) => rect.x + rect.width));
  const top = Math.min(...occupied.map((rect) => rect.y));
  return findFreePosition({ x: maxRight + gap * 2, y: top }, size, occupied, gap);
}

/**
 * 对整张画布做一次重叠整理：按原顺序保留先出现的节点，后面的冲突节点挪到附近空位。
 * 返回需要 patch 的节点坐标（无冲突时为空）。
 */
export function resolveOverlaps(nodes: any[]) {
  const occupied: CanvasRect[] = [];
  const moved: Array<{ id: string; position: { x: number; y: number } }> = [];
  for (const node of nodes) {
    const rect = nodeRect(node);
    if (occupied.some((other) => rectsOverlap(rect, other))) {
      const position = findFreePosition({ x: rect.x, y: rect.y }, { width: rect.width, height: rect.height }, occupied);
      const next = { ...rect, ...position };
      moved.push({ id: String(node.id), position });
      occupied.push(next);
    } else {
      occupied.push(rect);
    }
  }
  return moved;
}
