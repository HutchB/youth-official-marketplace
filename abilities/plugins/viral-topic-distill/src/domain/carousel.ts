import type { RemakePlan, TemplateEntry, Topic } from "./types";
import { COVER_RATIOS } from "./remake-text";

export type CarouselRatio = "3:4" | "4:5" | "9:16" | "1:1" | "16:9";

export interface TextBlock {
  id: string;
  type: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  fontWeight: number;
  fontFamily: string;
  color: string;
  align: "left" | "center" | "right";
  lineHeight: number;
  letterSpacing?: number;
  background?: string;
  radius?: number;
  padding?: number;
  opacity?: number;
}

export interface ImageBlock {
  id: string;
  type: "image";
  x: number;
  y: number;
  width: number;
  height: number;
  src: string;
  fit: "cover" | "contain";
  radius?: number;
  opacity?: number;
  prompt?: string;
  alt?: string;
  /** 裁剪焦点 0..1（0=左/上，1=右/下）与缩放倍数。 */
  focalX?: number;
  focalY?: number;
  zoom?: number;
  /** CSS 滤镜，例如 grayscale(1) / sepia(0.6) contrast(1.05)。 */
  filter?: string;
}

export type CarouselBlock = TextBlock | ImageBlock;

export interface CarouselPage {
  id: string;
  background: string;
  blocks: CarouselBlock[];
}

export interface CarouselDoc {
  id: string;
  title: string;
  ratio: CarouselRatio;
  width: number;
  height: number;
  templateId?: string;
  templateName?: string;
  pages: CarouselPage[];
  /** 解析原帖得到的参考图（最多 9 张），用于画布内并排对比；只读，不参与导出。 */
  referenceImages?: string[];
  updatedAt: number;
}

export interface CarouselPagePlan {
  heading: string;
  body?: string;
  bullets?: string[];
  imagePrompt?: string;
  layout?: "cover" | "statement" | "list" | "comparison" | "steps" | "quote" | "closing" | "magazine" | "news" | "photo";
}

export interface CarouselPlan {
  title?: string;
  subtitle?: string;
  pages: CarouselPagePlan[];
  caption?: string;
  hashtags?: string[];
}

