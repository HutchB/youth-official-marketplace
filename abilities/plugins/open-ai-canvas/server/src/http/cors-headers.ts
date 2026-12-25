/**
 * 插件视图 ↔ 本机 shim 的跨源头。
 *
 * 插件工作区视图运行在宿主渲染进程（开发模式 `http://127.0.0.1:3020`，打包后
 * `file://`），而 shim 监听宿主分配的随机回环端口——两者不同源。渲染进程里的
 * 模型桥执行器（`/bridge/media/jobs`）与活动事件流（`/__canvas/agent/events`）
 * 都是直接 fetch / EventSource 访问 shim，因此必须由 shim 应答 CORS 预检并回
 * 允许头；否则浏览器会在每次轮询前挡掉请求，日志里每隔几秒刷一次 CORS 错误，
 * 界面也会因反复失败/重连而闪烁。
 *
 * 只放行本机回环、文件或宿主自定义 scheme 的 origin；外部网页 Origin 不会拿到
 * 任何 CORS 许可。纯函数便于单测直接覆盖。
 */

const LOOPBACK_ORIGIN = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i;
const LOCAL_SCHEME_ORIGIN = /^(?:file|app|vetta):\/\//i;

export function isAllowedPluginOrigin(origin: unknown): origin is string {
  if (typeof origin !== "string" || origin.length === 0) return false;
  // 打包后的 Electron 渲染进程从 file:// 加载，Chromium 发出的 Origin 可能是字符串 "null"。
  if (origin === "null") return true;
  return LOOPBACK_ORIGIN.test(origin) || LOCAL_SCHEME_ORIGIN.test(origin);
}

export function corsHeadersFor(origin: unknown): Record<string, string> | null {
  if (!isAllowedPluginOrigin(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

/** 渲染进程从 shim 直接访问的接口前缀（需要 CORS 与 OPTIONS 预检）。 */
export function isPluginServicePath(pathname: string): boolean {
  return pathname.startsWith("/bridge/") || pathname === "/__canvas" || pathname.startsWith("/__canvas/");
}
