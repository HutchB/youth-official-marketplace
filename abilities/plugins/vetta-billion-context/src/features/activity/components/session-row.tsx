import { useTranslation } from "@vetta-org/plugin-sdk";
import { type ReactElement } from "react";
import type { ProxySession } from "../../../domain/proxy-activity";
import { Icon } from "../../../shared/components/icon";
import { countKey } from "../../../shared/formatters/count-key";
import { formatTokenCount } from "../../../shared/formatters/token-count";

/**
 * One conversation the proxy handled. The bar is the model's context window:
 * the solid part is what the model receives now, the striped part is what has
 * been folded away and would otherwise be sent as well.
 */
export function SessionRow({ session }: { session: ProxySession }): ReactElement {
  const { t } = useTranslation();
  const contextWindow = session.contextWindow;
  const used = contextWindow ? Math.min(1, session.contextTokens / contextWindow) : 0;
  const folded = contextWindow ? Math.min(1 - used, session.foldedTokens / contextWindow) : 0;
  const facts = [
    contextWindow
      ? t("activity.session.context", { used: formatTokenCount(session.contextTokens), window: formatTokenCount(contextWindow) })
      : t("activity.session.contextNoWindow", { used: formatTokenCount(session.contextTokens) }),
    ...(session.foldedTokens > 0 ? [t("activity.session.folded", { count: formatTokenCount(session.foldedTokens) })] : []),
    t(countKey("activity.session.compressions", session.compressions), { count: session.compressions }),
    t(countKey("activity.session.requests", session.requests), { count: session.requests })
  ];
  return (
    <li className="rounded-lg px-3 py-3 transition-colors hover:bg-[var(--bc-wash)]">
      <div className="flex items-center justify-between gap-4">
        <p className="min-w-0 truncate text-[13px] font-medium text-foreground">{session.title ?? t("activity.session.untitled")}</p>
        {session.model ? (
          <span className="bc-inset shrink-0 px-1.5 py-0.5 text-[11px] text-muted-foreground">{session.model}</span>
        ) : null}
      </div>
      {contextWindow ? (
        <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-[var(--bc-well)]" aria-hidden="true">
          <span className="bg-primary" style={{ width: `${used * 100}%` }} />
          <span className="bc-stripes" style={{ width: `${folded * 100}%` }} />
        </div>
      ) : null}
      <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
        <Icon name="compress" className="size-3" />
        <span>{facts.join(" · ")}</span>
      </p>
    </li>
  );
}