export const RATIO_SIZES: Record<CarouselRatio, { width: number; height: number }> = {
  "3:4": { width: 1080, height: 1440 },
  "4:5": { width: 1080, height: 1350 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
};

/**
 * 切换画幅时把每页内容等比缩放到新画布并居中，避免旧尺寸的文字/图片在新比例下越界或被裁切。
 * 只缩放坐标、尺寸与字号/圆角/内边距，保持各块相对排布与文字换行比例。
 */
export function resizeCarouselDoc(doc: CarouselDoc, ratio: CarouselRatio): CarouselDoc {
  const size = RATIO_SIZES[ratio];
  const oldW = doc.width || size.width;
  const oldH = doc.height || size.height;
  if (oldW === size.width && oldH === size.height) return { ...doc, ratio };
  const factor = Math.min(size.width / oldW, size.height / oldH);
  const offsetX = (size.width - oldW * factor) / 2;
  const offsetY = (size.height - oldH * factor) / 2;
  const round = (value: number) => Math.round(value * 100) / 100;
  const pages = doc.pages.map((page) => ({
    ...page,
    blocks: page.blocks.map((block) => {
      const width = Math.max(32, Math.round(block.width * factor));
      const height = Math.max(24, Math.round(block.height * factor));
      const x = Math.round(Math.min(size.width - width, Math.max(0, block.x * factor + offsetX)));
      const y = Math.round(Math.min(size.height - height, Math.max(0, block.y * factor + offsetY)));
      const shared = {
        x,
        y,
        width,
        height,
        ...(block.radius !== undefined ? { radius: Math.max(0, Math.round(block.radius * factor)) } : {}),
      };
      if (block.type === "text") {
        return {
          ...block,
          ...shared,
          fontSize: Math.max(12, Math.round(block.fontSize * factor)),
          ...(block.letterSpacing !== undefined ? { letterSpacing: round(block.letterSpacing * factor) } : {}),
          ...(block.padding !== undefined ? { padding: Math.max(0, Math.round(block.padding * factor)) } : {}),
        };
      }
      return { ...block, ...shared };
    }),
  }));
  return { ...doc, ratio, width: size.width, height: size.height, pages };
}

let idCounter = 0;
export function blockId(prefix = "b"): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function emptyPage(background = "#f5f6f8", blocks: CarouselBlock[] = []): CarouselPage {
  return { id: blockId("p"), background, blocks };
}

export function newCarouselDoc(title: string, ratio: CarouselRatio = "3:4", template?: TemplateEntry): CarouselDoc {
  const size = RATIO_SIZES[ratio];
  return {
    id: blockId("doc"),
    title,
    ratio,
    width: size.width,
    height: size.height,
    templateId: template?.id,
    templateName: template?.name,
    pages: [emptyPage("#f5f6f8")],
    updatedAt: Date.now(),
  };
}

interface Theme {
  bg: string;
  ink: string;
  accent: string;
  accent2: string;
  soft: string;
  card: string;
  display: "serif" | "system";
}

/** 8 套编辑设计主题：高对比、克制用色、衬线/无衬线成对，避免稚嫩的默认配色。 */
const PALETTES: Theme[] = [
  { bg: "#f1ece3", ink: "#171513", accent: "#d9482b", accent2: "#1f3a5f", soft: "#e4dbcd", card: "#fbf8f2", display: "serif" },
  { bg: "#0c1424", ink: "#f4f6fb", accent: "#9be15d", accent2: "#6ea8ff", soft: "#17243c", card: "#131e32", display: "system" },
  { bg: "#f7f7f5", ink: "#131313", accent: "#e5482d", accent2: "#1f2937", soft: "#ecece7", card: "#ffffff", display: "serif" },
  { bg: "#e9efe6", ink: "#1f2a22", accent: "#c05a3a", accent2: "#496b52", soft: "#d9e4d8", card: "#f8faf6", display: "serif" },
  { bg: "#eef2ff", ink: "#111827", accent: "#1d4ed8", accent2: "#f59e0b", soft: "#dbe4ff", card: "#ffffff", display: "system" },
  { bg: "#16171a", ink: "#f5f1e8", accent: "#ff6b4a", accent2: "#f2c14e", soft: "#24262b", card: "#1e2025", display: "system" },
  { bg: "#fbf0f2", ink: "#2a1720", accent: "#9d2a54", accent2: "#f2a65a", soft: "#f2dbe1", card: "#fff8fa", display: "serif" },
  { bg: "#efe3d0", ink: "#182233", accent: "#1f3a5f", accent2: "#c4552d", soft: "#e3d3bb", card: "#f7efe3", display: "serif" },
];

export function paletteFor(seed: string): Theme {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTES[hash % PALETTES.length]!;
}

function layoutKindFor(template?: TemplateEntry, page?: CarouselPagePlan): CarouselPagePlan["layout"] {
  if (page?.layout) return page.layout;
  if (template?.layout && ["cover", "statement", "list", "comparison", "steps", "quote", "closing", "magazine", "news", "photo"].includes(template.layout)) {
    return template.layout as CarouselPagePlan["layout"];
  }
  const text = `${template?.id ?? ""} ${template?.name ?? ""} ${template?.summary ?? ""} ${template?.useWhen ?? ""} ${(template?.goals ?? []).join(" ")} ${(template?.categories ?? []).join(" ")}`.toLowerCase();
  if (/comparison|对比|横评|比较/.test(text)) return "comparison";
  if (/step-guide|步骤|教程|手把手|流程/.test(text)) return "steps";
  if (/curated-list|清单|合集|盘点|列表/.test(text)) return "list";
  if (/commerce-sell|带货|种草|商品/.test(text)) return "steps";
  if (/magazine|人物生平|life-profile|新闻|news|brief/.test(text)) return "magazine";
  if (/quote|观点|argument|explainer|viewpoint/.test(text)) return "quote";
  if (/photo|日常|生活|lifestyle|behind-the-scenes|人物/.test(text)) return "photo";
  return "statement";
}

export function textBlock(patch: Partial<TextBlock> & { text: string }): TextBlock {
  return {
    id: blockId("t"),
    type: "text",
    x: 80,
    y: 120,
    width: 920,
    height: 160,
    fontSize: 52,
    fontWeight: 700,
    fontFamily: "system",
    color: "#11141a",
    align: "left",
    lineHeight: 1.35,
    ...patch,
  };
}

export function imageBlock(patch: Partial<ImageBlock> & { x: number; y: number; width: number; height: number }): ImageBlock {
  return {
    id: blockId("i"),
    type: "image",
    src: "",
    fit: "cover",
    ...patch,
  };
}

const KICKERS: Record<string, string> = {
  cover: "FEATURE · 专题",
  statement: "FIELD NOTES · 笔记",
  list: "CHECKLIST · 清单",
  steps: "PLAYBOOK · 方法",
  comparison: "SIDE BY SIDE · 对比",
  quote: "PERSPECTIVE · 观点",
  closing: "TAKEAWAY · 行动",
  photo: "STORY · 记录",
};

function kickerBlock(kicker: string, palette: Theme, x: number, y: number, width: number): TextBlock {
  return textBlock({ text: kicker, x, y, width, height: 30, fontSize: 20, fontWeight: 800, fontFamily: "system", color: palette.accent, lineHeight: 1.2, letterSpacing: 2.4 });
}

function ruleBlock(palette: Theme, x: number, y: number, width = 56, height = 5): TextBlock {
  return textBlock({ text: "", x, y, width, height, fontSize: 1, color: palette.accent, background: palette.accent, lineHeight: 1 });
}

function footerBlock(palette: Theme, W: number, H: number, index: number, pad: number, label = ""): TextBlock {
  const n = String(index + 1).padStart(2, "0");
  return textBlock({
    text: `${n}${label ? ` · ${label}` : ""}`,
    x: pad,
    y: H - pad - 22,
    width: W - pad * 2,
    height: 28,
    fontSize: 20,
    fontWeight: 700,
    fontFamily: "system",
    color: palette.ink,
    opacity: 0.5,
    letterSpacing: 1.4,
    lineHeight: 1.2,
  });
}

/** 根据页面计划生成一页可编辑版式：统一页边距、字阶与强调色，避免大块空白与模板腔。 */
export function buildPageFromPlan(plan: CarouselPagePlan, index: number, size: { width: number; height: number }, palette: Theme = PALETTES[0]!, template?: TemplateEntry): CarouselPage {
  const W = size.width;
  const H = size.height;
  const pad = Math.round(W * 0.066);
  const innerW = W - pad * 2;
  const displayFont = palette.display;
  const bodyFont = "system";
  const layout = index === 0 && (!plan.layout || plan.layout === "cover") ? "cover" : layoutKindFor(template, plan);
  const blocks: CarouselBlock[] = [];
  const base = { fontFamily: bodyFont, color: palette.ink };
  const title = plan.heading || `第 ${index + 1} 页`;
  const body = (plan.body ?? "").trim();
  const bullets = plan.bullets ?? [];
  const bulletText = bullets.length ? bullets.map((b) => `• ${b.replace(/^[•·\-\d.、)\s]+/, "")}`).join("\n") : "";
  const bodyOrBullets = body || bulletText;
  const hasImage = Boolean(plan.imagePrompt);
  const footer = footerBlock(palette, W, H, index, pad, template?.name ? "" : "爆款选题");

  if (layout === "cover") {
    blocks.push(
      kickerBlock(`SPECIAL ISSUE · ${String(index + 1).padStart(2, "0")}`, palette, pad, pad, innerW),
      textBlock({ ...base, text: body || (bullets.join(" · ") || "把这一页换成你的主题与核心收益"), x: pad, y: Math.round(H * 0.455), width: Math.round(innerW * 0.88), height: Math.round(H * 0.11), fontSize: Math.round(W * 0.032), fontWeight: 500, lineHeight: 1.55, opacity: 0.78 }),
      ruleBlock(palette, pad, Math.round(H * 0.445)),
      footer,
    );
    blocks.splice(1, 0, textBlock({ ...base, text: title, x: pad, y: pad + 62, width: innerW, height: Math.round(H * 0.30), fontSize: Math.round(W * 0.08), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.06, letterSpacing: -1.2 }));
    blocks.push(imageBlock({ x: pad, y: Math.round(H * 0.59), width: innerW, height: H - Math.round(H * 0.59) - pad - 56, prompt: plan.imagePrompt, radius: 28, alt: "封面图" }));
    return { ...emptyPage(palette.bg), blocks };
  }

  if (layout === "steps") {
    const steps = (bullets.length ? bullets : body.split(/\n/)).map((x) => x.replace(/^\d+[.、)]\s*/, "").trim()).filter(Boolean).slice(0, 5);
    const top = Math.round(H * 0.24);
    const avail = H - top - pad - 56;
    const gap = 16;
    const rowH = Math.max(92, Math.min(176, Math.floor((avail - gap * Math.max(0, steps.length - 1)) / Math.max(1, steps.length))));
    blocks.push(
      kickerBlock(KICKERS.steps, palette, pad, pad, innerW),
      textBlock({ ...base, text: title, x: pad, y: pad + 46, width: innerW, height: Math.round(H * 0.12), fontSize: Math.round(W * 0.056), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.1 }),
    );
    steps.forEach((step, i) => {
      const y = top + i * (rowH + gap);
      const badge = Math.min(74, Math.round(rowH * 0.52));
      blocks.push(
        textBlock({ ...base, text: String(i + 1), x: pad, y: y + Math.round((rowH - badge) / 2), width: badge, height: badge, fontSize: Math.round(badge * 0.46), fontWeight: 900, color: "#ffffff", background: i === 0 ? palette.accent : palette.accent2, radius: Math.round(badge / 2), align: "center", lineHeight: 1 }),
        textBlock({ ...base, text: step, x: pad + badge + 22, y, width: innerW - badge - 22, height: rowH, fontSize: Math.round(W * 0.03), fontWeight: 600, lineHeight: 1.4, background: palette.card, radius: 20, padding: 22 }),
      );
    });
    blocks.push(footer);
    return { ...emptyPage(palette.bg), blocks };
  }

  if (layout === "list") {
    const rows = (bullets.length ? bullets : body.split(/\n|；|;/)).map((x) => x.replace(/^\d+[.、)]\s*/, "").trim()).filter(Boolean).slice(0, 6);
    const top = Math.round(H * 0.24);
    const avail = H - top - pad - 56;
    const gap = 14;
    const rowH = Math.max(86, Math.min(150, Math.floor((avail - gap * Math.max(0, rows.length - 1)) / Math.max(1, rows.length))));
    blocks.push(
      kickerBlock(KICKERS.list, palette, pad, pad, innerW),
      textBlock({ ...base, text: title, x: pad, y: pad + 46, width: innerW, height: Math.round(H * 0.11), fontSize: Math.round(W * 0.056), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.1 }),
    );
    rows.forEach((row, i) => {
      const y = top + i * (rowH + gap);
      blocks.push(
        textBlock({ ...base, text: row, x: pad, y, width: innerW, height: rowH, fontSize: Math.round(W * 0.032), fontWeight: 600, lineHeight: 1.38, background: i % 2 === 0 ? palette.card : palette.soft, radius: 18, padding: 24 }),
      );
    });
    blocks.push(footer);
    return { ...emptyPage(palette.bg), blocks };
  }

  if (layout === "comparison") {
    const items = (bullets.length ? bullets : body.split(/[\n；;]/).filter(Boolean)).slice(0, 2);
    const colW = Math.round((innerW - 24) / 2);
    blocks.push(
      kickerBlock(KICKERS.comparison, palette, pad, pad, innerW),
      textBlock({ ...base, text: title, x: pad, y: pad + 46, width: innerW, height: Math.round(H * 0.12), fontSize: Math.round(W * 0.056), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.1 }),
    );
    items.forEach((item, i) => {
      const x = pad + i * (colW + 24);
      blocks.push(
        textBlock({ ...base, text: i === 0 ? "A" : "B", x: x + 24, y: Math.round(H * 0.25), width: 54, height: 54, fontSize: 28, fontWeight: 900, color: "#ffffff", background: i === 0 ? palette.accent : palette.accent2, radius: 12, align: "center", lineHeight: 1.2 }),
        textBlock({ ...base, text: item.replace(/^[A-Za-z0-9\s]+[:：]/, "").trim(), x: x + 24, y: Math.round(H * 0.25) + 74, width: colW - 48, height: Math.round(H * 0.37), fontSize: Math.round(W * 0.031), fontWeight: 600, lineHeight: 1.45 }),
      );
    });
    blocks.push(
      textBlock({ ...base, text: body || "结论：在什么条件下更匹配谁", x: pad, y: Math.round(H * 0.72), width: innerW, height: Math.round(H * 0.15), fontSize: Math.round(W * 0.03), fontWeight: 700, lineHeight: 1.45, color: palette.ink, background: palette.soft, radius: 22, padding: 28 }),
      footer,
    );
    return { ...emptyPage(palette.bg), blocks };
  }

  if (layout === "quote") {
    blocks.push(
      kickerBlock(KICKERS.quote, palette, pad, pad, innerW),
      textBlock({ ...base, text: "“", x: pad, y: pad + 34, width: 150, height: 130, fontSize: Math.round(W * 0.14), fontWeight: 900, fontFamily: "serif", color: palette.accent, lineHeight: 1 }),
      textBlock({ ...base, text: title, x: pad, y: Math.round(H * 0.22), width: innerW, height: Math.round(H * 0.27), fontSize: Math.round(W * 0.055), fontWeight: 800, fontFamily: displayFont, lineHeight: 1.25 }),
      textBlock({ ...base, text: bodyOrBullets || "在这里写一句站得住的判断，再用事实支撑它。", x: pad, y: Math.round(H * 0.53), width: innerW, height: Math.round(H * 0.29), fontSize: Math.round(W * 0.031), fontWeight: 500, lineHeight: 1.55, background: palette.soft, radius: 24, padding: 32 }),
      footer,
    );
    return { ...emptyPage(palette.bg), blocks };
  }

  if (layout === "magazine") {
    const imgW = Math.round(innerW * 0.55);
    const contentY = Math.round(H * 0.24);
    const contentH = Math.round(H * 0.46);
    blocks.push(
      kickerBlock(`ISSUE ${String(index + 1).padStart(2, "0")} · FIELD NOTES`, palette, pad, pad, innerW),
      textBlock({ ...base, text: title, x: pad, y: pad + 44, width: innerW, height: Math.round(H * 0.15), fontSize: Math.round(W * 0.06), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.1 }),
      imageBlock({ x: pad, y: contentY, width: imgW, height: contentH, prompt: plan.imagePrompt, radius: 20, alt: "主图" }),
      textBlock({ ...base, text: bodyOrBullets || "一段导语或结论", x: pad + imgW + 20, y: contentY, width: innerW - imgW - 20, height: contentH, fontSize: Math.round(W * 0.024), fontWeight: 500, lineHeight: 1.55, background: palette.card, radius: 20, padding: 22 }),
      textBlock({ ...base, text: body || plan.imagePrompt || "留白与图像共同完成这一页的叙事。", x: pad, y: Math.round(H * 0.73), width: innerW, height: Math.round(H * 0.12), fontSize: Math.round(W * 0.028), fontWeight: 600, lineHeight: 1.45 }),
      footer,
    );
    return { ...emptyPage(palette.bg), blocks };
  }
  if (layout === "news") {
    blocks.push(
      kickerBlock(`DAILY BRIEF · ${new Date().toLocaleDateString("zh-CN")}`, palette, pad, pad, innerW),
      textBlock({ ...base, text: title, x: pad, y: pad + 44, width: innerW, height: Math.round(H * 0.17), fontSize: Math.round(W * 0.062), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.08 }),
      imageBlock({ x: pad, y: Math.round(H * 0.25), width: innerW, height: Math.round(H * 0.30), prompt: plan.imagePrompt, radius: 18, alt: "新闻图" }),
      textBlock({ ...base, text: bullets.length ? bullets.slice(0, 3).map((b) => `— ${b}`).join("\n\n") : body, x: pad, y: Math.round(H * 0.58), width: innerW, height: Math.round(H * 0.30), fontSize: Math.round(W * 0.03), fontWeight: 600, lineHeight: 1.55, background: palette.card, radius: 18, padding: 26 }),
      footer,
    );
    return { ...emptyPage(palette.bg), blocks };
  }
  if (layout === "photo") {
    blocks.push(
      imageBlock({ x: 0, y: 0, width: W, height: Math.round(H * 0.56), prompt: plan.imagePrompt, alt: "主图", focalY: 0.35, radius: 0 }),
      kickerBlock(KICKERS.photo, palette, pad, Math.round(H * 0.58), innerW),
      textBlock({ ...base, text: title, x: pad, y: Math.round(H * 0.58) + 38, width: innerW, height: Math.round(H * 0.13), fontSize: Math.round(W * 0.052), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.1 }),
      textBlock({ ...base, text: bodyOrBullets, x: pad, y: Math.round(H * 0.79), width: innerW, height: Math.round(H * 0.15), fontSize: Math.round(W * 0.03), fontWeight: 500, lineHeight: 1.5 }),
      footerBlock(palette, W, H, index, pad, "STORY"),
    );
    return { ...emptyPage(palette.bg), blocks };
  }

  if (layout === "closing") {
    blocks.push(
      kickerBlock(KICKERS.closing, palette, pad, pad, innerW),
      textBlock({ ...base, text: title, x: pad, y: pad + 48, width: innerW, height: Math.round(H * 0.19), fontSize: Math.round(W * 0.064), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.08 }),
      textBlock({ ...base, text: bodyOrBullets, x: pad, y: Math.round(H * 0.40), width: innerW, height: Math.round(H * 0.36), fontSize: Math.round(W * 0.033), fontWeight: 600, lineHeight: 1.55, color: palette.bg, background: palette.accent, radius: 26, padding: 34 }),
      hasImage ? imageBlock({ x: pad, y: Math.round(H * 0.79), width: innerW, height: Math.round(H * 0.09), prompt: plan.imagePrompt, radius: 18, alt: "" }) : footer,
    );
    if (hasImage) blocks.push(footer);
    return { ...emptyPage(palette.bg), blocks };
  }

  // statement
  const bodyY = Math.round(H * 0.35);
  const bodyH = hasImage ? Math.round(H * 0.32) : Math.round(H * 0.40);
  blocks.push(
    kickerBlock(KICKERS.statement, palette, pad, pad, innerW),
    textBlock({ ...base, text: title, x: pad, y: pad + 46, width: innerW, height: Math.round(H * 0.15), fontSize: Math.round(W * 0.058), fontWeight: 900, fontFamily: displayFont, lineHeight: 1.1 }),
    ruleBlock(palette, pad, Math.round(H * 0.315)),
    textBlock({ ...base, text: bodyOrBullets || "把这一页的核心信息写在这里。", x: pad, y: bodyY, width: innerW, height: bodyH, fontSize: Math.round(W * 0.032), fontWeight: 500, lineHeight: 1.6, background: palette.card, radius: 24, padding: 30 }),
  );
  if (hasImage) blocks.push(imageBlock({ x: pad, y: Math.round(H * 0.71), width: innerW, height: Math.round(H * 0.17), prompt: plan.imagePrompt, radius: 20, alt: "配图" }));
  blocks.push(footer);
  return { ...emptyPage(palette.bg), blocks };
}

