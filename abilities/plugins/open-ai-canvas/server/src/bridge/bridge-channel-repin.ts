/**
 * 渠道地址自愈：把指向死端口（或别的 origin）的自家渠道改回稳定 origin。
 *
 * 只做 IO 与单次语义，判定规则全在 bridge-channel-pin.ts。
 * 匹配只认自家渠道名前缀，别人的渠道一个字都不动。
 */
import { channelsToRepin, desiredChannelBaseUrl, repinPayload, type BridgeChannelRow } from "./bridge-channel-pin.ts";
import { rawCanvasApi } from "../protocol/mcp-protocol-server.ts";

let repaired = false;

/**
 * 单次尝试：没有需要修的、或已成功改写过，就置位不再跑；
 * 未登录/网络失败不置位，留待下一次状态轮询重试。
 * 返回是否真的改写了一条渠道。
 */
export async function reconcileBridgeChannelOrigin(pinOrigin: string): Promise<boolean> {
	if (repaired || !pinOrigin) return false;
	const listed = await rawCanvasApi("GET", "/api/admin/channels?page=1&limit=100").catch(() => null);
	if (!listed || listed.status !== 200) return false;

	const rows: BridgeChannelRow[] = listed.body?.data?.channels ?? [];
	const stale = channelsToRepin(rows, pinOrigin);
	if (stale.length === 0) {
		repaired = true;
		return false;
	}

	let changed = false;
	for (const row of stale) {
		const patched = await rawCanvasApi("PATCH", `/api/admin/channels/${row.id}`, repinPayload(row, pinOrigin)).catch(
			() => null,
		);
		if (patched?.status === 200) {
			changed = true;
			console.log(`[open-ai-canvas] repinned ${row.name} to ${desiredChannelBaseUrl(pinOrigin)}`);
		}
	}
	if (changed) repaired = true;
	return changed;
}
