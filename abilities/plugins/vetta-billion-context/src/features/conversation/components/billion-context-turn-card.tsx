import { useTranslation } from "@vetta-org/plugin-sdk";
import { type ReactElement } from "react";
import type { BillionContext } from "../../../billion-context";
import { countSwitchedOn } from "../../../domain/provider-routing";
import { Icon } from "../../../shared/components/icon";
import { StatusDot } from "../../../shared/components/status-dot";
import { countKey } from "../../../shared/formatters/count-key";
import { formatTokenCount } from "../../../shared/formatters/token-count";
import { useProxyActivity } from "../../activity/hooks/use-proxy-activity";
import { useGatewayProviders } from "../../providers/hooks/use-gateway-providers";
import { useServiceStatus } from "../../service/hooks/use-service-status";

/**
 * The conversation's compression summary. It sits under the messages and fills
 * the conversation column: a borderless bento panel with one primary metric
 * (net tokens saved) and four quieter readings (compressions, cache hit,
 * requests, conversations). ACP markers are injected into the assistant stream
 * by the proxy as Markdown callouts; this card is the stable at-a-glance summary.
 */
export function BillionContextTurnCard({ billionContext }: { billionContext: BillionContext }): ReactElement | null {
  const { t } = useTranslation();
  const { status } = useServiceStatus(billionContext);
  const { providers } = useGatewayProviders(billionContext);
  const ready = status?.phase === "ready";
  const switchedOn = countSwitchedOn(providers ?? []);
  const { activity } = useProxyActivity(billionContext, ready && switchedOn > 0);
  if (!ready || switchedOn === 0) return null;

  const folds = activity?.compressions ?? 0;
  const requests = activity?.requests ?? 0;
  const hasTraffic = activity !== undefined && (requests > 0 || folds > 0);
  const netSaved = activity?.netSavedTokens ?? 0;
  const grossSaved = activity?.savedTokens ?? 0;
  const cacheHit = Math.max(0, Math.min(100, activity?.cacheHitPercent ?? 0));
  const sessions = activity?.sessions ?? 0;

  return (
    <div className="bc-root bc-turn-root w-full pb-4 pt-1">
      <section className="bc-turn-panel" aria-label="Billion Context">
        <header className="bc-turn-head">
          <div className="bc-turn-identity">
            <span className="bc-turn-mark">
              <Icon name="compress" className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="bc-turn-title-row">
                <span className="bc-turn-title">Billion Context</span>
                <span className="bc-turn-pill">
                  <StatusDot tone="good" />
                  {t("turnCard.status")}
                </span>
              </div>
              <p className="bc-turn-sub">
                {t(countKey("turnCard.activeProviders", switchedOn), { count: switchedOn })}
                <span aria-hidden="true"> · </span>
                {t("turnCard.autoHint")}
              </p>
            </div>
          </div>
          <button type="button" className="bc-turn-open" onClick={() => billionContext.openWorkspace()}>
            {t("turnCard.open")}
            <Icon name="arrowRight" className="size-3.5" />
          </button>
        </header>

        {hasTraffic ? (
          <div className="bc-turn-bento">
            <div className="bc-turn-hero">
              <div className="bc-turn-hero-head">
                <span className="bc-turn-hero-icon">
                  <Icon name="saved" className="size-3.5" />
                </span>
                <span className="bc-turn-hero-label">{t("turnCard.netLabel")}</span>
              </div>
              <p className="bc-turn-hero-value">
                {formatTokenCount(netSaved)}
                <span className="bc-turn-hero-unit">Token</span>
              </p>
              <p className="bc-turn-hero-foot">
                {t(countKey("turnCard.heroMeta", folds), { tokens: formatTokenCount(grossSaved), count: folds })}
              </p>
              <span className="bc-turn-hero-mark" aria-hidden="true">
                <Icon name="compress" />
              </span>
            </div>

            <div className="bc-turn-stats">
              <div className="bc-turn-stat">
                <span className="bc-turn-stat-label">{t("turnCard.foldsLabel")}</span>
                <p className="bc-turn-stat-value">{folds}</p>
                <p className="bc-turn-stat-hint">{t("turnCard.foldsHint")}</p>
              </div>

              <div className="bc-turn-stat">
                <span className="bc-turn-stat-label">{t("turnCard.cacheLabel")}</span>
                <p className="bc-turn-stat-value">{Math.round(cacheHit)}%</p>
                <span className="bc-turn-stat-meter" aria-hidden="true">
                  <span style={{ width: `${cacheHit}%` }} />
                </span>
                <p className="bc-turn-stat-hint">{t("turnCard.cacheHint")}</p>
              </div>

              <div className="bc-turn-stat">
                <span className="bc-turn-stat-label">{t("turnCard.requestsLabel")}</span>
                <p className="bc-turn-stat-value">{requests}</p>
                <p className="bc-turn-stat-hint">{t("turnCard.requestsHint")}</p>
              </div>

              <div className="bc-turn-stat">
                <span className="bc-turn-stat-label">{t("turnCard.sessionsLabel")}</span>
                <p className="bc-turn-stat-value">{sessions}</p>
                <p className="bc-turn-stat-hint">{t("turnCard.sessionsHint")}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="bc-turn-idle">
            <span className="bc-turn-idle-icon">
              <Icon name="compress" className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium text-foreground">{t("turnCard.idle")}</p>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">{t("turnCard.idleHint")}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