export function carouselFromPages(pages: CarouselPagePlan[], opts: { title: string; ratio?: CarouselRatio; template?: TemplateEntry }): CarouselDoc {
  const ratio = opts.ratio ?? "3:4";
  const size = RATIO_SIZES[ratio];
  const palette = typeof opts.template?.palette === "number" ? PALETTES[opts.template.palette % PALETTES.length]! : paletteFor(opts.template?.id ?? opts.title);
  const source = pages.length ? pages : ([{ heading: opts.title, body: "点击编辑页面内容" }] as CarouselPagePlan[]);
  const rotation: Array<NonNullable<CarouselPagePlan["layout"]>> = ["statement", "steps", "list", "comparison", "quote", "photo", "magazine", "statement"];
  let previous = "";
  const normalized = source.map((page, i) => {
    let layout = page.layout;
    if (i === 0 && (!layout || layout === "statement")) layout = "cover";
    if (i === source.length - 1 && source.length > 2 && (!layout || layout === "statement")) layout = "closing";
    if (!layout) {
      if ((page.bullets?.length ?? 0) >= 3) layout = i % 2 === 0 ? "steps" : "list";
      else if (page.imagePrompt && !page.body) layout = "photo";
      else layout = rotation[i % rotation.length]!;
    }
    // 避免连续两页使用同一种结构（显式要求的模板版式除外只在缺省时调整）
    if (!page.layout && layout === previous) {
      layout = rotation[(rotation.indexOf(layout as NonNullable<CarouselPagePlan["layout"]>) + 1) % rotation.length]!;
    }
    previous = layout;
    return { ...page, layout };
  });
  const built = normalized.map((page, i) => buildPageFromPlan(page, i, size, palette, opts.template));
  return {
    id: blockId("doc"),
    title: opts.title,
    ratio,
    width: size.width,
    height: size.height,
    templateId: opts.template?.id,
    templateName: opts.template?.name,
    pages: built,
    updatedAt: Date.now(),
  };
}

