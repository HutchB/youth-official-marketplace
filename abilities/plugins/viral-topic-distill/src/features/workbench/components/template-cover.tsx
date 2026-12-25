import type { ReactElement } from "react";
import type { TemplateEntry } from "../../../domain/types";
import type { WorkbenchStore } from "../services/store";
import { SmartImage } from "../../../shared/components/smart-image";
import { coverFor } from "../../../assets/covers/index";

const PLATFORM_LABELS: Record<string, string> = {
  generic: "通用结构",
  xiaohongshu: "小红书",
  tiktok: "TikTok",
  instagram: "Instagram",
};

const GENERIC_MOCK: Record<string, { accent: string; rows: Array<{ w: string; h: number; label?: string }> }> = {
  viewpoint: { accent: "#ff7454", rows: [{ w: "70%", h: 14, label: "主张" }, { w: "92%", h: 7 }, { w: "86%", h: 7 }, { w: "60%", h: 7 }, { w: "48%", h: 22, label: "结论" }] },
  comparison: { accent: "#7c4dff", rows: [{ w: "46%", h: 44, label: "A" }, { w: "46%", h: 44, label: "B" }, { w: "82%", h: 8 }, { w: "64%", h: 8 }] },
  "curated-list": { accent: "#4fd1c5", rows: [{ w: "80%", h: 12, label: "01" }, { w: "80%", h: 12, label: "02" }, { w: "80%", h: 12, label: "03" }, { w: "52%", h: 8 }] },
  "step-guide": { accent: "var(--primary)", rows: [{ w: "72%", h: 12, label: "①" }, { w: "72%", h: 12, label: "②" }, { w: "72%", h: 12, label: "③" }, { w: "44%", h: 8 }] },
  "commerce-sell": { accent: "#ff2b83", rows: [{ w: "60%", h: 36, label: "商品" }, { w: "88%", h: 8 }, { w: "72%", h: 8 }, { w: "72%", h: 16, label: "立即了解" }] },
};

export function TemplateCover({ template, store }: { template: TemplateEntry; store: WorkbenchStore }): ReactElement {
  const label = PLATFORM_LABELS[template.platform] ?? template.platform;
  const fallback = coverFor(template.id, template.platform);
  const preview = template.previews[0];
  const mock = GENERIC_MOCK[template.id];
  return (
    <div className="relative aspect-[4/3] overflow-hidden bg-[#10162b]">
      <SmartImage store={store} src={preview || fallback} fallbackSrc={fallback} alt={template.name} loading="lazy" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/10" />
      {mock ? (
        <div className="absolute inset-4 flex flex-col justify-center gap-2 overflow-hidden rounded-xl border border-white/20 bg-black/45 p-3 shadow-lg">
          <div className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-full" style={{ background: mock.accent }} />
            <span className="text-[11px] font-bold tracking-wide text-white/70 uppercase">{template.nameEn || template.id}</span>
          </div>
          <div className={template.id === "comparison" || template.id === "commerce-sell" ? "flex gap-2" : "flex flex-col gap-1.5"}>
            {mock.rows.map((row, i) => (
              <div key={i} className="flex min-w-0 items-center justify-center overflow-hidden rounded-md px-1" style={{ width: row.w, height: row.h + 10, background: i >= mock.rows.length - 2 && template.id === "commerce-sell" ? mock.accent : "rgba(255,255,255,0.88)" }}>
                {row.label ? <span className="max-w-full truncate text-center text-[11px] leading-none font-extrabold whitespace-nowrap" style={{ color: template.id === "commerce-sell" && i === mock.rows.length - 1 ? "#fff" : "#111827" }}>{row.label}</span> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <div className="absolute inset-x-0 bottom-0 p-3 text-white">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold">{label}</span>
          {template.categories?.slice(0, 2).map((c) => <span key={c} className="rounded-full bg-black/40 px-2 py-0.5 text-[11px]">{c}</span>)}
        </div>
        <div className="line-clamp-2 text-[13.5px] leading-snug font-extrabold drop-shadow">{template.name}</div>
      </div>
    </div>
  );
}
