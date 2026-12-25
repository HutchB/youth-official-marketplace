/**
 * 宿主 Agent 的操作流（画布可视化的唯一数据源）
 *
 * 为什么需要这一层：宿主里的智能体是通过 MCP 直接写后端数据的——`add_node` 发一次
 * PATCH，后端改库，画布前端下次轮询才发现多了一个节点。整条链路里从来没有产生过
 * **屏幕坐标**，也没有「点击」这个动作，所以页面上当然看不到光标跟随。这不是渲染
 * 缺陷，是数据缺失：没有事件流，任何一个前端都只能猜。
 *
 * 这里补的就是那一段：每次 `tools/call` 落一条活动事件（start → settle），带上画布、
 * 节点和标题。页面内的 overlay（agent-overlay-script.ts）拿节点 id 去 DOM 里找到真实的
 * 屏幕矩形再驱动光标——坐标永远来自 `getBoundingClientRect()`，不是这里算出来的。
 *
 * 事件按进程内存保存，不落盘：它是实时反馈，不是审计日志。重启后重连拿到的积压是新的。
 */
export type AgentActivityPhase = "start" | "settle";

export interface AgentActivityEvent {
  /** 单调递增，页面断线重连时用来丢弃重复投递。 */
  id: number;
  at: number;
  tool: string;
  phase: AgentActivityPhase;
  canvasId?: string;
  nodeId?: string;
  title?: string;
  /** 只有 settle 才有：这次工具调用是成功还是失败。 */
  ok?: boolean;
  error?: string;
}

export interface ActivityTarget {
  canvasId?: string;
  nodeId?: string;
  title?: string;
}

/**
 * 页面里的指令。与活动事件走同一条 SSE，但语义不同：
 * 活动是「刚才发生了什么」（只用于反馈），指令是「你现在做这件事」（会改页面状态）。
 */
export type CanvasPageCommand =
  | { type: "focus"; canvasId?: string; nodeId?: string; label?: string }
  | { type: "control"; mode: "takeover" | "resume" | "stop" }
  | { type: "policy"; controlTab?: boolean; controlExternal?: boolean }
  | { type: "fit"; canvasId?: string }
  | { type: "toast"; text: string; tone?: "info" | "warn" }
  | { type: "snapshot"; label?: string }
  | {
      type: "wait";
      selector?: string;
      text?: string;
      ref?: string;
      state?: "visible" | "hidden" | "enabled" | "disabled";
      timeoutMs?: number;
    }
  | { type: "scroll"; dx?: number; dy?: number; toRef?: string; toNodeId?: string }
  | {
      type: "keyboard";
      mode: "press" | "type";
      key?: string;
      text?: string;
      ref?: string;
      selector?: string;
    }
  | {
      type: "click";
      /** CSS 选择器、快照 ref、可见文字、或页面坐标（按顺序尝试）。 */
      selector?: string;
      ref?: string;
      text?: string;
      x?: number;
      y?: number;
      label?: string;
      canvasId?: string;
    };

export interface CanvasCommandFrame {
  type: "command";
  id: number;
  at: number;
  command: CanvasPageCommand;
}

/** 最近 24 条足够覆盖一次重连（EventSource 默认 1-3 秒重试），也不至于让晚打开的页面重放陈年操作。 */
const BUFFER_LIMIT = 24;

let sequence = 0;
let activeCalls = 0;
let lastActivityAt = 0;
const buffer: AgentActivityEvent[] = [];
const listeners = new Set<(event: AgentActivityEvent) => void>();
const commandListeners = new Set<(frame: CanvasCommandFrame) => void>();

function trimmed(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text.length > 0 ? text : undefined;
}

/**
 * 从工具参数里抽出「这次操作落在地图上的哪里」。
 *
 * 只做参数读取，不猜后端状态：拿不到就是拿不到，页面会退化成只有文字提示，
 * 而不是把光标画到一个假坐标上。
 */
