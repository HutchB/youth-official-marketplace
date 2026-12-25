import type { ReactElement } from "react";

export function LogoMark({ className = "size-8" }: { className?: string }): ReactElement {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="vt-brand-logo-gradient" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="512" y2="512">
          <stop stopColor="#FF7454" />
          <stop offset="0.5" stopColor="#FF2B83" />
          <stop offset="1" stopColor="#D900DE" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="104" fill="url(#vt-brand-logo-gradient)" />
      <g transform="translate(43.29 92.9) scale(2.16)" fill="#FFFFFF" fillRule="evenodd">
        <path d="M78.59 16.4C88.52 21.07 95.52 27.49 101 37C105.72 46.77 107.56 55.77 106.56 66.63C104.85 77.15 100.01 86.26 93.37 94.5C84.06 101.95 74.78 106.95 63 109C56.28 109.41 50.48 108.8 44 107C43.01 106.34 42.02 105.68 41 105C41 96.42 41 87.84 41 79C43.97 79.99 46.94 80.98 50 82C56.29 83.12 60.93 83.09 67 81C72.15 78.27 74.92 74.93 78 70C79.62 63.5 79.75 58 77.37 51.69C74.91 47.87 72.72 45.59 69 43C62.75 40.5 57.65 40.37 51 41C45.8 42.8 43.55 44.33 40.06 48.56C37.01 53.65 36.85 57.08 36.79 62.96C36.77 64.62 36.75 66.28 36.73 68C36.71 69.8 36.7 71.6 36.68 73.45C36.66 75.29 36.64 77.13 36.62 79.02C36.56 83.91 36.51 88.8 36.46 93.68C36.41 98.67 36.36 103.66 36.3 108.64C36.2 118.43 36.09 128.22 36 138C35.67 138.33 35.34 138.66 35 139C26.75 139 18.5 139 10 139C9 138 9 138 8.44 134.9C7.82 128.12 7.83 121.39 7.83 114.58C7.82 113.09 7.82 111.6 7.82 110.07C7.81 106.92 7.81 103.78 7.81 100.63C7.81 95.85 7.79 91.06 7.77 86.28C7.77 83.22 7.77 80.15 7.77 77.08C7.76 75.67 7.75 74.25 7.74 72.79C7.78 58.73 8.98 45.36 16.75 33.28C24.13 23.41 33.52 18.07 45 14C56.17 11.21 67.91 12.31 78.59 16.4Z" />
        <path d="M164.04 17.43C172.73 22.52 178.83 28.35 184 37C188.91 48 190.56 58.58 188.35 70.49C185.24 81.61 179.61 90.51 170.81 98C161.49 104.65 151.18 108.01 139.81 108.38C128.68 108.19 119.65 105.1 110.45 98.89C106.98 96.22 103.96 93.23 101 90C102.25 86.87 103.58 83.76 105 80.69C109.1 71.08 109.67 62.37 109 52C107.79 46.71 106.26 42.52 103.81 37.69C102 34 102 34 102 29C110.42 20.73 119.28 15.42 130.81 12.57C142.43 11.31 153.32 12.41 164.04 17.43ZM125 43C121.01 47.06 118.14 50.38 117 56C116.5 62.11 117.36 66.48 120 72C123.51 76.77 126.46 79.84 132 82C137.67 83.42 141.79 83.29 147.5 81.94C153.6 79.31 157.03 75.67 160.93 70.38C162.65 64.93 162.61 59.66 162 54C159.72 47.54 156.48 44.05 151 40C141.63 36.26 132.99 36.41 125 43Z" />
      </g>
    </svg>
  );
}

export type IconName =
| "history"
  | "settings"
  | "copy"
  | "download"
  | "refresh"
  | "star"
  | "starOn"
  | "external"
  | "image"
  | "video"
  | "close"
  | "wrench"
  | "chevron"
  | "check"
  | "spark"
  | "play"
  | "home"
  | "plus"
  | "duplicate"
  | "arrowUp"
  | "arrowDown"
  | "trash"
  | "alignLeft"
  | "alignCenter"
  | "alignRight"
  | "help"
  | "minus"
  | "undo"
  | "redo"
  | "fit"
  | "centerHorizontal"
  | "bold"
  | "eye"
  | "palette"
  | "crop"
  | "upload"
  | "layers"
  | "textBlock"
  | "save"
  | "more"
  | "cpu"
  | "arrowUpLeft"
  | "arrowUpRight"
  | "arrowDownLeft"
  | "arrowDownRight"
  | "arrowLeft"
  | "arrowRight"
  | "dot"
  | "loader";