export function carouselPrompt(input: { title: string; source?: string; template?: TemplateEntry; pageCount?: number; language?: string; style?: string; profile?: string }): string {
  const t = input.template;
  const styleHint: Record<string, string> = {
    xhs: "小红书高收藏干货风格：短句、口语化标题、每页一个观点、结尾引导收藏/评论",
    tutorial: "手把手教程风格：步骤清晰、每一步可执行、给出检查点与常见坑",
    compare: "清单/对比风格：先立标准再并列对比，最后给条件结论",
    magazine: "观点杂志风格：大胆标题、金句化观点、数据支撑、留白排版",
    story: "故事图文风格：人物/冲突/转折/结果，画面感强、代入感强",
  };
  return `你是顶级社媒图文（轮播图）内容总监与视觉编辑。主题：「${input.title}」
${input.profile ? `创作者定位：${input.profile}\n` : ""}${input.style ? `内容风格：${styleHint[input.style] ?? input.style}\n` : ""}${input.source ? `真实素材/依据（只能引用这里出现的数据，不得编造数字或来源）：\n${String(input.source).slice(0, 3600)}\n` : ""}${t ? `参考模板：${t.name}（${t.summary}）；使用场景：${t.useWhen}；制作说明：${t.instructions.slice(0, 600)}；产出：${t.output}\n${t.guide ? `模板完整规范：\n${t.guide.slice(0, 1200)}\n` : ""}` : ""}
输出 ${input.pageCount ?? 8} 页高质量图文轮播，${input.language ?? "中文"}。硬要求：
1. 第 1 页是强钩子封面（标题不超过 14 字 + 一句副标题/利益点），最后一页是明确的行动/收藏/评论引导；中间每页只讲一个信息点，标题有信息量、不是空话。
2. 至少 1 页引用抓到的真实数据/案例/热评（写出具体平台、数字或原话）；没有数据就用具体场景/步骤代替，不编造数字。
3. 每页给出适合手机阅读的精炼正文或 2-4 条要点；不要长篇论文、不要重复口水话。
4. imagePrompt 写可直接用于文生图的画面描述：主体、构图、光线、色调、文字留白方向，具体可拍可画，避免抽象形容词。
5. layout 在 cover|statement|list|comparison|steps|quote|closing|magazine|news|photo 中按内容选择并保持节奏变化：第 1 页 cover、最后 1 页 closing，中间交替使用 steps/list/comparison/quote/statement，有强视觉画面时用 magazine/news/photo；相邻两页不要同一版式。每个版式控制好信息量：steps 2-5 步、list 3-6 条、comparison 恰好 2 个对比项、quote 一句金句 + 支撑解释。
6. 编辑设计准则：标题短而有力（封面 ≤14 字，内页标题 ≤18 字），正文适合手机一屏读完；每页只保留一个视觉焦点；配色与字体由画布主题统一控制，文案要像成熟专栏作者，避免「震惊/必看/干货满满/一文读懂」等廉价 AI 模板腔与空洞排比；数据只引用素材中的真实数字。
只输出 JSON，不要 markdown：{"title":"标题","subtitle":"副标题","caption":"发布文案","hashtags":["#话题"],"pages":[{"heading":"页标题","body":"正文","bullets":["要点"],"imagePrompt":"配图画面提示词","layout":"cover"}]}`;
}

