import { type ReactElement } from "react";

const ICONS = {
  compress: "icon-[solar--archive-minimalistic-linear]",
  server: "icon-[solar--server-square-linear]",
  play: "icon-[solar--play-circle-linear]",
  stop: "icon-[solar--stop-circle-linear]",
  restart: "icon-[solar--restart-linear]",
  dashboard: "icon-[solar--presentation-graph-linear]",
  arrowRight: "icon-[solar--alt-arrow-right-linear]",
  sessions: "icon-[solar--chat-round-dots-linear]",
  requests: "icon-[solar--send-square-linear]",
  compressions: "icon-[solar--minimize-square-3-linear]",
  sent: "icon-[solar--document-text-linear]",
  document: "icon-[solar--document-text-linear]",
  saved: "icon-[solar--bolt-circle-linear]",
  diagnostics: "icon-[solar--code-circle-linear]",
  link: "icon-[solar--link-linear]",
  info: "icon-[solar--info-circle-linear]",
  back: "icon-[solar--alt-arrow-left-linear]",
  refresh: "icon-[solar--refresh-linear]",
  clock: "icon-[solar--clock-circle-linear]",
  money: "icon-[solar--dollar-minimalistic-linear]",
  cache: "icon-[solar--layers-minimalistic-linear]",
  graph: "icon-[solar--graph-up-linear]",
  protocol: "icon-[solar--password-minimalistic-input-linear]"
} as const;

export type IconName = keyof typeof ICONS;

/** Solar linear icon. The concrete class strings live here so Tailwind can see every literal. */
export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }): ReactElement {
  return <i aria-hidden="true" className={`${ICONS[name]} ${className} inline-block shrink-0`} />;
}
