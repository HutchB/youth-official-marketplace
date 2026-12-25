/**
 * 「浏览器里那张画布」的目标画布。
 *
 * 为什么要有这个文件：直接在会话里给 `http://127.0.0.1:47810/canvas/<id>`，每换一个画布
 * 就是**另一个 URL**，系统浏览器只能再开一个标签；用户点了五次，桌上就是五个标签。
 * 改成所有打开动作都指向同一个地址 `/__canvas/open`，目标画布由服务端记住——
 * 标签数量与用户点了多少次无关。
 *
 * 同时解决「链接打不开」：`/canvas/<id>` 由后端路由，后端还在准备/重启时它直接 502；
 * `/__canvas/open` 由 shim 自己回答，后端没起来也能给出进度页。
 */

/** 当前要展示的画布；null 表示「还没指定，先给画布首页」。 */
let target: string | null = null;

export function setOpenTarget(canvasId: unknown): void {
  if (typeof canvasId !== "string") return;
  const trimmed = canvasId.trim();
  // 画布 id 是 URL 路径段，放开任意字符等于把路径拼装权交给调用方。
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return;
  target = trimmed;
}

export function openTarget(): string | null {
  return target;
}

/** 目标画布已不存在（被删/换了账号）时清掉，避免外壳页反复切向一个 404 画布。 */
export function clearOpenTarget(): void {
  target = null;
}

export function canvasPathFor(canvasId: string | null): string {
  return canvasId ? `/canvas/${canvasId}` : "/";
}