export function parseCarouselPlan(raw: string): CarouselPlan | null {
  const text = String(raw ?? "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const pagesRaw = Array.isArray(obj.pages) ? obj.pages : [];
    const pages: CarouselPagePlan[] = pagesRaw
      .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object")
      .map((p) => ({
        heading: String(p.heading ?? p.title ?? ""),
        body: p.body != null ? String(p.body) : undefined,
        bullets: Array.isArray(p.bullets) ? p.bullets.map(String) : undefined,
        imagePrompt: p.imagePrompt != null ? String(p.imagePrompt) : undefined,
        layout: typeof p.layout === "string" && ["cover", "statement", "list", "comparison", "steps", "quote", "closing", "magazine", "news", "photo"].includes(p.layout) ? (p.layout as CarouselPagePlan["layout"]) : undefined,
      }))
      .filter((p) => p.heading);
    if (!pages.length) return null;
    return {
      title: obj.title != null ? String(obj.title) : undefined,
      subtitle: obj.subtitle != null ? String(obj.subtitle) : undefined,
      caption: obj.caption != null ? String(obj.caption) : undefined,
      hashtags: Array.isArray(obj.hashtags) ? obj.hashtags.map(String) : undefined,
      pages,
    };
  } catch {
    return null;
  }
}

/** 当 AI 未就绪时，用选题/复刻方案生成一份可编辑的初稿。 */
export function carouselPlanFromTopic(topic: Topic, data?: unknown): CarouselPagePlan[] {
  const run = data as Partial<import("./types").RunData> | undefined;
  const counts = run
    ? (["yt", "tt", "ch", "rd", "x", "xhs", "dy", "bili"] as const).map((k) => (Array.isArray(run[k]) ? run[k]!.length : 0)).reduce((a, b) => a + b, 0)
    : 0;
  const top = run?.yt?.[0]?.title || run?.bili?.[0]?.title || run?.tt?.[0]?.title || run?.xhs?.[0]?.title || run?.rd?.[0]?.title || "";
  const topMetric = run?.yt?.[0]?.views || run?.bili?.[0]?.views || run?.tt?.[0]?.views || run?.xhs?.[0]?.likes || run?.rd?.[0]?.likes;
  const evidence = topic.why || (counts ? `来自 ${counts} 条爆款素材的对标观察` : "来自对标频道与评论区的真实需求");
  return [
    { heading: topic.t.slice(0, 22), body: `${topic.why || "把这条做成一看就懂的干货"}${counts ? `（基于 ${counts} 条素材拆解）` : ""}`, layout: "cover", imagePrompt: `封面视觉：围绕「${topic.t}」的清晰主视觉，${topic.fmt || "图文"}风格，高对比标题留白，干净背景，专业摄影质感` },
    { heading: "为什么现在值得做", body: evidence, bullets: top ? [`同类爆款参考：${top.slice(0, 42)}`, ...(topMetric ? [`最高数据：${topMetric > 10000 ? `${(topMetric / 10000).toFixed(1)} 万` : String(topMetric)}`] : [])] : [topic.why || "需求明确、素材成熟、可快速验证"], layout: "statement", imagePrompt: `数据趋势感的编辑画面：简洁图表与便签元素，${topic.t} 主题，蓝白配色，留出标题区` },
    { heading: "一句话讲清核心", body: `把「${topic.t}」拆成一个普通人能立刻理解、立刻照做的结论。`, layout: "quote", imagePrompt: `引用卡片视觉：深色背景、大字号引号、干净排版，${topic.t} 关键词高亮` },
    { heading: "3 个关键做法", bullets: ["找准一个具体场景与对象，不要泛泛而谈", "用真实案例或数据开篇，先给结果再讲过程", "结尾给出明确行动指令与可复用的模板"], layout: "steps", imagePrompt: `三步信息图：编号 1/2/3 卡片，清晰的箭头与勾选图标，${topic.t} 主题` },
    { heading: "常见坑对比", bullets: ["只讲概念不讲操作 → 改成可复制步骤", "堆功能不展示结果 → 先放前后对比", "开头太长没钩子 → 前 3 秒给冲突或收益"], layout: "comparison", imagePrompt: `左右对比版式：左边错误示例灰暗，右边正确示例明亮，${topic.t} 主题，清晰分割` },
    { heading: "可以直接套用的清单", bullets: ["选题钩子：一句话说清读者能得到什么", "内容结构：结果 → 证据 → 步骤 → 避坑", "发布动作：配 3 个精准标签并置顶评论引导"], layout: "list", imagePrompt: `清单卡片视觉：纸张/便签质感，四行勾选清单，${topic.t} 主题，留白舒适` },
    { heading: "画面与素材建议", body: "用真实场景截图、前后对比或人物演示替代纯文字；每个画面只表达一个重点。", layout: "photo", imagePrompt: `生活方式摄影：真实工作台/手机屏幕/人物操作场景，自然光，${topic.t} 主题，浅景深` },
    { heading: "现在就做这一条", body: `按这份结构今天做完一版并发布，24 小时后回来对照数据，再决定是否追更同一栏目。`, bullets: ["收藏这份图文，照着模板逐页填内容", "评论区告诉我：下期想拆哪一条？"], layout: "closing", imagePrompt: `收尾行动卡：大字「收藏起来照着做」，暖色渐变背景，${topic.t} 主题，简洁按钮形状` },
  ];
}

