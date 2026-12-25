/**
 * 「回到面板」要回到哪个工作区。
 *
 * 宿主按工作区 cwd 记录活动面板（选中的标签卡、宽度、上栏情况），`openActivityTab` 不带 cwd 时
 * 落在「当前挂载的工作区」上。工作台是整页路由，站上去的时候没有挂载的会话工作区，这个回退
 * 就是空的——按钮按下去什么都不发生。所以要把最后一次真正在前台的会话目录记在这里，
 * 由 `ProjectPresenceHost` 维护，`openActivityTab` 用它补上目标。
 *
 * 只记非空值：翻到工作台页时 `useActiveConversation()` 会变成 `null`，那时清空记录等于把
 * 唯一能回去的坐标丢掉。
 */
let lastCwd: string | null = null;

export function rememberPanelCwd(cwd: string | null | undefined): void {
    if (typeof cwd === "string" && cwd.length > 0) lastCwd = cwd;
}

export function panelReturnCwd(): string | null {
    return lastCwd;
}

/** 测试用：把记录清回初始状态。 */
export function resetPanelCwd(): void {
    lastCwd = null;
}

const WORKSPACE_ROUTE = /\/workspace\/[^/]+\/[^/]+/;

/**
 * 当前是否站在插件的整页工作区路由上（`/workspace/<pluginId>/<viewId>`，兼容 hash 路由）。
 *
 * 活动面板只挂在会话页，整页路由上没有任何面板可渲染——这正是「回到面板」按下去没反应的原因。
 */
export function isWorkspaceRoute(): boolean {
    if (typeof window === "undefined" || !window.location) return false;
    return WORKSPACE_ROUTE.test(window.location.pathname) || WORKSPACE_ROUTE.test(window.location.hash);
}

/**
 * 从整页工作区退一步回到上一个页面（也就是挂载活动面板的会话页）。
 *
 * 插件没有任何导航 API，能用的只有同一个 renderer 的历史栈；调用前必须先写好面板状态，
 * 这样会话页挂载时读到的是刚写入的那一份。返回是否真的发起了回退。
 */
export function leaveWorkspaceView(): boolean {
    if (!isWorkspaceRoute()) return false;
    try {
        window.history.back();
        return true;
    } catch {
        return false;
    }
}
