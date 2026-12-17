import { describe, expect, it } from "vitest";
import {
	DEFAULT_BASE_URL,
	DEFAULT_CONFIG,
	hasConnectionSettings,
	isValidBaseUrl,
	MesSettingsStore,
	normalizeAuthUrl,
	normalizeBaseUrl,
	PASSWORD_SECRET_KEY,
	SETTINGS_FILE,
	DEVICE_AUTH_TOKEN_SECRET_KEY,
	LEGACY_DEVICE_AUTH_TOKEN_SECRET_KEY,
	suggestWebUrl,
	type SettingsSecretsPort,
	type SettingsStoragePort,
} from "../domain/connection-settings.js";

function createPorts(initial: Record<string, string> = {}) {
	const files = new Map<string, string>(Object.entries(initial));
	const secrets = new Map<string, string>();
	const storage: SettingsStoragePort = {
		readFile: async (path) => files.get(path) ?? null,
		writeFile: async (path, data) => {
			files.set(path, data);
			return { revision: 1 };
		},
	};
	const secretPort: SettingsSecretsPort = {
		get: async (key) => secrets.get(key),
		set: async (key, value) => {
			secrets.set(key, value);
		},
		delete: async (key) => {
			secrets.delete(key);
		},
	};
	return { files, secrets, storage, secretPort };
}

