import type { MesConnectionConfig, MesLoginMode } from "./mes-types.js";

/** 插件只需要宿主存储/凭据 API 的这一小部分；测试用窄 fake 替代。 */
export interface SettingsStoragePort {
	readFile(path: string, encoding: "utf8"): Promise<string | null>;
	writeFile(path: string, data: string, encoding: "utf8"): Promise<unknown>;
}

export interface SettingsSecretsPort {
	get(key: string): Promise<string | undefined>;
	set(key: string, value: string): Promise<void>;
	delete(key: string): Promise<void>;
}

export const SETTINGS_FILE = "settings.json";
export const PASSWORD_SECRET_KEY = "mes.password";
export const DEVICE_AUTH_TOKEN_SECRET_KEY = "mes.deviceAuthToken";
/** 历史密钥名（早期版本把设备授权 token 存在这里）；load 时迁移到新键。 */
export const LEGACY_DEVICE_AUTH_TOKEN_SECRET_KEY = "mes.ssoToken";

/** 本地部署的 MES MCP 默认地址；用户可在工作台改成自己的实例。 */
export const DEFAULT_BASE_URL = "http://39.106.67.57:8765";

export const DEFAULT_CONFIG: MesConnectionConfig = {
	baseUrl: DEFAULT_BASE_URL,
	username: "",
	authUrl: "",
	mode: "password",
	rememberPassword: true,
};

export function normalizeBaseUrl(raw: string): string {
	const trimmed = raw.trim().replace(/\/+$/, "");
	return /\/mcp$/i.test(trimmed) ? trimmed.replace(/\/mcp$/i, "") : trimmed;
}

export function isValidBaseUrl(raw: string): boolean {
	return /^https?:\/\/[^\s]+$/i.test(raw.trim());
}

/** MES 网页地址可选：空串合法（设备授权启动时按服务地址推导），非空时必须是 http(s) URL。 */
export function isValidAuthUrl(raw: string): boolean {
	const trimmed = raw.trim();
	return trimmed.length === 0 || /^https?:\/\/[^\s]+$/i.test(trimmed);
}

/** 由 MCP 服务地址推导 MES 网页地址：默认部署里网页与 MCP 同主机，网页不带 8765 端口。 */
export function suggestWebUrl(baseUrl: string): string {
	try {
		return new URL(baseUrl.trim()).origin.replace(/:8765$/i, "");
	} catch {
		return "";
	}
}

export function normalizeLoginMode(raw: unknown): MesLoginMode {
	// 兼容历史配置里的 "sso"：语义就是设备授权登录，读取时归一到 deviceAuth。
	return raw === "deviceAuth" || raw === "sso" ? "deviceAuth" : "password";
}

/**
 * 连接配置的事实源：地址与账号落在插件私有存储，密码 / 设备授权 token 单独进宿主加密凭据库。
 * 两者分开，是为了让 `settings.json` 可以随时导出排查而不带任何密钥。
 */
export class MesSettingsStore {
	private current: MesConnectionConfig = { ...DEFAULT_CONFIG };
	private password: string | undefined;
	private deviceAuthToken: string | undefined;
	private loaded = false;

	constructor(
		private readonly storage: SettingsStoragePort,
		private readonly secrets: SettingsSecretsPort,
	) {}

	get config(): MesConnectionConfig {
		return this.current;
	}

	get isLoaded(): boolean {
		return this.loaded;
	}

	async load(): Promise<MesConnectionConfig> {
		const text = await this.storage.readFile(SETTINGS_FILE, "utf8");
		if (text !== null) {
			this.current = normalizeConfig(safeParseConfig(text));
		}
		this.password = await this.secrets.get(PASSWORD_SECRET_KEY);
		this.deviceAuthToken = await this.secrets.get(DEVICE_AUTH_TOKEN_SECRET_KEY);
		if (this.deviceAuthToken === undefined) {
			// 旧版本把 token 存在 mes.ssoToken：迁移到新键后删除旧键。
			const legacy = await this.secrets.get(LEGACY_DEVICE_AUTH_TOKEN_SECRET_KEY);
			if (legacy) {
				this.deviceAuthToken = legacy;
				await this.secrets.set(DEVICE_AUTH_TOKEN_SECRET_KEY, legacy);
				await this.secrets.delete(LEGACY_DEVICE_AUTH_TOKEN_SECRET_KEY);
			}
		}
		this.loaded = true;
		return this.current;
	}

