import { useActivityTab, useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { useCallback, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { installAndLoginPrompt, platformOf } from "../../../domain/connect-guide";
import { DEFAULT_HOST, isHostLike, normalizeHost } from "../../../domain/instance";
import { useProjectProbe } from "../../current-project/hooks/use-project-probe";
import type { WorkbenchSettings } from "../../../domain/settings";
import { PluginDialog } from "../../../shared/components/plugin-dialog";
import { SelectMenu } from "../../../shared/components/select-menu";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";
import { ConnectPanel } from "./connect-panel";
import { LoginDialog } from "./login-dialog";

const POLL_OPTIONS = [0, 5, 15, 30, 60];

/** 一张软卡片，装一组相关设置。 */
function Card({ icon, title, hint, action, children }: { icon?: string; title: string; hint?: string; action?: ReactNode; children: ReactNode }): ReactElement {
    return (
        <section aria-label={title} className="flex flex-col gap-3 rounded-2xl bg-muted/30 p-4">
            <div className="flex items-start gap-2">
                {icon ? <span aria-hidden="true" className={`${icon} mt-0.5 size-4 shrink-0 text-muted-foreground`} /> : null}
                <div className="min-w-0 flex-1">
                    <h4 className="m-0 text-[13px] font-medium">{title}</h4>
                    {hint ? <p className="m-0 mt-1 text-[11px] leading-relaxed text-muted-foreground">{hint}</p> : null}
                </div>
                {action ? <div className="shrink-0">{action}</div> : null}
            </div>
            {children}
        </section>
    );
}

/** 一行标签在左、控件在右。 */
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }): ReactElement {
    return (
        <div className="flex items-center justify-between gap-6">
            <div className="min-w-0">
                <p className="m-0 text-[13px]">{label}</p>
                {hint ? <p className="m-0 mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{hint}</p> : null}
            </div>
            <div className="shrink-0">{children}</div>
        </div>
    );
}

interface InstanceState {
    status: "checking" | "ok" | "signed-out" | "failed";
    detail: string;
}

/**
 * GitLab 工作台设置。
 *
 * 结构参考 GitHub 插件的设置（两列软卡片 + 自动保存 + 底部完成），内容按 GitLab 自身的特点重排：
 * 实例与登录（含退出）、代码目录、项目映射、更新与提醒、AI 交接偏好。
 */
export function SettingsDialog({ deps, onClose }: { deps: WorkbenchDeps; onClose: () => void }): ReactElement {
    const { t } = useTranslation();
    const [settings, setSettings] = useState<WorkbenchSettings>(deps.store.getSettings());
    const [draftHost, setDraftHost] = useState("");
    const [roots, setRoots] = useState(settings.codeRoots.join("\n"));
    const [instances, setInstances] = useState<InstanceState>({ status: "checking", detail: "" });
    const [loginHost, setLoginHost] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const [scanning, setScanning] = useState(false);
    const platform = platformOf(typeof navigator === "undefined" ? "" : navigator.userAgent);
    // 「记住的普通对话目录」要能选到宿主侧栏里当前打开的那个 GitLab 项目目录，
    // 只列已映射的克隆是不够的（宿主里打开的项目未必被扫描登记过）。
    const { cwd: activeCwd } = useActivityTab();
    const probe = useProjectProbe(deps.probes, activeCwd);

    const save = useCallback(
        async (patch: Partial<WorkbenchSettings>) => {
            const next = { ...settings, ...patch };
            setSettings(next);
            setSaved(true);
            try {
                await deps.store.saveSettings(next);
            } catch (reason) {
                deps.notify(reason instanceof Error ? reason.message : String(reason), reason);
            }
        },
        [deps, settings],
    );

    /** 每个实例的登录状态：一次探测给出「已登录 N 个项目 / 需要登录 / 打不开」。 */
    const checkAll = useCallback(async () => {
        const hosts = settings.instances.filter((host) => Boolean(host) && isHostLike(host));
        if (!hosts.length) {
            setInstances({ status: "signed-out", detail: t("settings.status.noInstance") });
            return;
        }
        setInstances({ status: "checking", detail: "" });
        try {
            const results = await Promise.all(
                hosts.map(async (host) => ({ host, check: await deps.store.checkHost(host).catch(() => null) })),
            );
            const ok = results.filter((entry) => entry.check?.status === "ok");
            if (ok.length) {
                const first = ok[0]!;
                setInstances({
                    status: "ok",
                    detail: t("settings.status.signedIn", {
                        user: first.check && "user" in first.check ? (first.check.user ?? first.host) : first.host,
                        count: first.check && "projects" in first.check ? (first.check.projects ?? 0) : 0,
                    }),
                });
                return;
            }
            const failed = results.find((entry) => entry.check?.status !== "not-authenticated");
            setInstances({ status: failed ? "failed" : "signed-out", detail: failed?.host ?? hosts[0]! });
        } catch {
            setInstances({ status: "failed", detail: hosts[0]! });
        }
    }, [deps.store, settings.instances, t]);

    useEffect(() => {
        void checkAll();
    }, [checkAll]);

    const addHost = () => {
        const host = normalizeHost(draftHost) ?? "";
        if (!host || !isHostLike(host) || settings.instances.includes(host)) return;
        void save({ instances: [...settings.instances, host] });
        setDraftHost("");
    };

    const logout = async () => {
        const host = settings.instances[0];
        if (!host) return;
        const result = await deps.client.logout(host).catch((reason: unknown) => ({ ok: false, message: String(reason) }));
        deps.notify(result.ok ? t("settings.loggedOut", { host }) : result.message || t("settings.logoutFailed"), result.ok ? undefined : new Error(result.message));
        void checkAll();
        void deps.store.refresh();
    };

    const mappings = Object.entries(settings.projectPaths).sort(([a], [b]) => a.localeCompare(b));

    /** 候选目录：当前会话目录（若是 GitLab 克隆）+ 已映射的克隆，各自标注来源。 */
    const chatCwdOptions = Array.from(
        new Map<string, string>([
            ...(activeCwd && probe?.kind === "project" ? [[activeCwd, `${activeCwd} · ${t("settings.chatCwd.current")}`] as [string, string]] : []),
            ...Object.values(settings.projectPaths)
                .filter(Boolean)
                .map((folder) => [folder, folder] as [string, string]),
        ]),
    ).map(([value, label]) => ({ value, label }));

    return (
        <PluginDialog
            title={t("settings.title")}
            onClose={onClose}
            size="wide"
            contained={false}
            footer={
                <div className="flex w-full items-center gap-2">
                    <span className="mr-auto text-[11px] text-muted-foreground">{saved ? t("settings.saved") : t("settings.autosave")}</span>
                    <Button variant="primary" onClick={onClose}>
                        {t("settings.done")}
                    </Button>
                </div>
            }
        >
            <p className="m-0 mb-3 text-[11.5px] leading-relaxed text-muted-foreground">{t("settings.description")}</p>
            {instances.status !== "ok" ? (
                <div className="mb-3 overflow-hidden rounded-2xl bg-muted/30">
                    <ConnectPanel
                        need={instances.status === "checking" ? "not-authenticated" : instances.status === "signed-out" ? "not-authenticated" : "error"}
                        host={settings.instances[0] ?? DEFAULT_HOST}
                        deps={deps}
                        onLogin={() => setLoginHost(settings.instances[0] ?? DEFAULT_HOST)}
                        onRetry={() => void checkAll()}
                        compact
                    />
                </div>
            ) : null}
            <div className="grid grid-cols-1 items-start gap-3.5 md:grid-cols-2">
                {/* 左列：账号 / 目录 / 映射 */}
                <div className="flex min-w-0 flex-col gap-4">
                    <Card
                        icon="icon-[solar--user-circle-linear]"
                        title={t("settings.account")}
                        hint={t("settings.account.hint")}
                        action={
                            <span
                                className={`rounded-full px-2 py-0.5 text-[10px] ${
                                    instances.status === "ok"
                                        ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                        : instances.status === "checking"
                                          ? "bg-muted text-muted-foreground"
                                          : "bg-amber-500/14 text-amber-700 dark:text-amber-400"
                                }`}
                            >
                                {t(`settings.status.${instances.status}`)}
                            </span>
                        }
                    >
                        <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">{instances.detail}</p>
                        <div className="flex flex-wrap gap-1.5">
                            {settings.instances.length ? (
                                settings.instances.map((host) => (
                                    <span key={host} className="flex items-center gap-1 rounded-full bg-background px-2 py-0.5 font-mono text-[11px]">
                                        {host}
                                        <button
                                            type="button"
                                            aria-label={t("settings.removeInstance")}
                                            title={t("settings.removeInstance")}
                                            onClick={() => void save({ instances: settings.instances.filter((entry) => entry !== host) })}
                                            className="rounded px-0.5 text-muted-foreground hover:text-destructive"
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))
                            ) : (
                                <span className="text-[11.5px] text-muted-foreground">{t("settings.noInstance")}</span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5">
                            <input
                                value={draftHost}
                                onChange={(event) => setDraftHost(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") addHost();
                                }}
                                aria-label={t("settings.addInstance")}
                                placeholder={settings.instances[0] ?? DEFAULT_HOST}
                                className="h-8 min-w-0 flex-1 rounded-lg border border-border/50 bg-background/70 px-2 font-mono text-[12px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            />
                            <Button size="sm" variant="secondary" onClick={addHost} disabled={!draftHost.trim()}>
                                {t("settings.addInstance")}
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            <Button size="sm" variant="primary" onClick={() => setLoginHost(settings.instances[0] ?? DEFAULT_HOST)}>
                                {instances.status === "ok" ? t("settings.signInAgain") : t("settings.signIn")}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => void checkAll()} disabled={instances.status === "checking"}>
                                {t("settings.recheck")}
                            </Button>
                            {instances.status === "ok" ? (
                                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void logout()}>
                                    {t("settings.logout")}
                                </Button>
                            ) : (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                        // 设置里也只做「设置与登录」相关的 AI 交接：装 CLI、登录、排查命令。
                                        deps.insertPrompt(installAndLoginPrompt({ host: settings.instances[0] ?? DEFAULT_HOST }, platform));
                                        deps.notify(t("connect.handedOff"));
                                    }}
                                >
                                    <span aria-hidden="true" className="icon-[solar--magic-stick-3-linear] size-3.5" />
                                    {t("settings.askAi")}
                                </Button>
                            )}
                        </div>
                    </Card>

                    <Card
                        icon="icon-[solar--folder-linear]"
                        title={t("settings.clones")}
                        hint={t("settings.clonesHint")}
                        action={
                            <Button
                                size="sm"
                                variant="secondary"
                                disabled={scanning || !settings.codeRoots.length}
                                onClick={() => {
                                    setScanning(true);
                                    void deps.store
                                        .scanCodeRoots()
                                        .then((count) => {
                                            setSettings(deps.store.getSettings());
                                            deps.notify(count ? t("settings.scanDone", { count }) : t("settings.scanNone"), count ? undefined : undefined);
                                        })
                                        .catch((reason: unknown) => deps.notify(reason instanceof Error ? reason.message : String(reason), reason))
                                        .finally(() => setScanning(false));
                                }}
                            >
                                <span aria-hidden="true" className={`icon-[solar--magnifer-linear] size-3.5 ${scanning ? "animate-pulse" : ""}`} />
                                {scanning ? t("settings.scanning") : t("settings.scan")}
                            </Button>
                        }
                    >
                        <textarea
                            aria-label={t("settings.codeRoots")}
                            value={roots}
                            onChange={(event) => setRoots(event.target.value)}
                            onBlur={() => void save({ codeRoots: roots.split("\n").map((line) => line.trim()).filter(Boolean) })}
                            rows={3}
                            placeholder={platform === "win32" ? "C:\\Users\\me\\code" : "/Users/me/code"}
                            className="w-full resize-y rounded-lg border border-border/50 bg-background/70 p-2 font-mono text-[11.5px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                    </Card>

                    <Card title={t("settings.mappings")} hint={t("settings.mappings.hint")}>
                        {mappings.length ? (
                            <ul className="m-0 flex max-h-56 list-none flex-col gap-1 overflow-y-auto p-0">
                                {mappings.map(([project, path]) => (
                                    <li key={project} className="flex items-center gap-2 rounded-xl bg-background px-2.5 py-1.5">
                                        <div className="min-w-0 flex-1">
                                            <p className="m-0 truncate text-[11.5px] font-medium">{project}</p>
                                            <p className="m-0 truncate font-mono text-[10.5px] text-muted-foreground" title={path}>
                                                {path}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            aria-label={t("settings.unmap")}
                                            title={t("settings.unmap")}
                                            onClick={() => {
                                                const next = { ...settings.projectPaths };
                                                delete next[project];
                                                void deps.store.setProjectPath(project.split(":")[0] ?? "", project.slice(project.indexOf(":") + 1), null).catch(() => undefined);
                                                void save({ projectPaths: next });
                                            }}
                                            className="rounded px-1 text-muted-foreground hover:text-destructive"
                                        >
                                            ×
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="m-0 text-[11.5px] text-muted-foreground">{t("settings.mappings.empty")}</p>
                        )}
                    </Card>
                </div>

                {/* 右列：更新 / 交接 / 关于 */}
                <div className="flex min-w-0 flex-col gap-4">
                    <Card icon="icon-[solar--bell-linear]" title={t("settings.updates")}>
                        <Row label={t("settings.poll")} hint={t("settings.poll.hint")}>
                            <div className="w-32">
                                <SelectMenu
                                    label={t("settings.poll")}
                                    value={String(settings.pollMinutes)}
                                    options={POLL_OPTIONS.map((minutes) => ({
                                        value: String(minutes),
                                        label: minutes === 0 ? t("settings.poll.off") : t("settings.poll.every", { minutes }),
                                    }))}
                                    onChange={(value) => void save({ pollMinutes: Number(value) })}
                                    align="right"
                                />
                            </div>
                        </Row>
                        <Row label={t("settings.notify")} hint={t("settings.notify.hint")}>
                            <input
                                type="checkbox"
                                checked={settings.notifyNew}
                                onChange={(event) => void save({ notifyNew: event.target.checked })}
                                aria-label={t("settings.notify")}
                                className="size-4 accent-[var(--primary)]"
                            />
                        </Row>
                        <Row label={t("settings.staleDays")} hint={t("settings.staleDays.hint")}>
                            <input
                                type="number"
                                min={1}
                                max={365}
                                value={settings.staleDays}
                                aria-label={t("settings.staleDays")}
                                onChange={(event) => {
                                    const days = Number(event.target.value);
                                    if (Number.isInteger(days) && days >= 1) void save({ staleDays: days });
                                }}
                                className="h-8 w-20 rounded-lg border border-border/50 bg-background/70 px-2 text-right text-[12px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </Row>
                    </Card>

                    <Card icon="icon-[solar--sun-linear]" title={t("settings.digest")} hint={t("settings.digestHint")}>
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="time"
                                value={settings.digestTime || "09:00"}
                                aria-label={t("settings.digestTime")}
                                onChange={(event) => void save({ digestTime: event.target.value })}
                                className="h-8 w-28 rounded-lg border border-border/50 bg-background/70 px-2 text-[12px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            />
                            <label className="flex items-center gap-1.5 text-[11.5px] text-foreground">
                                <input
                                    type="checkbox"
                                    checked={settings.digestWeekdaysOnly}
                                    onChange={(event) => void save({ digestWeekdaysOnly: event.target.checked })}
                                    className="size-3.5 accent-[var(--primary)]"
                                />
                                {t("settings.digestWeekdays")}
                            </label>
                            <Button
                                size="sm"
                                variant="secondary"
                                className="ml-auto"
                                onClick={() => {
                                    // 定时由宿主的 Agent 负责：这里只把「几点、做什么」写成一条可执行的委托。
                                    const [hour = "09", minute = "00"] = (settings.digestTime || "09:00").split(":");
                                    deps.insertPrompt(
                                        t("settings.digestPrompt", {
                                            time: `${hour}:${minute}`,
                                            days: settings.digestWeekdaysOnly ? t("settings.digestWeekdaysOnly") : t("settings.digestEveryDay"),
                                            host: settings.instances[0] ?? DEFAULT_HOST,
                                        }),
                                    );
                                    deps.notify(t("handoff.inserted"));
                                }}
                            >
                                <span aria-hidden="true" className="icon-[solar--calendar-linear] size-3.5" />
                                {t("settings.digestCreate")}
                            </Button>
                        </div>
                        <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{t("settings.digestHow")}</p>
                    </Card>

                    <Card icon="icon-[solar--chat-round-linear]" title={t("settings.handoff")} hint={t("settings.handoffHint")}>
                        <Row label={t("settings.handoffTarget")} hint={t("settings.handoffTarget.hint")}>
                            <div className="w-36">
                                <SelectMenu
                                    label={t("settings.handoffTarget")}
                                    value={settings.handoffTarget}
                                    options={[
                                        { value: "chat", label: t("settings.handoffTarget.chat") },
                                        { value: "current", label: t("settings.handoffTarget.current") },
                                    ]}
                                    onChange={(value) => void save({ handoffTarget: value === "current" ? "current" : "chat" })}
                                    align="right"
                                />
                            </div>
                        </Row>
                        <Row label={t("settings.chatCwd.pick")} hint={t("settings.chatCwd.hint")}>
                            <div className="w-52">
                                <SelectMenu
                                    label={t("settings.chatCwd.pick")}
                                    value={settings.chatCwd}
                                    options={[
                                        { value: "", label: t("settings.chatCwd.none") },
                                        ...chatCwdOptions,
                                    ]}
                                    onChange={(next) => void save({ chatCwd: next })}
                                    align="right"
                                />
                            </div>
                        </Row>
                        <p className="m-0 font-mono text-[10.5px] break-all text-muted-foreground">{settings.chatCwd || "—"}</p>
                    </Card>

                    <Card icon="icon-[solar--info-circle-linear]" title={t("settings.about")}>
                        <Row label={t("settings.version")}>
                            <span className="font-mono text-[11.5px] text-muted-foreground">v{deps.version}</span>
                        </Row>
                        <Row label={t("settings.cli")}>
                            <span className="font-mono text-[11.5px] text-muted-foreground">{settings.glabPath || t("settings.cli.auto")}</span>
                        </Row>
                        <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{t("settings.about.hint")}</p>
                    </Card>
                </div>
            </div>

            {loginHost !== null ? (
                <LoginDialog
                    deps={deps}
                    host={loginHost}
                    knownHosts={settings.instances}
                    onClose={() => setLoginHost(null)}
                    onSuccess={() => {
                        setLoginHost(null);
                        void checkAll();
                        void deps.store.refresh();
                    }}
                />
            ) : null}
        </PluginDialog>
    );
}
