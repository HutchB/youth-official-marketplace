import type { GenericTemplate, TemplateEntry } from "../domain/types";
import { GENERIC_TEMPLATES } from "./generic-templates.generated";
import { TEMPLATE_CATALOG } from "./templates.generated";
import { TEMPLATE_GUIDES } from "./template-guides.generated";

/** 把 5 个通用结构模板也折成同一张目录，供 UI 选择与检索。 */
function genericEntry(t: GenericTemplate): TemplateEntry {
  const lines = t.scenario.split("\n").map((line) => line.trim()).filter(Boolean);
  return {
    id: t.id,
    platform: "generic",
    name: t.title,
    nameEn: t.id,
    summary: lines.slice(0, 4).join(" ").slice(0, 180),
    summaryEn: lines.slice(0, 4).join(" ").slice(0, 180),
    useWhen: t.tags.slice(0, 6).join(" / "),
    instructions: t.scenario.slice(0, 900),
    output: "按该结构生成可编辑图文",
    previews: [],
    goals: t.tags,
    guide: t.scenario,
  };
}

function presetFor(t: TemplateEntry): { layout: string; palette: number } {
  const text = `${t.id} ${t.name} ${t.nameEn ?? ""} ${t.summary} ${(t.categories ?? []).join(" ")} ${t.goals.join(" ")}`.toLowerCase();
  let layout = "statement";
  if (/magazine|life-profile|news-brief|outfit-breakdown|story-timeline|人物生平|新闻/.test(text)) layout = "magazine";
  else if (/comparison|versus|compar|vs\b|对比|横评|比较/.test(text)) layout = "comparison";
  else if (/step|tutorial|how-to|steps|教程|步骤|手把手|流程|result-to-steps/.test(text)) layout = "steps";
  else if (/list|checklist|roundup|盘点|清单|合集|collection/.test(text)) layout = "list";
  else if (/quote|viewpoint|argument|explainer|观点|解读/.test(text)) layout = "quote";
  else if (/photo|lifestyle|behind|日常|生活|vlog|outfit/.test(text)) layout = "photo";
  else if (/commerce|product|sell|带货|种草|商品|review/.test(text)) layout = "steps";
  let hash = 0;
  for (let i = 0; i < t.id.length; i += 1) hash = (hash * 33 + t.id.charCodeAt(i)) >>> 0;
  return { layout, palette: hash % 8 };
}

export const ALL_TEMPLATES: readonly TemplateEntry[] = [
  ...GENERIC_TEMPLATES.map(genericEntry),
  ...TEMPLATE_CATALOG.map((t) => ({ ...t, guide: TEMPLATE_GUIDES[t.id] ?? "", ...presetFor(t) })),
];
