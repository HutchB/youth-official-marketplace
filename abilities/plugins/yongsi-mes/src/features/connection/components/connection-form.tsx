import { useState, type FormEvent, type ReactNode } from "react";
import {
	isValidAuthUrl,
	isValidBaseUrl,
	normalizeAuthUrl,
	normalizeBaseUrl,
	suggestWebUrl,
} from "../../../domain/connection-settings.js";
import type { MesLoginInfo } from "../../../domain/mes-types.js";
import { ActionButton } from "../../../shared/components/action-button.js";
import { LoadingSpinner } from "../../../shared/components/loading-spinner.js";
import { TONES } from "../../../shared/styles/palette.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";

type LoginMethod = "password" | "deviceAuth";

const INPUT_CLASS =
	"mes-input h-10 w-full rounded-[10px] border border-input bg-background px-3 text-[13px] text-foreground placeholder:text-muted-foreground";

function FieldShell({
	label,
	icon,
	hint,
	children,
}: {
	label: string;
	icon: string;
	hint?: string;
	children: ReactNode;
}) {
	return (
		<label className="flex min-w-0 flex-col gap-1.5">
			<span className="text-xs font-semibold text-muted-foreground">{label}</span>
			<div className="relative">
				<span className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground ${icon}`} />
				{children}
			</div>
			{hint ? <span className="text-[11px] leading-4 text-muted-foreground">{hint}</span> : null}
		</label>
	);
}

/**
 * 连接失败错误块（登录卡两种方式共用）。设备授权面板区分「登录已过期」：token 失效
 * 不需要改配置，点上方按钮重新授权即可；账号密码面板则提示检查地址与账号密码。
 * 右上角的「刷新」清掉错误并重置登录状态（取消授权、清结果、按已保存凭据重试）。
 */
function ConnectionErrorBox({
	message,
	t,
	variant,
	onRefresh,
	refreshDisabled,
}: {
	message: string;
	t: MesUiDeps["t"];
	variant: "password" | "deviceAuth";
	onRefresh: () => void;
	refreshDisabled: boolean;
}) {
	const title = variant === "deviceAuth" ? t("connection.reauthTitle") : t("connection.failed");
	const hint = variant === "deviceAuth" ? t("connection.reauthHint") : t("connection.errorHint");
	return (
		<div
			className="flex items-start justify-between gap-2 rounded-xl px-3 py-2 text-xs"
			style={{ border: "1px solid rgba(244, 63, 94, 0.3)", background: TONES.rose.background, color: TONES.rose.color }}
		>
			<div className="flex min-w-0 flex-col gap-1">
				<span className="font-semibold">{title}</span>
				<span className="break-words leading-5">{message}</span>
				<span className="leading-4 opacity-80">{hint}</span>
			</div>
			<button
				type="button"
				onClick={onRefresh}
				disabled={refreshDisabled}
				className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium underline decoration-dotted underline-offset-2 transition-opacity hover:opacity-80 disabled:opacity-50"
				style={{ color: TONES.rose.color }}
			>
				{t("common.refresh")}
			</button>
		</div>
	);
}

/**
 * MES 连接表单：详情页配置槽与工作台登录页共用同一份，默认走设备授权登录：
 * - 设备授权登录（默认）：打开 MES 网页授权页，登录态下点确认后插件自动换 token 并连接（不保存密码）；
 * - 账号密码：账号 / 密码（密码进加密凭据库）。
 * 两种方式的 MCP 服务地址（设备授权另有可选网页地址）都收在「高级设置」里，默认不展示。
 */
export function ConnectionForm({ deps, onSaved }: { deps: MesUiDeps; onSaved?: () => void }) {
	const { runtime, t, notify } = deps;
	const snapshot = useMesSnapshot(runtime);
	const { state } = snapshot;
	// 设备授权是默认登录方式，账号密码收在第一个页签里。
	const [method, setMethod] = useState<LoginMethod>("deviceAuth");
	const [baseUrl, setBaseUrl] = useState(state.config.baseUrl);
	const [username, setUsername] = useState(state.config.username);
	// 历史版本会把推导出的网页地址写回配置；与当前服务地址推导结果一致时按「自动」处理。
	// 已保存的显式网页地址在「高级设置」收起时依然生效，收起只是隐藏输入框。
	const [authUrl, setAuthUrl] = useState(() => {
		const saved = state.config.authUrl.trim();
		return saved.length > 0 && saved !== suggestWebUrl(state.config.baseUrl) ? saved : "";
	});
	// 登录卡默认只留说明与按钮；地址类输入全部收进高级设置。
	const [showAdvanced, setShowAdvanced] = useState(false);
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [remember, setRemember] = useState(state.config.rememberPassword);
	const [busy, setBusy] = useState<"test" | "save" | "deviceAuth" | "refresh" | null>(null);
	const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

	const testing = busy === "test";
	const saving = busy === "save";
	const refreshing = busy === "refresh";
	const derivedWebUrl = suggestWebUrl(baseUrl);
	const effectiveWebUrl = authUrl.trim() ? normalizeAuthUrl(authUrl.trim()) : derivedWebUrl;
	const serverLooksLikeWeb = isValidBaseUrl(baseUrl) && normalizeBaseUrl(baseUrl) === effectiveWebUrl;

	const validate = (): string | null => {
		if (!isValidBaseUrl(baseUrl)) return t("connection.invalidUrl");
		if (!username.trim() || (!password && !runtime.hasPassword)) return t("connection.missingAccount");
		return null;
	};

	const onTest = async (event: FormEvent) => {
		event.preventDefault();
		const problem = validate();
		if (problem) {
			setTestResult({ ok: false, text: problem });
			return;
		}
		setBusy("test");
		setTestResult(null);
		try {
			const login: MesLoginInfo = await runtime.testConnection({ baseUrl, username }, password || "");
			setTestResult({
				ok: login.authenticated,
				text: login.authenticated
					? `${login.nick_name ?? login.username ?? username} · ${login.roles?.join(" / ") ?? ""} · ${t("connection.serverVersion", { version: login.server_version ?? "-" })}`
					: (login.message ?? t("connection.failed")),
			});
		} catch (error) {
			setTestResult({ ok: false, text: error instanceof Error ? error.message : String(error) });
			notify({ message: t("notify.connectionFailed"), error });
		} finally {
			setBusy(null);
		}
	};

	const onSave = async (event: FormEvent) => {
		event.preventDefault();
		const problem = validate();
		if (problem) {
			setTestResult({ ok: false, text: problem });
			return;
		}
		setBusy("save");
		setTestResult(null);
		try {
			// 没重新输密码就沿用已保存的那份（password 传 undefined 表示保留）。
			await runtime.saveConnection(
				{ baseUrl, username, authUrl, mode: "password", rememberPassword: remember },
				password || undefined,
			);
			notify({ message: t("notify.configSaved"), variant: "success", durationMs: 2500 });
			setPassword("");
			onSaved?.();
		} catch (error) {
			notify({ message: t("notify.connectionFailed"), error });
		} finally {
			setBusy(null);
		}
	};

	const startDeviceAuth = async () => {
		// 服务地址与网页地址都收在高级设置里：网页地址留空时由运行态按服务地址推导；
		// 显式网页地址（含已保存的）始终生效，收起高级设置只是隐藏输入框。
		const target = authUrl.trim();
		if (!isValidBaseUrl(baseUrl) || !isValidAuthUrl(target)) {
			setTestResult({ ok: false, text: t("connection.invalidUrl") });
			return;
		}
		setBusy("deviceAuth");
		setTestResult(null);
		try {
			await runtime.beginDeviceAuth(target || undefined, baseUrl);
		} catch (error) {
			notify({ message: t("notify.connectionFailed"), error });
		} finally {
			setBusy(null);
		}
	};

	/**
	 * 刷新/重置：清掉错误提示与上一次授权结果，取消进行中的授权，表单字段回到已保存配置；
	 * 运行态按已保存凭据重连（没有凭据就停在干净的登录卡）。
	 */
	const onRefresh = async () => {
		setTestResult(null);
		setBusy("refresh");
		try {
			await runtime.refreshConnection();
		} catch (error) {
			notify({ message: t("notify.connectionFailed"), error });
		} finally {
			const config = runtime.getSnapshot().state.config;
			const savedAuth = config.authUrl.trim();
			setMethod("deviceAuth");
			setShowAdvanced(false);
			setBaseUrl(config.baseUrl);
			setUsername(config.username);
			setAuthUrl(savedAuth.length > 0 && savedAuth !== suggestWebUrl(config.baseUrl) ? savedAuth : "");
			setPassword("");
			setShowPassword(false);
			setRemember(config.rememberPassword);
			setBusy(null);
		}
	};

	const methodButton = (value: LoginMethod, labelKey: string, icon: string) => (
		<button
			type="button"
			onClick={() => setMethod(value)}
			className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[9px] text-xs transition-colors ${
				method === value ? "bg-background font-semibold text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
			}`}
		>
			<span className={`${icon} text-sm`} />
			{t(labelKey)}
		</button>
	);

	// 「高级设置」折叠开关：两种登录方式共用；展开后按方式展示地址输入。
	const advancedToggle = (
		<button
			type="button"
			onClick={() => setShowAdvanced((value) => !value)}
			className="self-start text-xs text-muted-foreground underline decoration-dotted underline-offset-4 transition-colors hover:text-foreground"
		>
			{showAdvanced ? t("connection.advancedHide") : t("connection.advancedToggle")}
		</button>
	);

	const serverField = (
		<FieldShell label={t("connection.server")} icon="icon-[solar--server-square-linear]" hint={t("connection.serverHint")}>
			<input
				className={`${INPUT_CLASS} pl-9`}
				value={baseUrl}
				onChange={(event) => setBaseUrl(event.target.value)}
				placeholder={t("connection.serverPlaceholder")}
				spellCheck={false}
			/>
		</FieldShell>
	);

	return (
		<div className="flex flex-col gap-3.5">
			<div className="flex w-full items-center gap-1.5">
				<div className="flex flex-1 gap-0.5 rounded-xl bg-muted p-[3px]">
					{methodButton("password", "connection.methodPassword", "icon-[solar--key-minimalistic-linear]")}
					{methodButton("deviceAuth", "connection.methodDeviceAuth", "icon-[solar--smartphone-linear]")}
				</div>
				<ActionButton
					type="button"
					size="sm"
					variant="ghost"
					onClick={() => void onRefresh()}
					disabled={busy !== null}
					title={t("common.refresh")}
				>
					{refreshing ? <LoadingSpinner /> : <span className="icon-[solar--refresh-square-linear]" />}
					{t("common.refresh")}
				</ActionButton>
			</div>

			{method === "password" ? (
				<form className="flex flex-col gap-3.5" onSubmit={onSave}>
					<FieldShell label={t("connection.username")} icon="icon-[solar--user-linear]">
						<input
							className={`${INPUT_CLASS} pl-9`}
							value={username}
							onChange={(event) => setUsername(event.target.value)}
							placeholder={t("connection.usernamePlaceholder")}
							autoComplete="off"
							spellCheck={false}
						/>
					</FieldShell>
					<FieldShell
						label={t("connection.password")}
						icon="icon-[solar--lock-keyhole-minimalistic-linear]"
						hint={runtime.hasPassword ? t("connection.passwordSaved") : undefined}
					>
						<input
							className={`${INPUT_CLASS} pl-9 pr-10`}
							type={showPassword ? "text" : "password"}
							value={password}
							onChange={(event) => setPassword(event.target.value)}
							placeholder={runtime.hasPassword ? "••••••••" : t("connection.passwordPlaceholder")}
							autoComplete="new-password"
						/>
						<button
							type="button"
							onClick={() => setShowPassword((value) => !value)}
							aria-label={showPassword ? t("connection.passwordHide") : t("connection.passwordShow")}
							title={showPassword ? t("connection.passwordHide") : t("connection.passwordShow")}
							className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
						>
							<span className={showPassword ? "icon-[solar--eye-closed-linear]" : "icon-[solar--eye-linear]"} />
						</button>
					</FieldShell>

					<div className="flex items-center justify-between gap-2">
						<label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
							<input
								type="checkbox"
								checked={remember}
								onChange={(event) => setRemember(event.target.checked)}
								className="h-3.5 w-3.5"
								style={{ accentColor: "var(--primary)" }}
							/>
							{t("connection.rememberPassword")}
						</label>
						<span className="text-[11px] text-muted-foreground">{t("connection.passwordStoredHint")}</span>
					</div>

					{state.status === "error" && state.error ? (
							<ConnectionErrorBox
								message={state.error}
								t={t}
								variant="password"
								onRefresh={() => void onRefresh()}
								refreshDisabled={busy !== null}
							/>
						) : null}
					{testResult ? (
						<p className="text-xs" style={{ color: testResult.ok ? TONES.emerald.color : TONES.rose.color }}>
							{testResult.text}
						</p>
					) : null}

					<div className="flex gap-2">
						<ActionButton type="button" size="lg" variant="secondary" onClick={onTest} disabled={busy !== null}>
							{testing ? <LoadingSpinner /> : <span className="icon-[solar--plug-circle-linear]" />}
							{testing ? t("connection.testing") : t("connection.test")}
						</ActionButton>
						<ActionButton type="submit" size="lg" variant="primary" className="flex-1" disabled={busy !== null}>
							{saving ? <LoadingSpinner /> : null}
							{t("connection.save")}
						</ActionButton>
					</div>

					{advancedToggle}
					{showAdvanced ? (
						<div className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-3">
							{serverField}
						</div>
					) : null}
				</form>
			) : (
				<div className="flex flex-col gap-3.5">
					<p className="text-xs leading-5 text-muted-foreground">{t("connection.deviceAuthDesc")}</p>
					<ActionButton
						type="button"
						size="lg"
						variant="primary"
						className="w-full"
						onClick={() => void startDeviceAuth()}
						disabled={busy !== null}
					>
						<span className="icon-[solar--square-arrow-right-up-linear]" />
						{t("connection.deviceAuthStart")}
					</ActionButton>
					{state.status === "error" && state.error ? (
						<ConnectionErrorBox
							message={state.error}
							t={t}
							variant="deviceAuth"
							onRefresh={() => void onRefresh()}
							refreshDisabled={busy !== null}
						/>
					) : null}
					{testResult ? (
						<p className="text-xs" style={{ color: testResult.ok ? TONES.emerald.color : TONES.rose.color }}>
							{testResult.text}
						</p>
					) : null}
					{state.deviceAuth.phase === "waiting" ? (
						<div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-3.5">
							<div className="flex items-center gap-2 text-xs text-muted-foreground">
								<LoadingSpinner />
								<span>{t("connection.deviceAuthWaiting")}</span>
							</div>
							{state.deviceAuth.userCode ? (
								<div className="mes-code-box rounded-[10px] px-3.5 py-3 text-center">
									<div className="mb-1 text-[11px] text-muted-foreground">{t("connection.deviceAuthCodeHint")}</div>
									<div className="font-mono text-[22px] font-semibold tracking-[0.14em] text-foreground">
										{state.deviceAuth.userCode}
									</div>
								</div>
							) : null}
							<div className="flex justify-center">
								<ActionButton type="button" size="sm" variant="ghost" onClick={() => runtime.cancelDeviceAuth()}>
									{t("connection.deviceAuthCancel")}
								</ActionButton>
							</div>
						</div>
					) : null}
					{state.deviceAuth.phase === "success" ? (
						<span className="text-xs" style={{ color: TONES.emerald.color }}>
							{t("connection.deviceAuthSuccess")}
						</span>
					) : null}
					{state.deviceAuth.phase === "expired" ? (
						<span className="text-xs" style={{ color: TONES.rose.color }}>
							{t("connection.deviceAuthExpired")}
						</span>
					) : null}
					{state.deviceAuth.phase === "failed" ? (
						<span className="text-xs" style={{ color: TONES.rose.color }}>
							{t("connection.deviceAuthFailed")}
							{state.deviceAuth.message ? ` · ${state.deviceAuth.message}` : ""}
						</span>
					) : null}
					<p className="text-[11px] leading-4 text-muted-foreground">{t("connection.deviceAuthHint")}</p>

					{advancedToggle}
					{showAdvanced ? (
						<div className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-3">
							{serverField}
							{serverLooksLikeWeb ? (
								<p
									className="rounded-xl px-3 py-2 text-xs leading-5"
									style={{ border: "1px solid rgba(245, 158, 11, 0.4)", background: "rgba(245, 158, 11, 0.08)", color: "#b45309" }}
								>
									{t("connection.serverSameAsWebHint")}
								</p>
							) : null}
							<FieldShell
								label={t("connection.webUrlOptional")}
								icon="icon-[solar--global-linear]"
								hint={t("connection.webUrlHint")}
							>
								<input
									className={`${INPUT_CLASS} pl-9`}
									value={authUrl}
									onChange={(event) => setAuthUrl(event.target.value)}
									placeholder={t("connection.webUrlPlaceholder")}
									spellCheck={false}
								/>
							</FieldShell>
						</div>
					) : null}
				</div>
			)}
		</div>
	);
}