	get passwordValue(): string | undefined {
		return this.password;
	}

	get deviceAuthTokenValue(): string | undefined {
		return this.deviceAuthToken;
	}

	isConfigured(): boolean {
		if (this.current.mode === "deviceAuth") {
			return (this.deviceAuthToken?.length ?? 0) > 0;
		}
		return this.current.username.trim().length > 0 && (this.password?.length ?? 0) > 0;
	}

	/**
	 * 保存连接信息。`password` 为 undefined 表示沿用当前密码；空串表示清除。
	 * `rememberPassword=false` 时密码只留在内存，不写凭据库。
	 */
	async save(next: MesConnectionConfig, password?: string): Promise<void> {
		const normalized = normalizeConfig(next);
		if (!isValidBaseUrl(normalized.baseUrl)) {
			throw new Error("Invalid MES server URL");
		}
		if (!isValidAuthUrl(normalized.authUrl)) {
			throw new Error("Invalid MES auth center URL");
		}
		await this.storage.writeFile(SETTINGS_FILE, JSON.stringify(normalized, null, 2), "utf8");
		this.current = normalized;

		if (password !== undefined) {
			this.password = password.length > 0 ? password : undefined;
		}
		if (normalized.rememberPassword && this.password) {
			await this.secrets.set(PASSWORD_SECRET_KEY, this.password);
		} else if (!normalized.rememberPassword) {
			await this.secrets.delete(PASSWORD_SECRET_KEY);
		}
	}

	/** 设备授权成功：token 进加密凭据库，连接方式切到 deviceAuth，并清掉账号密码（插件只保存 token）。 */
	async saveDeviceAuthToken(token: string, authUrl?: string): Promise<void> {
		const trimmed = token.trim();
		if (trimmed.length === 0) throw new Error("Empty device auth token");
		const next: MesConnectionConfig = {
			...this.current,
			mode: "deviceAuth",
			...(authUrl !== undefined ? { authUrl: authUrl.trim() } : {}),
		};
		await this.save(next);
		await this.clearPassword();
		this.deviceAuthToken = trimmed;
		await this.secrets.set(DEVICE_AUTH_TOKEN_SECRET_KEY, trimmed);
	}

	async clearPassword(): Promise<void> {
		this.password = undefined;
		await this.secrets.delete(PASSWORD_SECRET_KEY);
	}

	async clearDeviceAuthToken(): Promise<void> {
		this.deviceAuthToken = undefined;
		await this.secrets.delete(DEVICE_AUTH_TOKEN_SECRET_KEY);
		if (this.current.mode === "deviceAuth") {
			this.current = { ...this.current, mode: "password" };
			await this.storage.writeFile(SETTINGS_FILE, JSON.stringify(this.current, null, 2), "utf8");
		}
	}
}

function normalizeConfig(raw: MesConnectionConfig): MesConnectionConfig {
	return {
		baseUrl: normalizeBaseUrl(raw.baseUrl || DEFAULT_BASE_URL),
		username: raw.username.trim(),
		authUrl: typeof raw.authUrl === "string" ? raw.authUrl.trim() : "",
		mode: normalizeLoginMode(raw.mode),
		rememberPassword: raw.rememberPassword !== false,
	};
}

function safeParseConfig(text: string): MesConnectionConfig {
	try {
		const parsed: unknown = JSON.parse(text);
		if (typeof parsed === "object" && parsed !== null) {
			const record = parsed as Partial<MesConnectionConfig>;
			return {
				baseUrl: typeof record.baseUrl === "string" ? record.baseUrl : DEFAULT_BASE_URL,
				username: typeof record.username === "string" ? record.username : "",
				authUrl: typeof record.authUrl === "string" ? record.authUrl : "",
				mode: normalizeLoginMode(record.mode),
				rememberPassword: record.rememberPassword !== false,
			};
		}
	} catch {
		// 损坏的配置回落默认值，不让插件整段 activate 失败。
	}
	return { ...DEFAULT_CONFIG };
}
