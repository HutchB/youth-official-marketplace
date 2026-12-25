import { useTranslation } from "@vetta-org/plugin-sdk";
import { type ReactElement } from "react";
import type { PluginGatewayProvider } from "../../../gateway-contract";
import { ProviderRow } from "./provider-row";

/** The providers already set up in Youth, each with the switch that compresses its long conversations. */
export function ProviderList({ providers, serviceReady, loadError, switchError, switching, onSwitch }: {
  providers: readonly PluginGatewayProvider[] | undefined;
  serviceReady: boolean;
  loadError: string | undefined;
  switchError: string | undefined;
  switching: { providerId: string; enabled: boolean } | undefined;
  onSwitch: (providerId: string, enabled: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <section className="space-y-3" aria-label={t("provider.title")}>
      <div>
        <h2 className="text-[14px] font-semibold text-foreground">{t("provider.title")}</h2>
        <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">{t("provider.subtitle")}</p>
      </div>
      {loadError ? <p className="text-[12px] leading-relaxed text-destructive" role="alert">{t("provider.loadFailed", { details: loadError })}</p> : null}
      {switchError ? <p className="text-[12px] leading-relaxed text-destructive" role="alert">{t("provider.switchFailed", { details: switchError })}</p> : null}
      <div className="bc-panel p-2">
        {providers && providers.length === 0 ? (
          <div className="px-3 py-5">
            <p className="text-[13px] font-medium text-foreground">{t("provider.empty.title")}</p>
            <p className="mt-1 max-w-xl text-[12px] leading-relaxed text-muted-foreground">{t("provider.empty.hint")}</p>
          </div>
        ) : null}
        {providers && providers.length > 0 ? (
          <ul className="space-y-0.5">
            {providers.map((provider) => (
              <ProviderRow
                key={provider.id}
                provider={provider}
                serviceReady={serviceReady}
                switchingTo={switching?.providerId === provider.id ? switching.enabled : undefined}
                disabled={switching !== undefined}
                onChange={(enabled) => onSwitch(provider.id, enabled)}
              />
            ))}
          </ul>
        ) : null}
      </div>
      <p className="max-w-2xl text-[11px] leading-relaxed text-muted-foreground">{t("provider.unlisted")}</p>
    </section>
  );
}