export function activityTargetOf(args: any): ActivityTarget {
  const source = args && typeof args === "object" ? args : {};
  let nodeId = trimmed(source.node_id) ?? trimmed(source.to_node_id) ?? trimmed(source.from_node_id);

  if (!nodeId && Array.isArray(source.node_ids)) {
    const first = source.node_ids.map(trimmed).find(Boolean);
    if (first) nodeId = first;
  }

  // apply_operations / apply_workflow 把节点写在操作数组里：取第一条真正落在节点上的操作。
  if (!nodeId && Array.isArray(source.operations)) {
    const op = source.operations.find(
      (item: any) =>
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        (item.type === "create_node" || item.type === "patch_node" || item.type === "remove_node"),
    );
    nodeId = trimmed(op?.id);
  }

  return {
    canvasId: trimmed(source.canvas_id),
    nodeId,
    title: trimmed(source.title),
  };
}

/** 记一条活动。返回值就是投递出去的那条事件，便于调用方补字段。 */
export function publishAgentActivity(
  input: Omit<AgentActivityEvent, "id" | "at"> & Partial<Pick<AgentActivityEvent, "id" | "at">>,
): AgentActivityEvent {
  sequence += 1;
  const event: AgentActivityEvent = {
    id: sequence,
    at: Date.now(),
    tool: input.tool,
    phase: input.phase,
    ...(input.canvasId ? { canvasId: input.canvasId } : {}),
    ...(input.nodeId ? { nodeId: input.nodeId } : {}),
    ...(input.title ? { title: input.title } : {}),
    ...(input.phase === "settle" ? { ok: input.ok !== false } : {}),
    ...(input.error ? { error: input.error } : {}),
  };

  if (event.phase === "start") activeCalls += 1;
  else activeCalls = Math.max(0, activeCalls - 1);
  lastActivityAt = event.at;

  buffer.push(event);
  if (buffer.length > BUFFER_LIMIT) buffer.splice(0, buffer.length - BUFFER_LIMIT);

  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // 一个订阅者（某条 SSE 连接）写失败不能影响其它连接，更不能影响工具调用本身。
    }
  }
  return event;
}

/**
 * 一轮的汇总：「刚才这一轮，智能体在画布上做了什么」。
 *
 * 只统计一个时间窗内的 settle 帧：start 帧是同一件事的前半段，重复计会翻倍。
 * 按画布与工具聚合，节点 id 去重——界面要的是"改了几个节点"，不是事件条数。
 */
export interface ActivitySummary {
  since: number;
  total: number;
  ok: number;
  failed: number;
  byTool: Array<{ tool: string; count: number }>;
  canvases: Array<{ canvasId: string; nodes: number }>;
  nodes: Array<{ nodeId: string; title?: string; canvasId?: string; tool: string; at: number }>;
  lastAt: number | null;
}

export function activitySummary(sinceMs = 10 * 60 * 1000): ActivitySummary {
  const since = Date.now() - sinceMs;
  const settles = buffer.filter((event) => event.phase === "settle" && event.at >= since);

  const toolCounts = new Map<string, number>();
  const canvasNodes = new Map<string, Set<string>>();
  const nodes: ActivitySummary["nodes"] = [];
  const seen = new Set<string>();
  let ok = 0;
  let failed = 0;

  for (const event of settles) {
    toolCounts.set(event.tool, (toolCounts.get(event.tool) ?? 0) + 1);
    if (event.ok === false) failed += 1;
    else ok += 1;

    if (event.canvasId) {
      const set = canvasNodes.get(event.canvasId) ?? new Set<string>();
      if (event.nodeId) set.add(event.nodeId);
      canvasNodes.set(event.canvasId, set);
    }
    if (event.nodeId && !seen.has(event.nodeId)) {
      seen.add(event.nodeId);
      nodes.push({
        nodeId: event.nodeId,
        ...(event.title ? { title: event.title } : {}),
        ...(event.canvasId ? { canvasId: event.canvasId } : {}),
        tool: event.tool,
        at: event.at,
      });
    }
  }

  return {
    since,
    total: settles.length,
    ok,
    failed,
    byTool: [...toolCounts.entries()]
      .map(([tool, count]) => ({ tool, count }))
      .sort((a, b) => b.count - a.count),
    canvases: [...canvasNodes.entries()].map(([canvasId, set]) => ({ canvasId, nodes: set.size })),
    nodes: nodes.slice(-24),
    lastAt: settles.length > 0 ? settles[settles.length - 1].at : null,
  };
}