export function carouselPlanFromRemake(plan: RemakePlan, title: string): CarouselPagePlan[] {
  const pages: CarouselPagePlan[] = [
    { heading: title || plan.title || "复刻同款", body: plan.analysis?.hook || plan.analysis?.firstImpression || "照着原帖的结构改成我的主题", layout: "cover", imagePrompt: plan.mediaPrompt || plan.shots?.[0]?.visualPrompt },
  ];
  if (plan.shots?.length) {
    plan.shots.slice(0, 8).forEach((shot) => {
      pages.push({
        heading: shot.subtitle || shot.dialogue || `第 ${shot.no} 镜`,
        body: shot.dialogue || shot.camera || "",
        bullets: shot.sound ? [shot.sound] : undefined,
        imagePrompt: shot.visualPrompt,
        layout: "statement",
      });
    });
  } else if (plan.keep?.length || plan.swap?.length) {
    pages.push({ heading: "保留什么", bullets: plan.keep?.slice(0, 4) ?? [], layout: "list" });
    pages.push({ heading: "换掉什么", bullets: plan.swap?.slice(0, 4) ?? [], layout: "list" });
  }
  pages.push({ heading: plan.title || "收尾", body: plan.caption || "把这条内容发出去，记录数据再优化。", layout: "closing" });
  return pages;
}

export function ratioFromPlatform(platform: string): CarouselRatio {
  if (/小红书|3:4/.test(platform)) return "3:4";
  if (/Instagram|4:5/.test(platform)) return "4:5";
  if (/抖音|TikTok|Shorts|9:16/.test(platform)) return "9:16";
  if (/X|16:9/.test(platform)) return "16:9";
  return "3:4";
}

export function ratioFromCover(ratio: string): CarouselRatio {
  if (ratio in RATIO_SIZES) return ratio as CarouselRatio;
  if (ratio === "2.35:1" || ratio === "5:2") return "16:9";
  return "3:4";
}

export function coverSizeLabel(ratio: string): string {
  return COVER_RATIOS[ratio]?.size ?? "";
}
