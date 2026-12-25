/**
 * 桌面端的「功能开放」默认值。
 *
 * 画布把图片/视频工作台、前台模型目录、团队与电商都默认关掉（见
 * backend/internal/platform/feature_availability.go:DefaultFeatureAvailability）。
 * 在云端这是产品策略；在单用户桌面实例上，关掉的结果就是侧栏少掉四项，用户会认为
 * 「新功能没构建出来」。
 *
 * 所以本地实例在第一次读到「从未配置」（configured=false）时补一次默认值：只开本地
 * 用得上的三项（生图 / 视频 / 前台模型目录），团队与电商需要云端基础设施，保持画布
 * 默认关闭。写的是画布自己的 system setting，管理页随时可以改回去。
 *
 * 写入需要管理员身份：画布第一个注册用户就是管理员（auth.go:287），而桌面端只会有
 * 一个用户。不是管理员时 PATCH 回 403，这里静默跳过——不替用户降级成可用。
 */
import { rawCanvasApi } from "../protocol/mcp-protocol-server.ts";
import { seededFeatureRequest } from "./feature-defaults-body.ts";

type FeatureEnvelope = {
	data?: { features?: Record<string, unknown> & { configured?: boolean } };
};

let seeded = false;

/**
 * 只在「从未配置」时补写一次。返回补写后的 features（补写失败则返回 undefined，
 * 让调用方沿用刚读到的值）。每个进程只尝试一次：读失败不该变成每帧一次写请求。
 */
export async function seedLocalFeatureDefaults(
	features: Record<string, unknown> & { configured?: boolean },
): Promise<Record<string, unknown> | undefined> {
	if (seeded || features.configured === true) return undefined;
	seeded = true;

	const { status, body } = await rawCanvasApi("PATCH", "/api/admin/settings/features", seededFeatureRequest(features)).catch(
		() => ({
			status: 0,
			body: null as unknown,
		}),
	);
	const written = (body as FeatureEnvelope | null)?.data?.features;
	if (status !== 200 || !written) {
		console.warn(`[open-ai-canvas] feature defaults not seeded (status ${status})`);
		return undefined;
	}
	console.log("[open-ai-canvas] seeded local feature defaults: image/video workbench, frontend model catalog");
	return written;
}
