/**
 * 界面上的链接一律指向用户配置的那个地址。
 *
 * GitLab 的 `web_url` / `avatar_url` 是实例自己认为的地址——内网部署时它就是 `http://10.x.x.x:8080`，
 * 点了要么打不开、要么落到内网的门户上要求重新登录（实测提示 LDAP 认证超时）。所以所有从 API 拿到的
 * 绝对地址在显示前都把 origin 换成当前实例。
 */

function hostOnly(host: string): string {
    return host
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "")
        .replace(/:\d+$/, "");
}

/** 局域网 / 本机 / 无点号的主机名：换一台机器就打不开。 */
export function isPrivateHost(host: string): boolean {
    const name = hostOnly(host);
    if (name === "localhost" || name === "::1") return true;
    if (/^(?:10|127)\./.test(name)) return true;
    if (/^192\.168\./.test(name)) return true;
    if (/^172\.(?:1[6-9]|2\d|3[01])\./.test(name)) return true;
    if (!name.includes(".") && !name.includes(":")) return true;
    return false;
}

/** 裸 IP（可能恰好是公网地址，但仍然不是用户登录用的那个域名）。 */
export function isIpLiteral(host: string): boolean {
    return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostOnly(host));
}

/**
 * 在配置的实例里挑一个「能打开」的地址：域名优先，其次非局域网，最后才退回给定的那个。
 *
 * 实测情形：API 返回的 `web_url` 是 `http://120.24.36.236:8080`，点进去要求重新登录并报
 * LDAP 认证超时；用户真正登录的是 `git.example.com`。
 */
export function publicHost(host: string, instances: readonly string[] = []): string {
    const clean = (value: string) => value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    const candidates = [host, ...instances.map(clean)].filter(Boolean);
    const domain = candidates.find((value) => !isIpLiteral(value) && !isPrivateHost(value));
    return domain ?? candidates.find((value) => !isPrivateHost(value)) ?? candidates[0] ?? host;
}

/** `https://<host>`，去掉尾部斜杠。 */
export function webBase(host: string): string {
    const bare = host.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    return `https://${bare}`;
}

/**
 * 把一个 API 返回的绝对地址改写到 `host` 上；相对地址原样返回。
 * 路径与查询串保持不变——只有 origin 是实例自己乱写的。
 */
export function rewriteWebUrl(url: string | undefined | null, host: string): string | undefined {
    if (!url) return url ?? undefined;
    if (!/^https?:\/\//i.test(url)) return url;
    try {
        const parsed = new URL(url);
        return `${webBase(host)}${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
        return url;
    }
}
