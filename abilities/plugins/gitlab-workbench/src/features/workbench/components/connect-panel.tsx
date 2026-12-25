import { useTranslation } from "@vetta-org/plugin-sdk";
import { useEffect, useState } from "react";
import { INSTALL_COMMANDS, installAndLoginPrompt, platformOf, type PlatformKey } from "../../../domain/connect-guide";
import { DEFAULT_HOST } from "../../../domain/instance";
import { GitLabMark } from "../../../shared/components/gitlab-mark";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";

type Need = "not-installed" | "not-authenticated" | "token-invalid" | "command-disabled" | "error";

const primary = "rounded-md bg-primary px-2.5 py-1 text-[12px] font-medium text-primary-foreground hover:bg-primary/90";
const secondary = "rounded-md bg-muted px-2.5 py-1 text-[12px] text-foreground hover:bg-accent";
const quiet = "rounded-md px-2.5 py-1 text-[12px] text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50";

/**
 * 连不上 GitLab 时的引导。
 *
 * 这一块**先自证再表态**：组件自己探测一次 glab，探测到的结果优先于 store 里的连接状态。
 * 早先的版本只看 store，于是出现过「底部显示 glab 1.135.0、标题却说没有安装」的自相矛盾——
 * 那是上一次失败结论留在缓存里。现在一旦自证成功，界面直接进入「可以登录」，并自动请宿主重查一次。
 *
 * 文案只留一行：这类界面出现时用户正在被拦住，长段落只会增加噪音。
 */
