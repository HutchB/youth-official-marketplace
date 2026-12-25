import { useTranslation } from "@vetta-org/plugin-sdk";
import type { PluginServiceStatus } from "@vetta-org/plugin-sdk";
import { type ReactElement } from "react";
import { Button } from "../../../shared/components/button";
import { Icon } from "../../../shared/components/icon";
import { StatusDot } from "../../../shared/components/status-dot";
import { countKey } from "../../../shared/formatters/count-key";
import { canStartFrom, isInTransition, phaseTone } from "../service-phase";

/**
 * The local service: what state it is in and the controls that change it.
 * While it is down, switched-on providers are not compressed, so that is said here.
 */
export function ServiceSection({ status, busy, error, switchedOn, onStart, onStop, onRestart }: {
  status: PluginServiceStatus | undefined;
  busy: boolean;
  error: string | undefined;
  /** How many providers have their switch on. */
  switchedOn: number;
  onStart: () => void;
  onStop: () => void;
  onRestart: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const phase = status?.phase;
  const working = busy || (phase !== undefined && isInTransition(phase));
  const stopped = phase !== undefined && canStartFrom(phase);
  return (
    <section className="bc-panel p-5" aria-label={t("service.title")}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="bc-inset flex size-9 shrink-0 items-center justify-center text-muted-foreground">
            <Icon name="server" className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="text-[14px] font-semibold text-foreground">{t("service.title")}</h2>
              {status && phase ? (
                <span
                  className="bc-inset inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-foreground"
                  role="status"
                >
                  <StatusDot tone={phaseTone(phase)} working={working} />
                  {t(`service.phase.${phase}`)}
                </span>
              ) : null}
              {status?.installed ? (
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {t("service.version", { version: status.version.replace(/\+.*$/u, "") })}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">{t("service.subtitle")}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {stopped ? (
            <Button variant="primary" icon="play" onClick={onStart} disabled={working}>
              {t(status?.installed ? "service.start" : "service.install")}
            </Button>
          ) : null}
          {phase === "ready" ? (
            <>
              <Button icon="restart" onClick={onRestart} disabled={working}>{t("service.restart")}</Button>
              <Button variant="ghost" icon="stop" onClick={onStop} disabled={working}>{t("service.stop")}</Button>
            </>
          ) : null}
        </div>
      </div>

      {stopped && switchedOn > 0 ? (
        <p className="bc-inset mt-4 flex items-start gap-2 px-3 py-2 text-[12px] leading-relaxed text-foreground" role="status">
          <span className="mt-0.5 text-amber-500"><Icon name="info" className="size-3.5" /></span>
          {t(countKey("service.directNotice", switchedOn), { count: switchedOn })}
        </p>
      ) : null}
      {phase === "failed" && status?.message ? (
        <p className="mt-4 text-[12px] leading-relaxed text-red-600 dark:text-red-400" role="alert">{status.message}</p>
      ) : null}
      {error ? (
        <p className="mt-4 text-[12px] leading-relaxed text-red-600 dark:text-red-400" role="alert">
          {t("service.actionFailed", { details: error })}
        </p>
      ) : null}
      {status?.recentOutput ? (
        <details className="mt-4 text-[12px] text-muted-foreground">
          <summary className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-[var(--bc-wash)] hover:text-foreground">
            <Icon name="diagnostics" className="size-3.5" />
            {t("service.diagnostics")}
          </summary>
          <pre className="bc-inset mt-2 max-h-44 overflow-auto whitespace-pre-wrap p-3 font-mono text-[11px] leading-relaxed">{status.recentOutput}</pre>
        </details>
      ) : null}
    </section>
  );
}
