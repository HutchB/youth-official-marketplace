import { useTranslation } from "@vetta-org/plugin-sdk";
import { useEffect, type ReactElement } from "react";
import type { BillionContext } from "../../../billion-context";
import { countSwitchedOn } from "../../../domain/provider-routing";
import { ActivitySection } from "../../activity/components/activity-section";
import { ProviderList } from "../../providers/components/provider-list";
import { useGatewayProviders } from "../../providers/hooks/use-gateway-providers";
import { AttributionNotice } from "../../service/components/attribution-notice";
import { ServiceSection } from "../../service/components/service-section";
import { useServiceStatus } from "../../service/hooks/use-service-status";

/**
 * The plugin's own page: the service, what it has done, and the providers it
 * compresses for, top to bottom. Sections are set apart by space alone.
 */
export function BillionContextWorkspaceView({ billionContext }: { billionContext: BillionContext }): ReactElement {
  const { t } = useTranslation();
  const service = useServiceStatus(billionContext);
  const gateway = useGatewayProviders(billionContext);
  const serviceReady = service.status?.phase === "ready";

  // The host header is the window's drag region and already shows a title; name the page there instead of stacking a second bar.
  useEffect(() => {
    billionContext.setWorkspaceHeader({ title: "%view.label%" });
    return () => billionContext.setWorkspaceHeader(null);
  }, [billionContext]);

  return (
    <div className="bc-root h-full overflow-y-auto bg-background">
      <div className="mx-auto max-w-4xl space-y-7 px-6 py-8">
        <header className="space-y-1.5">
          <h1 className="text-[15px] font-semibold tracking-tight text-foreground">{t("view.heading")}</h1>
          <p className="max-w-2xl text-[12px] leading-relaxed text-muted-foreground">{t("view.lead")}</p>
        </header>
        <ServiceSection
          status={service.status}
          busy={service.busy}
          error={service.error}
          switchedOn={countSwitchedOn(gateway.providers ?? [])}
          onStart={() => void service.run("error.start", () => billionContext.startService())}
          onStop={() => void service.run("error.stop", () => billionContext.stopService())}
          onRestart={() => void service.run("error.restart", () => billionContext.restartService())}
        />
        <ProviderList
          providers={gateway.providers}
          serviceReady={serviceReady}
          loadError={gateway.loadError}
          switchError={gateway.switchError}
          switching={gateway.switching}
          onSwitch={(providerId, enabled) => void gateway.setEnabled(providerId, enabled)}
        />
        <ActivitySection billionContext={billionContext} serviceReady={serviceReady} />
        <AttributionNotice onOpen={(url) => void billionContext.openLink(url)} />
      </div>
    </div>
  );
}
