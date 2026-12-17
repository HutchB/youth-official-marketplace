import type { MesNetworkPort } from "./mcp-client.js";
import type { MesDeviceAuthPhase } from "./mes-types.js";

/** MES 后端 REST 前缀：网页与后端同源部署，nginx 把 `/prod-api` 反代到 Spring Boot。 */
const MES_API_PATH = "/prod-api";
/** RFC 8628 标准端点 */
const DEVICE_AUTHORIZATION_PATH = "/oauth/device_authorization";
const TOKEN_PATH = "/oauth/token";
const DEVICE_CODE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";
/** MES 前端授权页路径（verification_uri 由服务端下发，这里只是兜底） */
const AUTHORIZE_PAGE_PATH = "/device-auth/authorize";
const DEFAULT_POLL_INTERVAL_MS = 2000;
const DEFAULT_EXPIRE_SECONDS = 300;
const SLOW_DOWN_INCREMENT_MS = 5000;
/** 轮询期间的瞬时网络/服务错误容忍次数，超过才算失败。 */
const MAX_CONSECUTIVE_POLL_ERRORS = 3;

/** 设备授权依赖的外部边界：宿主网络、宿主打开浏览器；测试用窄 fake 替代。 */
export interface MesDeviceAuthPorts {
	network: MesNetworkPort;
	openExternal(url: string): void;
	/** 插件版本，随设备授权请求上报（client_version）。 */
	clientVersion?: string;
	/** 阶段变化回调：waiting → success / expired / failed；cancel 回到 idle。 */
	onPhase(phase: MesDeviceAuthPhase, message?: string): void;
	/** 拿到 user_code 后回调：UI 展示出来供用户与授权页比对（RFC 8628 防钓鱼）。 */
	onCode?(userCode: string): void;
	/** 授权成功回调：拿到的 token 与网页地址交给运行态保存并重连。 */
	onToken(token: string, webUrl: string): Promise<void>;
}

/** 插件在设备授权接口里自报的客户端信息（普通文本，用于授权页展示与后续追踪统计）。 */
const CLIENT_ID = "yongsi-mes";
const CLIENT_NAME = "涌思&城资MES";
const CLIENT_PLATFORM = "youth-desktop";
const AUTHORIZE_PURPOSE = "插件登录并调用涌思&城资MES 工具";

interface DeviceAuthorizationResponse {
	device_code?: string;
	user_code?: string;
	verification_uri?: string;
	verification_uri_complete?: string;
	expires_in?: number;
	interval?: number;
}

interface TokenResponse {
	access_token?: string;
	error?: string;
	error_description?: string;
}

type TokenOutcome =
	| { kind: "authorized"; token: string }
	| { kind: "pending" }
	| { kind: "slow_down" }
	| { kind: "expired" }
	| { kind: "denied"; message: string }
	| { kind: "error"; message: string };

/**
 * 通用设备授权流程（RFC 8628，OAuth 2.0 Device Authorization Grant）：
 * 1. `POST /oauth/device_authorization` 拿 device_code / user_code / verification_uri(_complete)；
 * 2. 打开授权页，用户以网页登录态点「确认授权」（或拒绝）；
 * 3. 按 `interval` 轮询 `POST /oauth/token`（grant_type=device_code），处理标准错误码
 *    authorization_pending / slow_down / expired_token / access_denied，成功后把
 *    access_token 交给运行态保存并重连。token 过期后由用户重新发起授权。
 */
export class MesDeviceAuthFlow {
	private run = 0;

	constructor(private readonly ports: MesDeviceAuthPorts) {}

	start(webUrl: string): void {
		const id = ++this.run;
		void this.drive(id, webUrl.trim()).catch(() => undefined);
	}

	cancel(): void {
		this.run += 1;
		this.ports.onPhase("idle");
	}