describe("MesSettingsStore", () => {
	it("treats settings.json with a deviceAuth mode or a filled username as configured for onboarding", () => {
		expect(hasConnectionSettings(null)).toBe(false);
		expect(hasConnectionSettings("")).toBe(false);
		expect(hasConnectionSettings("not json")).toBe(false);
		expect(hasConnectionSettings("{}")).toBe(false);
		expect(hasConnectionSettings(DEFAULT_CONFIG ? JSON.stringify(DEFAULT_CONFIG) : "{}")).toBe(false);
		expect(hasConnectionSettings(JSON.stringify({ ...DEFAULT_CONFIG, username: "admin" }))).toBe(true);
		expect(hasConnectionSettings(JSON.stringify({ ...DEFAULT_CONFIG, mode: "deviceAuth" }))).toBe(true);
		expect(hasConnectionSettings(JSON.stringify({ ...DEFAULT_CONFIG, mode: "sso" }))).toBe(true);
	});

	it("falls back to defaults when nothing is stored", async () => {
		const { storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		const config = await store.load();
		expect(config).toEqual(DEFAULT_CONFIG);
		expect(config.baseUrl).toBe(DEFAULT_BASE_URL);
		expect(store.isConfigured()).toBe(false);
	});

	it("stores non-secret fields in settings.json and the password in the secrets store", async () => {
		const { files, secrets, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save(
			{ baseUrl: "http://mes.local:8765/mcp", username: " admin ", authUrl: " https://auth.mes.local ", mode: "password", rememberPassword: true },
			"pw",
		);

		const saved = JSON.parse(files.get(SETTINGS_FILE) ?? "{}");
		expect(saved).toEqual({
			baseUrl: "http://mes.local:8765",
			username: "admin",
			authUrl: "https://auth.mes.local",
			mode: "password",
			rememberPassword: true,
		});
		expect(JSON.stringify(saved)).not.toContain("pw");
		expect(secrets.get(PASSWORD_SECRET_KEY)).toBe("pw");
		expect(store.isConfigured()).toBe(true);
	});

	it("keeps the existing password when saving without a new one", async () => {
		const { secrets, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save({ baseUrl: "http://mes.local", username: "admin", authUrl: "", mode: "password", rememberPassword: true }, "pw");
		await store.save({ baseUrl: "http://mes.local", username: "admin2", authUrl: "", mode: "password", rememberPassword: true });
		expect(secrets.get(PASSWORD_SECRET_KEY)).toBe("pw");
		expect(store.config.username).toBe("admin2");
	});

	it("does not persist the password when rememberPassword is false", async () => {
		const { secrets, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save({ baseUrl: "http://mes.local", username: "admin", authUrl: "", mode: "password", rememberPassword: false }, "pw");
		expect(secrets.has(PASSWORD_SECRET_KEY)).toBe(false);
		expect(store.passwordValue).toBe("pw");
		expect(store.isConfigured()).toBe(true);
	});

	it("removes the stored password when switching remember off", async () => {
		const { secrets, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save({ baseUrl: "http://mes.local", username: "admin", authUrl: "", mode: "password", rememberPassword: true }, "pw");
		await store.save({ baseUrl: "http://mes.local", username: "admin", authUrl: "", mode: "password", rememberPassword: false });
		expect(secrets.has(PASSWORD_SECRET_KEY)).toBe(false);
		expect(store.passwordValue).toBe("pw");
	});

	it("rejects an invalid server URL without writing", async () => {
		const { files, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await expect(
			store.save({ baseUrl: "ftp://mes.local", username: "admin", authUrl: "", mode: "password", rememberPassword: true }, "pw"),
		).rejects.toThrow(/Invalid MES server URL/);
		expect(files.has(SETTINGS_FILE)).toBe(false);
	});

	it("recovers defaults from a corrupted settings file", async () => {
		const { storage, secretPort } = createPorts({ [SETTINGS_FILE]: "{not json" });
		const store = new MesSettingsStore(storage, secretPort);
		expect(await store.load()).toEqual(DEFAULT_CONFIG);
	});

	it("rejects an invalid auth center URL without writing", async () => {
		const { files, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await expect(
			store.save({ baseUrl: "http://mes.local", username: "admin", authUrl: "ftp://auth.local", mode: "password", rememberPassword: true }, "pw"),
		).rejects.toThrow(/Invalid MES auth center URL/);
		expect(files.has(SETTINGS_FILE)).toBe(false);
	});

	it("allows an empty auth center URL", async () => {
		const { files, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save({ baseUrl: "http://mes.local", username: "admin", authUrl: "", mode: "password", rememberPassword: true }, "pw");
		expect(JSON.parse(files.get(SETTINGS_FILE) ?? "{}").authUrl).toBe("");
	});

	it("normalizes a pasted authorize page URL down to the site root before saving", async () => {
		expect(normalizeAuthUrl("http://localhost:8081/device-auth/authorize?user_code=ABCD-2345")).toBe("http://localhost:8081");
		expect(normalizeAuthUrl("http://localhost:8081/prod-api/oauth/device_authorization")).toBe("http://localhost:8081");
		expect(normalizeAuthUrl("  ")).toBe("");

		const { files, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save(
			{ baseUrl: "http://mes.local", username: "admin", authUrl: "http://localhost:8081/device-auth/authorize?user_code=X", mode: "deviceAuth", rememberPassword: true },
		);
		expect(JSON.parse(files.get(SETTINGS_FILE) ?? "{}").authUrl).toBe("http://localhost:8081");
		expect(store.config.authUrl).toBe("http://localhost:8081");
	});

	it("clears the password from memory and the secrets store", async () => {
		const { secrets, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save({ baseUrl: "http://mes.local", username: "admin", authUrl: "", mode: "password", rememberPassword: true }, "pw");
		await store.clearPassword();
		expect(store.passwordValue).toBeUndefined();
		expect(secrets.has(PASSWORD_SECRET_KEY)).toBe(false);
		expect(store.isConfigured()).toBe(false);
	});

	it("saves the device auth token to the secrets store, switches mode and drops the password", async () => {
		const { files, secrets, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save({ baseUrl: "http://mes.local", username: "admin", authUrl: "", mode: "password", rememberPassword: true }, "pw");

		await store.saveDeviceAuthToken("jwt-token", "http://39.106.67.57");

		expect(secrets.get(DEVICE_AUTH_TOKEN_SECRET_KEY)).toBe("jwt-token");
		expect(secrets.has(PASSWORD_SECRET_KEY)).toBe(false);
		expect(store.deviceAuthTokenValue).toBe("jwt-token");
		expect(store.passwordValue).toBeUndefined();
		expect(store.config.mode).toBe("deviceAuth");
		expect(store.config.authUrl).toBe("http://39.106.67.57");
		expect(JSON.parse(files.get(SETTINGS_FILE) ?? "{}")).toMatchObject({ mode: "deviceAuth" });
		expect(store.isConfigured()).toBe(true);
	});

	it("migrates the legacy sso secret key on load", async () => {
		const { secrets, storage, secretPort } = createPorts();
		secrets.set("mes.ssoToken", "legacy-token");
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		expect(store.deviceAuthTokenValue).toBe("legacy-token");
		expect(secrets.get(DEVICE_AUTH_TOKEN_SECRET_KEY)).toBe("legacy-token");
		expect(secrets.has(LEGACY_DEVICE_AUTH_TOKEN_SECRET_KEY)).toBe(false);
	});

	it("is not configured in deviceAuth mode without a token", async () => {
		const { storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.save({ baseUrl: "http://mes.local", username: "", authUrl: "", mode: "deviceAuth", rememberPassword: true });
		expect(store.isConfigured()).toBe(false);
		expect(store.config.mode).toBe("deviceAuth");
	});

	it("clears the device auth token and falls back to password mode", async () => {
		const { files, secrets, storage, secretPort } = createPorts();
		const store = new MesSettingsStore(storage, secretPort);
		await store.load();
		await store.saveDeviceAuthToken("jwt-token");
		await store.clearDeviceAuthToken();
		expect(secrets.has(DEVICE_AUTH_TOKEN_SECRET_KEY)).toBe(false);
		expect(store.deviceAuthTokenValue).toBeUndefined();
		expect(store.config.mode).toBe("password");
		expect(JSON.parse(files.get(SETTINGS_FILE) ?? "{}")).toMatchObject({ mode: "password" });
	});
});

describe("base URL helpers", () => {
	it("strips trailing slashes and a trailing /mcp suffix", () => {
		expect(normalizeBaseUrl("http://mes.local:8765/")).toBe("http://mes.local:8765");
		expect(normalizeBaseUrl("http://mes.local:8765/mcp")).toBe("http://mes.local:8765");
		expect(normalizeBaseUrl(" http://mes.local:8765/mcp/ ")).toBe("http://mes.local:8765");
	});

	it("accepts only http(s) URLs", () => {
		expect(isValidBaseUrl("http://39.106.67.57:8765")).toBe(true);
		expect(isValidBaseUrl("https://mes.example.com")).toBe(true);
		expect(isValidBaseUrl("ftp://mes.local")).toBe(false);
		expect(isValidBaseUrl("")).toBe(false);
	});

	it("suggests the MES web URL from the MCP server URL", () => {
		expect(suggestWebUrl("http://39.106.67.57:8765")).toBe("http://39.106.67.57");
		expect(suggestWebUrl("http://mes.local")).toBe("http://mes.local");
		expect(suggestWebUrl("not a url")).toBe("");
	});
});
