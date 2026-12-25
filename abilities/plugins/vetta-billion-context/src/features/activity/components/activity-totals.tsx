import { useTranslation } from "@vetta-org/plugin-sdk";
import { type ReactElement } from "react";
import type { ProxyActivity } from "../../../domain/proxy-activity";
import { Icon, type IconName } from "../../../shared/components/icon";
import { formatTokenCount } from "../../../shared/formatters/token-count";

const STATS: ReadonlyArray<{ key: string; icon: IconName }> = [
  { key: "sessions", icon: "sessions" },
  { key: "requests", icon: "requests" },
  { key: "compressions", icon: "compressions" },
  { key: "sent", icon: "sent" },
  { key: "saved", icon: "saved" }
];

/** The proxy's running totals. Saved tokens is the one highlighted tile. */
export function ActivityTotals({ activity }: { activity: ProxyActivity }): ReactElement {
  const { t } = useTranslation();
  const values: Record<string, string> = {
    sessions: String(activity.sessions),
    requests: String(activity.requests),
    compressions: String(activity.compressions),
    sent: formatTokenCount(activity.sentTokens),
    saved: formatTokenCount(activity.savedTokens)
  };
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {STATS.map(({ key, icon }) => {
        const saved = key === "saved";
        return (
          <div
            key={key}
            className={`flex flex-col-reverse rounded-lg px-3.5 py-3 ${saved ? "bg-[var(--bc-accent-soft)]" : "bg-[var(--bc-raised)]"}`}
          >
            <dt className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Icon name={icon} className="size-3.5" />
              {t(`activity.total.${key}`)}
            </dt>
            <dd className={`tabular-nums font-semibold ${saved ? "text-[26px] leading-none text-primary" : "text-[20px] leading-none text-foreground"}`}>
              {values[key]}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