	private async drive(id: number, webUrl: string): Promise<void> {
		this.ports.onPhase("waiting");
		try {
			if (!/^https?:\/\//i.test(webUrl)) {
				throw new Error("DEVICE_AUTH_WEB_URL_INVALID");
			}
			const apiBase = `${webUrl.replace(/\/+$/, "")}${MES_API_PATH}`;
			const created = await this.postJson<DeviceAuthorizationResponse>(apiBase + DEVICE_AUTHORIZATION_PATH, {
				client_id: CLIENT_ID,
				client_name: CLIENT_NAME,
				client_version: this.ports.clientVersion ?? "0.1.0",
				platform: CLIENT_PLATFORM,
				device_name: describeDevice(),
				purpose: AUTHORIZE_PURPOSE,
			});
			const deviceCode = created.device_code;
			if (!deviceCode) throw new Error("DEVICE_AUTH_CODE_FAILED");
			if (created.user_code) this.ports.onCode?.(created.user_code);
			let intervalMs = Math.max(1000, (created.interval ?? DEFAULT_POLL_INTERVAL_MS / 1000) * 1000);
			const deadline = Date.now() + (created.expires_in ?? DEFAULT_EXPIRE_SECONDS) * 1000;
			const openUrl =
				created.verification_uri_complete ??
				`${webUrl.replace(/\/+$/, "")}${AUTHORIZE_PAGE_PATH}?user_code=${encodeURIComponent(created.user_code ?? "")}`;
			this.ports.openExternal(openUrl);

			let consecutiveErrors = 0;
			while (Date.now() < deadline) {
				await sleep(intervalMs);
				if (id !== this.run) return;
				let outcome: TokenOutcome;
				try {
					outcome = await this.requestToken(apiBase, deviceCode);
					consecutiveErrors = 0;
				} catch (error) {
					// 网络抖动不应终止整个授权；连续失败达到上限才报错。
					consecutiveErrors += 1;
					if (consecutiveErrors >= MAX_CONSECUTIVE_POLL_ERRORS) {
						this.ports.onPhase("failed", error instanceof Error ? error.message : String(error));
						return;
					}
					continue;
				}
				switch (outcome.kind) {
					case "authorized":
						// 先把 token 交给运行态保存并重连，成功后才报 success：
						// 连接失败（MCP 不可达 / token 无效）由外层 catch 报 failed，UI 不再显示「已连接」。
						if (id !== this.run) return;
						await this.ports.onToken(outcome.token, webUrl);
						if (id !== this.run) return;
						this.ports.onPhase("success");
						return;
					case "pending":
						break;
					case "slow_down":
						// RFC 8628：收到 slow_down 后把轮询间隔再加 5 秒
						intervalMs += SLOW_DOWN_INCREMENT_MS;
						break;
					case "expired":
						if (id === this.run) this.ports.onPhase("expired");
						return;
					case "denied":
						if (id === this.run) this.ports.onPhase("failed", outcome.message);
						return;
					case "error":
						if (id === this.run) this.ports.onPhase("failed", outcome.message);
						return;
				}
			}
			if (id === this.run) this.ports.onPhase("expired");
		} catch (error) {
			if (id !== this.run) return;
			this.ports.onPhase("failed", error instanceof Error ? error.message : String(error));
		}
	}

	private async requestToken(apiBase: string, deviceCode: string): Promise<TokenOutcome> {
		const response = await this.ports.network.request<TokenResponse>({
			url: apiBase + TOKEN_PATH,
			method: "POST",
			body: {
				type: "json",
				value: { grant_type: DEVICE_CODE_GRANT, device_code: deviceCode, client_id: CLIENT_ID },
			},
			responseType: "json",
			timeoutMs: 15_000,
		});
		if (response.status === 200 && response.body?.access_token) {
			return { kind: "authorized", token: response.body.access_token };
		}
		const error = response.body?.error ?? `HTTP ${response.status}`;
		switch (error) {
			case "authorization_pending":
				return { kind: "pending" };
			case "slow_down":
				return { kind: "slow_down" };
			case "expired_token":
				return { kind: "expired" };
			case "access_denied":
				return { kind: "denied", message: "access_denied" };
			default:
				return { kind: "error", message: response.body?.error_description || error };
		}
	}

	private async postJson<T>(url: string, body: Record<string, string>): Promise<T> {
		let response;
		try {
			response = await this.ports.network.request<{ code?: number; msg?: string; data?: T }>({
				url,
				method: "POST",
				body: { type: "json", value: body },
				responseType: "json",
				timeoutMs: 15_000,
			});
		} catch (error) {
			// 网络层失败（如 ERR_CONNECTION_REFUSED）带上实际请求的 URL，一眼定位网页地址填错。
			const detail = error instanceof Error ? error.message : String(error);
			throw new Error(`无法连接 MES 设备授权接口（${url}）：${detail}`);
		}
		const bodyData = response.body;
		if (response.status === 200 && bodyData && typeof bodyData === "object") {
			// 标准 OAuth 端点直接返回载荷（RFC 8628 响应无若依 AjaxResult 包裹）；
			// 网关若包了 {code,msg,data}（AjaxResult）也兼容，载荷取 data。
			if (bodyData.code === undefined) return bodyData as unknown as T;
			if (bodyData.code === 200) return (bodyData.data ?? ({} as T)) as T;
		}
		// 失败（含网关 500 AjaxResult.error）优先透出后端 msg，便于定位服务器问题。
		throw new Error(bodyData?.msg || `涌思&城资MES 设备授权接口返回异常（HTTP ${response.status}）`);
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 设备名（普通文本）：优先平台标识 + 屏幕规格，拿不到就回落 unknown。 */
function describeDevice(): string {
	const nav = typeof navigator !== "undefined" ? navigator : undefined;
	const platform = nav?.platform || "unknown";
	const screenInfo =
		typeof screen !== "undefined" && screen.width && screen.height ? `${screen.width}x${screen.height}` : "";
	return screenInfo ? `${platform} ${screenInfo}` : platform;
}
