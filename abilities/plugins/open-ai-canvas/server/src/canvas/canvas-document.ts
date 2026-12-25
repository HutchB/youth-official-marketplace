/**
 * 画布文档的形状适配。
 *
 * 单独一个文件的原因：这个函数的正确性只取决于「画布返回了什么形状」，与 MCP、会话、
 * 后端进程都无关。它一旦出错的表现是**读出 0 个节点**——不报错、不告警，工具照常返回
 * `{"nodes": []}`，于是 agent 以为画布是空的（真发生过：1.9.0 把节点放在 `data.project`
 * 上，而早期代码只找 `project.payload`）。独立出来才测得掉。
 */

export interface CanvasGraph {
  /** 画布项目本身：标题、revision、创建时间等非图字段在这里。 */
  project: any;
  /** 节点与连线所在的那一层：通常是 project 自身，旧版本是 project.payload。 */
  graph: any;
}

/**
 * 三种真实存在过的形状：
 *
 *   1. `{ code, data: { project: { nodes, connections, revision } } }` — 1.9.0 实际返回；
 *   2. `{ project: { payload: { nodes, connections } } }`            — 早期代码假设的；
 *   3. `{ nodes, connections, revision }`                            — 裸图，测试与旧端点用。
 *
 * 三者都按同一条规则解开：先穿过 `data.project` / `project`，再看有没有 `payload`。
 */
export function canvasGraphOf(parsed: any): CanvasGraph {
  const project = parsed?.data?.project ?? parsed?.project ?? parsed ?? {};
  const graph =
    project?.payload && typeof project.payload === "object" ? project.payload : project;
  return { project, graph };
}

/** 节点数组；拿不到时给空数组，调用方只需要「有没有东西」。 */
export function canvasNodesOf(parsed: any): any[] {
  const nodes = canvasGraphOf(parsed).graph?.nodes;
  return Array.isArray(nodes) ? nodes : [];
}

/** 连线数组。 */
export function canvasConnectionsOf(parsed: any): any[] {
  const connections = canvasGraphOf(parsed).graph?.connections;
  return Array.isArray(connections) ? connections : [];
}

/** 文档 revision：图那一层优先，其次项目层。 */
export function canvasRevisionOf(parsed: any): unknown {
  const { project, graph } = canvasGraphOf(parsed);
  return graph?.revision ?? project?.revision ?? null;
}