const LUCIDE_KEYS: Record<IconName, string> = {
history: "undo-2",
  settings: "settings",
  copy: "copy",
  download: "download",
  refresh: "rotate-cw",
  star: "star",
  starOn: "star",
  external: "external-link",
  image: "image",
  video: "video",
  close: "x",
  wrench: "wrench",
  chevron: "chevron-down",
  check: "check",
  spark: "sparkles",
  play: "play",
  home: "house",
  plus: "plus",
  duplicate: "copy-plus",
  arrowUp: "arrow-up",
  arrowDown: "arrow-down",
  trash: "trash",
  alignLeft: "align-left",
  alignCenter: "align-center",
  alignRight: "align-right",
  help: "circle-question-mark",
  minus: "minus",
  undo: "undo-2",
  redo: "redo-2",
  fit: "maximize",
  centerHorizontal: "move-horizontal",
  bold: "bold",
  eye: "eye",
  palette: "palette",
  crop: "crop",
  upload: "upload",
  layers: "layers",
  textBlock: "text-cursor-input",
  save: "save",
  more: "ellipsis",
  cpu: "cpu",
  arrowUpLeft: "arrow-up-left",
  arrowUpRight: "arrow-up-right",
  arrowDownLeft: "arrow-down-left",
  arrowDownRight: "arrow-down-right",
  arrowLeft: "arrow-left",
  arrowRight: "arrow-right",
  dot: "circle",
  loader: "loader-circle",
};

const LUCIDE_BODIES: Partial<Record<string, string>> = {
  "align-center": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 12H7m12 6H5M21 6H3"/>`,
  "align-left": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12H3m14 6H3M21 6H3"/>`,
  "align-right": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12H9m12 6H7M21 6H3"/>`,
  "arrow-down": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 5v14m7-7l-7 7l-7-7"/>`,
  "arrow-up": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m5 12l7-7l7 7m-7 7V5"/>`,
  "bold": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>`,
  "check": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 6L9 17l-5-5"/>`,
  "chevron-down": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m6 9l6 6l6-6"/>`,
  "circle-question-mark": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3m.08 4h.01"/></g>`,
  "copy": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></g>`,
  "copy-plus": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M15 12v6m-3-3h6"/><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></g>`,
  "cpu": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12 20v2m0-20v2m5 16v2m0-20v2M2 12h2m-2 5h2M2 7h2m16 5h2m-2 5h2M20 7h2M7 20v2M7 2v2"/><rect width="16" height="16" x="4" y="4" rx="2"/><rect width="8" height="8" x="8" y="8" rx="1"/></g>`,
  "crop": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></g>`,
  "download": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12 15V3m9 12v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10l5 5l5-5"/></g>`,
  "ellipsis": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></g>`,
  "external-link": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 3h6v6m-11 5L21 3m-3 10v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>`,
  "eye": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M2.062 12.348a1 1 0 0 1 0-.696a10.75 10.75 0 0 1 19.876 0a1 1 0 0 1 0 .696a10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></g>`,
  "house": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></g>`,
  "image": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></g>`,
  "layers": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/></g>`,
  "maximize": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3"/>`,
  "minus": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14"/>`,
  "move-horizontal": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m18 8l4 4l-4 4M2 12h20M6 8l-4 4l4 4"/>`,
  "palette": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12 22a1 1 0 0 1 0-20a10 9 0 0 1 10 9a5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/></g>`,
  "play": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>`,
  "plus": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14m-7-7v14"/>`,
  "redo-2": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="m15 14l5-5l-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/></g>`,
  "rotate-cw": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></g>`,
  "save": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7M7 3v4a1 1 0 0 0 1 1h7"/></g>`,
  "settings": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0a2.34 2.34 0 0 0 3.319 1.915a2.34 2.34 0 0 1 2.33 4.033a2.34 2.34 0 0 0 0 3.831a2.34 2.34 0 0 1-2.33 4.033a2.34 2.34 0 0 0-3.319 1.915a2.34 2.34 0 0 1-4.659 0a2.34 2.34 0 0 0-3.32-1.915a2.34 2.34 0 0 1-2.33-4.033a2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/></g>`,
  "sparkles": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4m2-2h-4"/><circle cx="4" cy="20" r="2"/></g>`,
  "star": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>`,
  "text-cursor-input": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 20h-1a2 2 0 0 1-2-2a2 2 0 0 1-2 2H6m7-12h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7m-8 0H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1m1-4h1a2 2 0 0 1 2 2a2 2 0 0 1 2-2h1M9 6v12"/>`,
  "trash": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 11v6m4-6v6m5-11v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>`,
  "undo-2": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/></g>`,
  "upload": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v12m5-7l-5-5l-5 5m14 7v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>`,
  "video": `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="m16 13l5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect width="14" height="12" x="2" y="6" rx="2"/></g>`,
  "wrench": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>`,
  "x": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 6L6 18M6 6l12 12"/>`,
  "arrow-up-left": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 17V7h10m0 10L7 7"/>`,
  "arrow-up-right": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h10v10M7 17L17 7"/>`,
  "arrow-down-left": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 7L7 17m10 0H7V7"/>`,
  "arrow-down-right": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m7 7l10 10m0-10v10H7"/>`,
  "arrow-left": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m12 19l-7-7l7-7m7 7H5"/>`,
  "arrow-right": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14m-7-7l7 7l-7 7"/>`,
  "circle": `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/>`,
  "loader-circle": `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 1 1-6.219-8.56"/>`,
};

export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }): ReactElement {
  const key = LUCIDE_KEYS[name];
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: LUCIDE_BODIES[key] ?? "" }} />
  );
}
