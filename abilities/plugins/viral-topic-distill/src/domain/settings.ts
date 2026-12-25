import type { CollectInput } from "./types";

export interface WorkbenchSettings {
  me: string;
  form: CollectInput;
  textModel: string;
  imageProvider: string;
  imageModel: string;
  videoProvider: string;
  videoModel: string;
  theme: "system" | "light" | "dark";
}

export const EMPTY_FORM: CollectInput = {
  keywords: "",
  channel: "",
  reddit: "",
  tiktokRange: "this-month",
  deep: true,
  xAccounts: "",
  xhsKeywords: "",
  douyinKeywords: "",
  wechatKeywords: "",
};

export const DEFAULT_SETTINGS: WorkbenchSettings = {
  me: "",
  form: EMPTY_FORM,
  textModel: "",
  imageProvider: "",
  imageModel: "",
  videoProvider: "",
  videoModel: "",
  theme: "system",
};

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function parseSettings(raw: unknown): WorkbenchSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_SETTINGS, form: { ...EMPTY_FORM } };
  const r = raw as Record<string, unknown>;
  const f = (r.form && typeof r.form === "object" ? r.form : {}) as Record<string, unknown>;
  return {
    me: text(r.me),
    form: {
      keywords: text(f.keywords),
      channel: text(f.channel),
      reddit: text(f.reddit),
      tiktokRange: text(f.tiktokRange, "this-month"),
      deep: typeof f.deep === "boolean" ? f.deep : true,
      xAccounts: text(f.xAccounts),
      xhsKeywords: text(f.xhsKeywords),
      douyinKeywords: text(f.douyinKeywords),
      wechatKeywords: text(f.wechatKeywords),
    },
    textModel: text(r.textModel),
    imageProvider: text(r.imageProvider),
    imageModel: text(r.imageModel),
    videoProvider: text(r.videoProvider),
    videoModel: text(r.videoModel),
    theme: r.theme === "light" || r.theme === "dark" ? r.theme : "system",
  };
}
