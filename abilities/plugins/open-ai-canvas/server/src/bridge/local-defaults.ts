/**
 * 桌面端首次使用要补的「画布默认值」。
 *
 * 画布面向多租户云端：注册要验证邮箱、生图/视频工作台默认关闭、协议插件默认不加载。
 * 单用户桌面实例沿用这些默认值，用户看到的就是「注册不了 / 侧栏少一半功能」——那不是
 * 功能没构建，是默认值属于另一种部署形态。
 *
 * 这里只在本机补两类默认值，都可以在画布管理页改回去：
 *   1. 功能开放：生图 / 视频 / 前台模型目录打开（团队与电商需要云端设施，保持关闭）；
 *   2. 注册：开启，并在没有邮件/短信通道时关掉「必须邮箱验证」。
 *
 * 两个动作都需要管理员身份（画布第一个注册用户即管理员，桌面端只有一个用户）；
 * 没有会话或不是管理员时静默跳过，下一次读取再试。
 */
import { rawCanvasApi } from "../protocol/mcp-protocol-server.ts";
import { SESSION_TOKEN } from "../canvas/canvas-session-store.ts";
import { seededFeatureRequest } from "./feature-defaults-body.ts";
import { registrationPatchFor } from "./registration-defaults-body.ts";
import { reconcileBridgeChannelOrigin } from "./bridge-channel-repin.ts";

let applied = false;

/** 单次生效；失败（未登录 / 非管理员）不置位，等下一次读取再试。 */
export async function applyLocalDefaults(pinOrigin?: string | null): Promise<void> {
	if (applied || !SESSION_TOKEN) return;

	const features = await rawCanvasApi("GET", "/api/features").catch(() => null);
	const featureBody = features?.status === 200 ? features.body?.data?.features : undefined;
	if (featureBody && featureBody.configured !== true) {
		const seeded = await rawCanvasApi("PATCH", "/api/admin/settings/features", seededFeatureRequest(featureBody)).catch(
			() => null,
		);
		if (seeded?.status === 200) console.log("[open-ai-canvas] seeded local feature defaults");
	}

	const auth = await rawCanvasApi("GET", "/api/auth/settings").catch(() => null);
	const authBody = auth?.status === 200 ? auth.body?.data : undefined;
	if (authBody) {
		const patch = registrationPatchFor(authBody);
		if (patch) {
			const written = await rawCanvasApi("PATCH", "/api/admin/settings/registration", patch).catch(() => null);
			if (written?.status === 200) {
				console.log("[open-ai-canvas] registration made usable on this machine (no verification channel)");
			}
		}
	}

	// 4. 渠道地址自愈：宿主每次启动的随机端口都不同，写进渠道的 URL 会随重启失效。
	//    放到这里是因为它是「一次就绪后该做的事」：失败（未登录/非管理员）也保留重试机会。
	if (pinOrigin) {
		const repinned = await reconcileBridgeChannelOrigin(pinOrigin).catch(() => false);
		if (repinned) console.log("[open-ai-canvas] bridge channel baseUrl repinned to the stable origin");
	}

	applied = true;
}