/**
 * 页面上「智能体是否正在操作」的权威状态。
 *
 * 页面切画布 / 刷新后本地 agentActive 会归零，但宿主对话可能正在跑工具（eval 一跑几十秒）。
 * 只看本地事件会让新页面显示「已接管画布 · 等待智能体操作」且不锁交互，用户还能自己点。
 * 所以由 shim 记录未结算的 start 与最近活动时间，页面加载/轮询时读它。
 */
export function agentIsActive(recentMs = 2500): boolean {
  return activeCalls > 0 || (lastActivityAt > 0 && Date.now() - lastActivityAt < recentMs);
}

export function agentActivityBacklog(): readonly AgentActivityEvent[] {
  return buffer.slice();
}

export function subscribeAgentActivity(listener: (event: AgentActivityEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 推一条页面指令。
 *
 * 不进活动积压：指令有时效（“把光标放到这个节点上”），页面晚 10 秒连上来再执行
 * 已经没意义，重放还会让光标莫名跳一下。只投给当前在线的页面。
 */
export function publishCanvasCommand(command: CanvasPageCommand): CanvasCommandFrame {
  sequence += 1;
  const frame: CanvasCommandFrame = { type: "command", id: sequence, at: Date.now(), command };
  for (const listener of commandListeners) {
    try {
      listener(frame);
    } catch {
      // 同活动广播：一条连接写失败不能影响别的连接
    }
  }
  return frame;
}

export function subscribeCanvasCommands(listener: (frame: CanvasCommandFrame) => void): () => void {
  commandListeners.add(listener);
  return () => {
    commandListeners.delete(listener);
  };
}

// --- 指令回执：页面执行完把结果带回给发起命令的工具 ---
const pendingCommandResults = new Map<
  number,
  { resolve: (result: any) => void; timer: ReturnType<typeof setTimeout> }
>();

/**
 * 发一条命令并等页面回执（快照、点击确认、等待条件都用它）。
 * 没有页面在听时立刻返回 no-viewer；超时返回 timeout——调用方据此决定是否重试。
 */
export function publishCanvasCommandAndWait(
  command: CanvasPageCommand,
  timeoutMs = 5000,
): Promise<{ ok: boolean; error?: string; result?: any }> {
  if (canvasPageViewerCount() === 0) {
    return Promise.resolve({ ok: false, error: "no-viewer" });
  }
  const frame = publishCanvasCommand(command);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingCommandResults.delete(frame.id);
      resolve({ ok: false, error: "timeout" });
    }, timeoutMs);
    pendingCommandResults.set(frame.id, {
      timer,
      resolve: (result) => resolve({ ok: true, result }),
    });
  });
}

/** 页面回传结果（POST /__canvas/agent/command-result 调用）。 */
export function resolveCanvasCommandResult(id: number, result: unknown): boolean {
  const pending = pendingCommandResults.get(id);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingCommandResults.delete(id);
  pending.resolve(result);
  return true;
}

/** 当前有多少个页面在听。没有页面时就不要声称已经“展示给用户”了。 */
export function canvasPageViewerCount(): number {
  return listeners.size;
}

/** 只给测试用：清空计数与积压，避免用例之间互相看见对方的事件。 */
export function resetAgentActivityHub(): void {
  sequence = 0;
  activeCalls = 0;
  lastActivityAt = 0;
  buffer.length = 0;
  listeners.clear();
  commandListeners.clear();
}
