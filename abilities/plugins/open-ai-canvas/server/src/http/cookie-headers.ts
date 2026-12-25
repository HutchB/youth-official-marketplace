/**
 * 把后端下发的会话 Cookie 改写成「能在 iframe 里生效」的形态。
 *
 * 场景：活动面板里的画布是一个 iframe，父页面是 `vetta-plugin://`。对浏览器而言
 * 这是**跨站**嵌入，于是 `SameSite=Lax` 的会话 Cookie 在 iframe 的后续请求里不会被带上：
 * 登录请求本身会成功、Set-Cookie 也收到了，但下一页又是未登录——用户看到的就是
 * 「系统浏览器能登录，插件侧登不上」。系统浏览器是顶层页面，Lax 正常，所以两边行为不同。
 *
 * 解法：shim 在转发 `/api/*` 响应时，把 `SameSite=Lax|Strict` 改成 `None` 并补上
 * `Secure`。`http://127.0.0.1` 被 Chromium 视为可信来源，允许接收 Secure Cookie，
 * 所以本地 http 场景同样成立。
 *
 * 只改 shim 自己的回环 origin，不影响画布自身部署（那条路径不经这里）。
 */
export function embeddableSetCookie(values: string[]): string[] {
	return values.map((value) => {
		let cookie = value.replace(/;\s*SameSite\s*=\s*(?:Lax|Strict)\b/gi, "; SameSite=None");
		if (!/;\s*SameSite\s*=/i.test(cookie)) cookie += "; SameSite=None";
		if (!/;\s*Secure\b/i.test(cookie)) cookie += "; Secure";
		return cookie;
	});
}

/** 只处理 `set-cookie`，其余响应头原样返回（含重复头）。 */
export function embeddableResponseHeaders(headers: Record<string, string | string[] | undefined>): Record<string, string | string[]> {
	const next: Record<string, string | string[]> = {};
	for (const [key, value] of Object.entries(headers)) {
		if (value === undefined) continue;
		if (key.toLowerCase() !== "set-cookie") {
			next[key] = value;
			continue;
		}
		next[key] = embeddableSetCookie(Array.isArray(value) ? value : [value]);
	}
	return next;
}
