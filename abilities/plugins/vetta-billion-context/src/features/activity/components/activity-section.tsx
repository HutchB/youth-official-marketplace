import { useTranslation } from "@vetta-org/plugin-sdk";
import { type ReactElement } from "react";
import type { BillionContext } from "../../../billion-context";
import { Button } from "../../../shared/components/button";
import { useProxyActivity } from "../hooks/use-proxy-activity";
import { ActivityTotals } from "./activity-totals";
import { SessionRow } from "./session-row";

/** What the proxy has actually done: its totals, its most recent conversations, and the way to its own dashboard. */
export function ActivitySection({ billionContext, serviceReady }: { billionContext: BillionContext; serviceReady: boolean }): ReactElement {
  const { t } = useTranslation();
  const { activity, error } = useProxyActivity(billionContext, serviceReady);
  return (
    <section className="space-y-3" aria-label={t("activity.title")}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-semibold text-foreground">{t("activity.title")}</h2>
          <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">{t("activity.subtitle")}</p>
        </div>
        {serviceReady ? (
          <Button
            icon="dashboard"
            onClick={() => void billionContext.openDashboard().catch((reason: unknown) => billionContext.reportError("error.dashboard", reason))}
          >
            {t("activity.openDashboard")}
          </Button>
        ) : null}
      </div>
      {serviceReady ? null : (
        <p className="bc-inset max-w-2xl px-3 py-2 text-[12px] leading-relaxed text-muted-foreground">{t("activity.stopped")}</p>
      )}
      {error ? <p className="text-[12px] leading-relaxed text-destructive" role="alert">{t("activity.loadFailed", { details: error })}</p> : null}
      {activity && activity.sessions === 0 ? (
        <p className="bc-inset max-w-2xl px-3 py-2 text-[12px] leading-relaxed text-muted-foreground">{t("activity.empty")}</p>
      ) : null}
      {activity && activity.sessions > 0 ? (
        <div className="space-y-4">
          <ActivityTotals activity={activity} />
          <div className="bc-panel px-2 py-3">
            <h3 className="px-3 pb-1 text-[12px] font-medium text-muted-foreground">{t("activity.recent")}</h3>
            <ul className="space-y-0.5">
              {activity.recent.map((session) => <SessionRow key={session.id} session={session} />)}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}
