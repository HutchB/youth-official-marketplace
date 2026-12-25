/**
 * 画布布局守卫：修复 position 缺失/非数值的节点。
 *
 * 画布前端/任务链路偶尔会把图片节点的 position 写成 `{}`（只剩 width/height）。
 * 这类节点在侧栏节点列表里存在，但画布渲染时坐标为 NaN，整张画布 fit 后缩到 5%、
 * 看起来空白——用户在团队/普通会话里就看不到实时创建的节点。
 * 这里每 2.5 秒检查最近更新的画布，只给非法坐标补合法 x/y（不改已有合法位置）。
 */
import { rawCanvasApi } from "../protocol/mcp-protocol-server.ts";
import { publishCanvasCommand } from "../agent/agent-activity-hub.ts";
import { defaultNodeSize } from "./canvas-node-contract.ts";
import { resolveOverlaps } from "./canvas-auto-layout.ts";

const LAYOUT_STEP_X = 520;
const LAYOUT_STEP_Y = 360;
const GUARD_INTERVAL_MS = 2500;
const lastRepairAt = new Map<string, number>();
const lastRevision = new Map<string, string>();
let running = false;

function validPos(pos: any): boolean {
  return Boolean(pos && typeof pos === "object" && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)));
}

function repairOperations(project: any): any[] {
  const nodes: any[] = Array.isArray(project?.nodes) ? project.nodes : [];
  const connections: any[] = Array.isArray(project?.connections) ? project.connections : [];
  if (nodes.length === 0) return [];
  const badPosition = nodes.filter((node) => !validPos(node?.position));
  const badSize = nodes.filter((node) => {
    const width = Number(node?.width);
    const height = Number(node?.height);
    return !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0;
  });
  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  for (const conn of connections) {
    const from = conn?.fromNodeId;
    const to = conn?.toNodeId;
    if (!from || !to) continue;
    if (!parents.has(to)) parents.set(to, []);
    parents.get(to)!.push(from);
    if (!children.has(from)) children.set(from, []);
    children.get(from)!.push(to);
  }

  const positions = new Map<string, { x: number; y: number }>();
  for (const node of nodes) if (validPos(node.position)) positions.set(node.id, { x: Number(node.position.x), y: Number(node.position.y) });

  // 先沿连接向上/向下找最近一个已有合法坐标的邻居，按列步长回推；同锚点节点错开一行。
  const anchorOf = (id: string, seen: Set<string>): { x: number; y: number } | null => {
    if (positions.has(id)) return positions.get(id)!;
    if (seen.has(id)) return null;
    seen.add(id);
    for (const parent of parents.get(id) ?? []) {
      const base = anchorOf(parent, seen);
      if (base) return { x: base.x + LAYOUT_STEP_X, y: base.y };
    }
    for (const child of children.get(id) ?? []) {
      const base = anchorOf(child, seen);
      if (base) return { x: base.x - LAYOUT_STEP_X, y: base.y };
    }
    return null;
  };

  const used = new Set<string>();
  for (const pos of positions.values()) used.add(`${pos.x}:${pos.y}`);
  let maxY = 0;
  for (const pos of positions.values()) maxY = Math.max(maxY, pos.y);
  let fallbackRow = Math.floor(maxY / LAYOUT_STEP_Y) + 1;
  const patches = new Map<string, Record<string, any>>();
  const addPatch = (id: string, patch: Record<string, any>) => {
    patches.set(id, { ...(patches.get(id) ?? {}), ...patch });
    positions.set(id, patch.position ?? positions.get(id)!);
  };

  for (const node of badPosition) {
    let pos = anchorOf(node.id, new Set<string>());
    if (pos) {
      while (used.has(`${pos.x}:${pos.y}`)) pos = { x: pos.x, y: pos.y + LAYOUT_STEP_Y };
    } else {
      let posFallback = { x: 0, y: fallbackRow * LAYOUT_STEP_Y };
      while (used.has(`${posFallback.x}:${posFallback.y}`)) {
        fallbackRow += 1;
        posFallback = { x: 0, y: fallbackRow * LAYOUT_STEP_Y };
      }
      fallbackRow += 1;
      pos = posFallback;
    }
    used.add(`${pos.x}:${pos.y}`);
    addPatch(node.id, { position: pos });
  }
  for (const node of badSize) {
    const size = defaultNodeSize(node?.type, node?.metadata);
    const patch: Record<string, any> = {};
    const width = Number(node?.width);
    const height = Number(node?.height);
    if (!Number.isFinite(width) || width <= 0) patch.width = size.width;
    if (!Number.isFinite(height) || height <= 0) patch.height = size.height;
    if (Object.keys(patch).length > 0) addPatch(node.id, patch);
  }
  // 坐标都合法但彼此重叠（固定 360 行距装不下 520/720 高的竖版节点）也要整理：
  // 先出现的节点保持不动，后面的冲突节点挪到最近空位。
  const effective = nodes.map((node) => {
    const patch = patches.get(node.id);
    return {
      ...node,
      ...(patch?.position ? { position: patch.position } : {}),
      ...(patch?.width !== undefined ? { width: patch.width } : {}),
      ...(patch?.height !== undefined ? { height: patch.height } : {}),
    };
  });
  for (const moved of resolveOverlaps(effective)) addPatch(moved.id, { position: moved.position });
  return [...patches.entries()].map(([id, patch]) => ({ type: "patch_node", id, patch }));
}

async function repairOnce(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const listed = await rawCanvasApi("GET", "/api/canvas-projects?page=1&pageSize=8");
    if (listed.status !== 200) return;
    const projects = Array.isArray(listed.body?.data?.projects) ? listed.body.data.projects : [];
    for (const summary of projects.slice(0, 5)) {
      const id = summary?.id;
      if (typeof id !== "string" || !id) continue;
      const summaryRevision = `${summary?.revision ?? ""}:${summary?.updatedAt ?? ""}`;
      if (lastRevision.get(id) === summaryRevision) continue;
      lastRevision.set(id, summaryRevision);
      const fetched = await rawCanvasApi("GET", `/api/canvas-projects/${encodeURIComponent(id)}`);
      if (fetched.status !== 200) continue;
      const project = fetched.body?.data?.project ?? fetched.body?.data;
      const operations = repairOperations(project);
      if (operations.length === 0) continue;
      const now = Date.now();
      if (now - (lastRepairAt.get(id) ?? 0) < 5000) continue;
      lastRepairAt.set(id, now);
      const revision = project?.revision;
      const patched = await rawCanvasApi("PATCH", `/api/canvas-projects/${encodeURIComponent(id)}/operations`, {
        operations,
        ...(revision !== undefined ? { baseRevision: revision } : {}),
        mutationId: `layout-guard-${now}-${Math.random().toString(36).slice(2, 10)}`,
      });
      if (patched.status >= 200 && patched.status < 300) {
        publishCanvasCommand({ type: "fit", canvasId: id });
      }
    }
  } catch {
    // 画布还没登录/后端未起：下一轮再试，不刷屏。
  } finally {
    running = false;
  }
}

export function startCanvasLayoutGuard(): void {
  const timer = setInterval(() => void repairOnce(), GUARD_INTERVAL_MS);
  timer.unref?.();
  void repairOnce();
}