export function ConnectPanel({
    need,
    host,
    message,
    deps,
    onLogin,
    onRetry,
    compact = false,
}: {
    need: Need;
    host?: string;
    message?: string;
    deps: WorkbenchDeps;
    onLogin: () => void;
    onRetry: () => void;
    /** 嵌在设置里时用：单列、去掉右侧自检栏。 */
    compact?: boolean;
}) {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);
    const [found, setFound] = useState<{ file: string; version: string } | null>(null);
    const [diagnosis, setDiagnosis] = useState<string | null>(null);
    const [commands, setCommands] = useState<Array<{ name: string; state: string }>>([]);
    const [asked, setAsked] = useState(false);
    const platform: PlatformKey = typeof navigator === "undefined" ? "other" : platformOf(navigator.userAgent);
    const target = { host: host || DEFAULT_HOST };

    useEffect(() => {
        let live = true;
        void deps.client
            .describeExecutable()
            .then((result) => {
                if (!live) return;
                setFound(result);
                // 自证成功但 store 还停在「没装」：请它重查一次，避免状态继续错下去。
                if (result && need === "not-installed" && !asked) {
                    setAsked(true);
                    onRetry();
                }
            })
            .catch(() => undefined);
        void deps.client
            .probeCommands()
            .then((result) => live && setCommands(result))
            .catch(() => undefined);
        void deps.client
            .diagnose()
            .then((result) => {
                if (live && !result.ok) setDiagnosis(result.detail);
            })
            .catch(() => undefined);
        return () => {
            live = false;
        };
        // 只在需要时探测一次；重试由外部触发。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [deps.client]);

    // 自证成功 → 真正的下一步是登录，而不是继续谈安装。
    const effectiveNeed: Need = found && need === "not-installed" ? "not-authenticated" : need;
    const blocked = effectiveNeed === "not-installed" && diagnosis !== null && /disabled by user|not declared/i.test(diagnosis);
    const relevant = commands.filter((command) =>
        platform === "win32"
            ? ["glab", "git", "where", "cmd"].includes(command.name)
            : ["glab", "git", "which", "sh"].includes(command.name),
    );
    const toneOf = (state: string) =>
        state === "ok" ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" : state === "missing" ? "bg-muted text-muted-foreground" : "bg-amber-500/14 text-amber-700 dark:text-amber-400";

    const handToAi = (prompt: string) => {
        deps.insertPrompt(prompt);
        deps.notify(t("connect.handedOff"));
    };

    const copyCommand = async () => {
        const command = effectiveNeed === "not-installed" ? INSTALL_COMMANDS[platform] : `glab auth login --hostname ${target.host} --git-protocol https --api-protocol https`;
        try {
            await navigator.clipboard.writeText(command);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            deps.notify(t("connect.copyFailed", { command }));
        }
    };

    const title = found
        ? t("connect.ready.title", { host: target.host })
        : blocked
          ? t("connect.blocked.title")
          : t(`connect.${effectiveNeed}.title`, { host: target.host });

    const steps = [
        {
            key: "install",
            title: t("onboard.step.install"),
            body: INSTALL_COMMANDS[platform],
            done: Boolean(found),
            mono: true,
        },
        {
            key: "login",
            title: t("onboard.step.login"),
            body: `glab auth login --hostname ${target.host} --git-protocol https --api-protocol https`,
            done: false,
            mono: true,
        },
        {
            key: "project",
            title: t("onboard.step.project"),
            body: t("onboard.step.project.body"),
            done: false,
            mono: false,
        },
    ];
    const doneCount = steps.filter((step) => step.done).length;

    return (
        <div className={compact ? "flex w-full flex-col gap-3 px-3 py-3" : "mx-auto flex w-full max-w-4xl flex-col gap-4 px-6 py-8"}>
            {/* 左：引导；右：实测状态与动作。两列在窄面板里自动堆叠。 */}
            <div className={compact ? "grid grid-cols-1 gap-3" : "grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_20rem]"}>
                <section aria-label={t("onboard.title")} className="flex flex-col gap-4 rounded-2xl bg-muted/40 p-5">
                    <div className="flex items-start gap-3">
                        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background">
                            <GitLabMark className="size-5" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="m-0 text-[15px] leading-snug font-semibold">{title}</h2>
                            <p className="m-0 mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                                {found
                                    ? t("connect.ready.body", { host: target.host })
                                    : blocked
                                      ? t("connect.blocked.bodyShort")
                                      : t(`connect.${effectiveNeed}.bodyOneLine`, { host: target.host, command: INSTALL_COMMANDS[platform], message: message ?? "" })}
                            </p>
                        </div>
                    </div>

                    <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
                        {steps.map((step, index) => (
                            <li key={step.key} className="flex items-start gap-2.5 rounded-xl bg-background/70 px-3 py-2">
                                <span
                                    aria-hidden="true"
                                    className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${
                                        step.done ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-muted text-muted-foreground"
                                    }`}
                                >
                                    {step.done ? "✓" : index + 1}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[12px] font-medium">{step.title}</span>
                                    <span className={`mt-0.5 block truncate text-[10.5px] text-muted-foreground ${step.mono ? "font-mono" : ""}`} title={step.body}>
                                        {step.body}
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ol>

                    <div className="flex flex-wrap items-center gap-1.5">
                        {found || effectiveNeed === "not-authenticated" || effectiveNeed === "token-invalid" ? (
                            <>
                                <button type="button" onClick={onLogin} className={primary}>
                                    {effectiveNeed === "token-invalid" ? t("settings.signInAgain") : t("login.open")}
                                </button>
                                <button type="button" onClick={onRetry} className={quiet}>
                                    {t("connect.retry")}
                                </button>
                            </>
                        ) : blocked || effectiveNeed === "command-disabled" ? (
                            <>
                                <button type="button" onClick={() => handToAi(t("connect.blocked.askAi", { host: target.host }))} className={primary}>
                                    {t("connect.askAiInstall")}
                                </button>
                                <button type="button" onClick={onRetry} className={quiet}>
                                    {t("connect.retry")}
                                </button>
                            </>
                        ) : effectiveNeed === "error" ? (
                            <button type="button" onClick={onRetry} className={primary}>
                                {t("connect.retry")}
                            </button>
                        ) : (
                            <>
                                <button type="button" onClick={() => handToAi(installAndLoginPrompt(target, platform))} className={primary}>
                                    {t("connect.askAiInstall")}
                                </button>
                                <button type="button" onClick={() => void copyCommand()} className={secondary}>
                                    {copied ? t("common.copied") : t("connect.copyCommand")}
                                </button>
                                <button type="button" onClick={onRetry} className={quiet}>
                                    {t("connect.retryInstalled")}
                                </button>
                            </>
                        )}
                    </div>
                </section>

                {compact ? null : (
                <aside aria-label={t("onboard.status")} className="flex flex-col gap-3 rounded-2xl bg-muted/40 p-4">
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span aria-hidden="true" className="icon-[solar--shield-check-linear] size-3.5" />
                        {t("onboard.status")}
                        <span className="ml-auto tabular-nums">
                            {doneCount}/{steps.length}
                        </span>
                    </div>
                    {relevant.length ? (
                        <ul className="m-0 flex list-none flex-col gap-1 p-0">
                            {relevant.map((command) => (
                                <li key={command.name} className="flex items-center gap-2 rounded-lg bg-background/70 px-2 py-1 text-[11px]">
                                    <span className={`size-1.5 shrink-0 rounded-full ${command.state === "ok" ? "bg-emerald-500" : command.state === "missing" ? "bg-muted-foreground/40" : "bg-amber-500"}`} />
                                    <span className="font-mono">{command.name}</span>
                                    <span className="ml-auto truncate text-[10px] text-muted-foreground" title={t(`connect.commandState.${command.state}`)}>
                                        {t(`connect.commandState.${command.state}`)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                    <div className="m-0 flex flex-col gap-0.5 font-mono text-[10px] break-all text-muted-foreground/80">
                        {found ? (
                            <>
                                <span className="text-emerald-600 dark:text-emerald-400">glab {found.version || "?"}</span>
                                <span>{found.file}</span>
                            </>
                        ) : (
                            <>
                                <span>v{deps.version}</span>
                                {diagnosis ? <span className="line-clamp-3">{diagnosis}</span> : null}
                            </>
                        )}
                    </div>
                </aside>
                )}
            </div>
        </div>
    );
}