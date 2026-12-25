import { useTranslation } from "@vetta-org/plugin-sdk";
import { type ReactElement } from "react";
import { KERNEL_URL, PROJECT_URL } from "../../../constants";
import { Icon } from "../../../shared/components/icon";

/**
 * Billion Context is MIT licensed with an attribution term: a product surface that
 * uses it must say so and link to it. This notice is that statement.
 */
export function AttributionNotice({ onOpen }: { onOpen: (url: string) => void }): ReactElement {
  const { t } = useTranslation();
  const link = "bc-link";
  return (
    <footer className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
      <Icon name="link" className="mt-0.5 size-3" />
      <p>
        {t("attribution.prefix")}{" "}
        <a className={link} href={PROJECT_URL} onClick={(event) => { event.preventDefault(); onOpen(PROJECT_URL); }}>billion-context</a>
        {" "}{t("attribution.and")}{" "}
        <a className={link} href={KERNEL_URL} onClick={(event) => { event.preventDefault(); onOpen(KERNEL_URL); }}>acp-kernel</a>
        {t("attribution.suffix")}
      </p>
    </footer>
  );
}
