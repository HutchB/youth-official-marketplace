/**
 * 本地桥接服务的 CORS 规则。
 *
 * 插件面板由宿主渲染进程（开发环境是 `http://127.0.0.1:<port>`，打包环境是
 * `file://`/`app://`/`vetta://`）直接请求 127.0.0.1 上的服务端口；没有
 * `Access-Control-Allow-Origin` 时浏览器会拦截 `/api/state`、`/api/tool` 和
 * `/api/events`（EventSource），面板只能显示“桥接服务没有起来 — Failed to fetch”。
 *
 * 只放行本机回环与宿主自身来源；外部网页即使知道端口也拿不到 ACAO，不能跨源读取
 * 本机评估数据。
 */

const LOOPBACK_ORIGIN = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i;
const HOST_ORIGIN = /^(?:file|app|vetta|vetta-plugin):\/\//i;

export function isAllowedServiceOrigin(origin: unknown): origin is string {
	if (typeof origin !== "string" || !origin) return false;
	if (origin === "null") return true;
	return LOOPBACK_ORIGIN.test(origin) || HOST_ORIGIN.test(origin);
}

export function serviceCorsHeaders(origin: unknown): Record<string, string> | null {
	if (!isAllowedServiceOrigin(origin)) return null;
	return {
		"Access-Control-Allow-Origin": origin,
		"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type, Authorization",
		"Access-Control-Max-Age": "600",
		Vary: "Origin",
	};
}