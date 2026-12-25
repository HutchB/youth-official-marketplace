import { useTranslation } from "@vetta-org/plugin-sdk";
import { useMemo, useState } from "react";
import { DEFAULT_HOST, normalizeHost } from "../../../domain/instance";
import { PluginDialog } from "../../../shared/components/plugin-dialog";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";

/**
 * 登录一个 GitLab 实例，不用离开 Youth。
 *
 * **目标实例必须可选**：默认值只在「用户确实用 gitlab.com」时才成立。自建实例（VPN 内网）
 * 是常态，登录时必须能把目标换成自己的站点，成功后还要把它记进设置——否则刷新时仍然只查
 * gitlab.com，看起来就像登录没生效。
 *
 * 令牌只在这里用一次：插件不写自己的存储，CLI 把凭据放进它自己的配置。
 */
export function LoginDialog({
    deps,
    host,
    knownHosts = [],
    onClose,
    onSuccess,
}: {
    deps: WorkbenchDeps;
    /** 打开时预选的目标实例。 */
    host?: string;
    /** 可以选的实例（已配置的 + 探测到的）。 */
    knownHosts?: readonly string[];
    onClose: () => void;
    onSuccess: () => void;
}) {
    const { t } = useTranslation();
    const remembered = normalizeHost(deps.store.getSettings().lastLoginHost ?? "");
    const initial = normalizeHost(host ?? "") ?? normalizeHost(knownHosts[0] ?? "") ?? remembered ?? DEFAULT_HOST;
    const [target, setTarget] = useState(initial);
    const [custom, setCustom] = useState("");
    const [useCustom, setUseCustom] = useState(false);
    const [method, setMethod] = useState<"token" | "web" | "device">("token");
    const [token, setToken] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const options = useMemo(() => {
        const list = [initial, ...knownHosts.map((entry) => normalizeHost(entry)).filter((entry): entry is string => Boolean(entry)), DEFAULT_HOST];
        return [...new Set(list)];
    }, [initial, knownHosts]);

    const effective = useCustom ? normalizeHost(custom) ?? "" : target;
    // `/profile/personal_access_tokens` 是各版本都在的地址；新版 GitLab 会自动重定向到
  // `/-/user_settings/...`，而老版本（本实例）访问新路径直接 404。
  const tokenUrl = `https://${effective || DEFAULT_HOST}/profile/personal_access_tokens?name=Youth&scopes=api,read_api`;
    // 浏览器方式不需要粘贴令牌；设备码方式由用户在自己的终端里完成，弹窗不代跑。
    const canSubmit = Boolean(effective) && !busy && (method !== "token" || token.trim().length > 0);

    const submit = async () => {
        if (!canSubmit) return;
        setBusy(true);
        setError(null);
        try {
            const result =
                method === "web"
                    ? await deps.client.loginWithWeb(effective)
                    : method === "device"
                      ? // 设备码由用户在终端完成；这里只重新检查登录是否已生效。
                        await deps.client.verifyAccess(effective).then((access) =>
                            access.error ? { ok: false, message: access.error.stderr.trim() || access.error.message } : { ok: true, message: `${access.projects} project(s)` },
                        )
                      : await deps.client.loginWithToken(effective, token);
            if (!result.ok) {
                // 自建实例的网页登录要有 OAuth 应用（client_id）；这里直接给出命令与入口，
                // 而不是把 glab 的英文报错丢给用户。
                const code = (result as { code?: string }).code;
                setError(code === "client-id-required" ? t("login.clientIdRequired", { host: effective }) : result.message);
                return;
            }
            // 记住这个实例（下次打开默认选中它），否则刷新只查默认站点，登录看起来没生效。
            await deps.store.addInstance(effective);
            await deps.store.saveSettings({ ...deps.store.getSettings(), lastLoginHost: effective });
            deps.client.forgetExecutable();
            await deps.store.refresh();
            deps.notify(t("login.done", { host: effective }));
            onSuccess();
            onClose();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    return (
        <PluginDialog
            title={t("login.title", { host: effective || DEFAULT_HOST })}
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className="rounded-md px-2.5 py-1 text-[12px] text-muted-foreground hover:bg-accent hover:text-foreground">
                        {t("common.cancel")}
                    </button>
                    <button
                        type="button"
                        onClick={() => void submit()}
                        disabled={!canSubmit}
                        className="rounded-md bg-primary px-2.5 py-1 text-[12px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                    >
                        {busy ? t("login.signingIn") : t("login.submit")}
                    </button>
                </>
            }
        >
            <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-foreground">{t("login.target")}</span>
                <select
                    aria-label={t("login.target")}
                    value={useCustom ? "__custom" : target}
                    onChange={(event) => {
                        if (event.target.value === "__custom") {
                            setUseCustom(true);
                            return;
                        }
                        setUseCustom(false);
                        setTarget(event.target.value);
                    }}
                    className="h-8 w-full rounded-lg bg-muted/60 px-2 text-[12px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    {options.map((option) => (
                        <option key={option} value={option}>
                            {option}
                        </option>
                    ))}
                    <option value="__custom">{t("login.targetCustom")}</option>
                </select>
                {useCustom ? (
                    <input
                        type="text"
                        aria-label={t("login.targetCustom")}
                        value={custom}
                        onChange={(event) => setCustom(event.target.value)}
                        placeholder="gitlab.example.com"
                        spellCheck={false}
                        className="mt-1 w-full rounded-lg bg-muted/60 p-2 font-mono text-[12px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    />
                ) : null}
            </label>

            <div role="radiogroup" aria-label={t("login.method")} className="mt-3 flex flex-col gap-1">
                <span className="text-[12px] font-medium text-foreground">{t("login.method")}</span>
                <div className="flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5">
                    {(["token", "web", "device"] as const).map((value) => (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={method === value}
                            onClick={() => {
                                setMethod(value);
                                setError(null);
                            }}
                            className={`h-7 flex-1 rounded-md px-2 text-[12px] transition-colors ${
                                method === value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            {t(`login.method.${value}`)}
                        </button>
                    ))}
                </div>
                <span className="text-[11px] leading-relaxed text-muted-foreground">{t(`login.methodHint.${method}`)}</span>
            </div>

            <ol className="m-0 mt-3 flex list-decimal flex-col gap-2 pl-4 text-[12px] leading-relaxed text-foreground">
                {method === "token" ? (
                    <>
                        <li>
                            {t("login.step1", { host: effective || DEFAULT_HOST })}
                            <button
                                type="button"
                                onClick={() => deps.openExternal(tokenUrl)}
                                className="ml-1 rounded px-1.5 py-0.5 text-[12px] font-medium text-primary hover:underline"
                            >
                                {t("login.openPage")}
                            </button>
                        </li>
                        <li>{t("login.step2")}</li>
                        <li>{t("login.step3")}</li>
                    </>
                ) : method === "web" ? (
                    <>
                        <li>{t("login.webStep1", { host: effective || DEFAULT_HOST })}</li>
                        <li>{t("login.webStep2")}</li>
                        <li>{t("login.webStep3")}</li>
                    </>
                ) : (
                    <>
                        <li>{t("login.deviceStep1")}</li>
                        <li>{t("login.deviceStep2", { command: deps.client.loginDeviceCommand(effective || DEFAULT_HOST) })}</li>
                        <li>{t("login.deviceStep3")}</li>
                    </>
                )}
            </ol>

            {method === "device" ? (
                <div className="mt-2 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg bg-background/70 px-2 py-1 font-mono text-[11px] text-foreground">
                        {deps.client.loginDeviceCommand(effective || DEFAULT_HOST)}
                    </code>
                    <button
                        type="button"
                        onClick={() => deps.insertPrompt(`请在这台机器上执行：${deps.client.loginDeviceCommand(effective || DEFAULT_HOST)}，并把设备码与授权链接贴给我。`)}
                        className="shrink-0 rounded-md bg-muted px-2 py-1 text-[11px] text-foreground hover:bg-accent"
                    >
                        {t("login.letAiRun")}
                    </button>
                </div>
            ) : null}

            {method === "token" ? (
            <label className="mt-3 flex flex-col gap-1">
                <span className="text-[12px] font-medium text-foreground">{t("login.tokenLabel")}</span>
                <input
                    type="password"
                    aria-label={t("login.tokenLabel")}
                    value={token}
                    onChange={(event) => setToken(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === "Enter") void submit();
                    }}
                    placeholder="glpat-…"
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full rounded-lg bg-muted/60 p-2 font-mono text-[12px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                />
                <span className="text-[11px] text-muted-foreground">{t("login.tokenHint")}</span>
            </label>
            ) : null}

            {error ? <p className="m-0 mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-[12px] text-destructive">{error}</p> : null}
        </PluginDialog>
    );
}
