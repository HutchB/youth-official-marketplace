/**
 * 「Youth 渠道」地址的唯一规则，以及把旧地址纠正过来的判定。
 *
 * 为什么必须钉住：插件拿到的是宿主分配的**随机服务端口**
 * （plugin-service-provider-service 里 `http://127.0.0.1:${port}`）。把它当渠道 baseUrl
 * 写进去，插件或宿主重启后端口就变，画布把请求发到死端口，界面只显示「网络异常」——
 * 而模型列表还留在画布里，看着一切正常，极难归因。
 *
 * 本模块只放纯规则（无 IO、无宿主环境依赖），因此可以被单测直接覆盖；
 * 真正读写画布的 `reconcileBridgeChannelOrigin` 在 bridge-channel-repin.ts。
 */

/** 与 `src/features/canvas-workspace/channel-projection.ts` 的同名常量必须一致。 */
export const BRIDGE_CHANNEL_PREFIX = "youth-bridge-";

export interface BridgeChannelRow {
	id: string;
	name: string;
	baseUrl?: string;
	websiteId?: string;
	updatedAt?: string;
}

export function desiredChannelBaseUrl(pinOrigin: string): string {
	return `${String(pinOrigin).replace(/\/+$/, "")}/bridge/v1`;
}

/** 把请求体里的 baseUrl 换成稳定 origin，其余字段原样保留。 */
export function pinChannelOrigin<T extends Record<string, unknown>>(
	body: T,
	pinOrigin: string | undefined | null,
): T {
	if (!pinOrigin || !body || typeof body !== "object") return body;
	return { ...body, baseUrl: desiredChannelBaseUrl(pinOrigin) };
}

/** 从渠道列表里挑出自家渠道；名字前缀是唯一稳定标识（id 会随重建变化）。 */
export function pickBridgeChannels(rows: BridgeChannelRow[]): BridgeChannelRow[] {
	return rows.filter((row) => typeof row?.name === "string" && row.name.startsWith(BRIDGE_CHANNEL_PREFIX));
}

/** 需要改写的渠道：地址为空或与稳定 origin 不一致。 */
export function channelsToRepin(rows: BridgeChannelRow[], pinOrigin: string): BridgeChannelRow[] {
	const want = desiredChannelBaseUrl(pinOrigin);
	return pickBridgeChannels(rows).filter((row) => (row.baseUrl ?? "") !== want);
}

/**
 * 只取更新需要的字段。
 *
 * 两个必备项都不是可选的（画布实测）：
 *   · `websiteId`：渠道的 base_url 实际落在 `channel_websites` 行上，不传会把渠道
 *     重新绑到默认 website，或者直接 422；
 *   · `expectedUpdatedAt`：画布有编辑版本保护，缺失时回
 *     「Key 分组已被修改或缺少编辑版本」，自愈会默默失败。
 * 反过来，GET 回执里的 apiKey 是脱敏空串，绝不能写回去——那会清掉渠道密钥。
 */
export function repinPayload(row: BridgeChannelRow, pinOrigin: string): Record<string, unknown> {
	return {
		...(row.websiteId ? { websiteId: row.websiteId } : {}),
		...(row.updatedAt ? { expectedUpdatedAt: row.updatedAt } : {}),
		name: row.name,
		baseUrl: desiredChannelBaseUrl(pinOrigin),
		apiFormat: "openai",
		enabled: true,
	};
}
