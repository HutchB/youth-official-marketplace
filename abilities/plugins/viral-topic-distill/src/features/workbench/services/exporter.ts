import type { CarouselBlock, CarouselDoc, CarouselPage, ImageBlock, TextBlock } from "../../../domain/carousel";
import type { CarouselPage as Page } from "../../../domain/carousel";
import type { RemakePlan, RemakeShot } from "../../../domain/types";
import { checkCueTiming, cuesFromShots } from "../../../domain/subtitle-timing";
import { escHtml } from "../../../domain/format";

// ---------- HTML ----------
function blockStyle(block: CarouselBlock): string {
  const pos = `position:absolute;left:${block.x}px;top:${block.y}px;width:${block.width}px;height:${block.height}px;box-sizing:border-box;`;
  if (block.type === "image") {
    return `${pos}border-radius:${block.radius ?? 0}px;overflow:hidden;opacity:${block.opacity ?? 1};`;
  }
  const t = block;
  return (
    pos +
    `font-size:${t.fontSize}px;font-weight:${t.fontWeight};font-family:${t.fontFamily === "serif" ? "Georgia,'Songti SC',serif" : t.fontFamily === "mono" ? "ui-monospace,Menlo,monospace" : "'PingFang SC','Microsoft YaHei',system-ui,sans-serif"};` +
    `color:${t.color};text-align:${t.align};line-height:${t.lineHeight};letter-spacing:${t.letterSpacing ?? 0}px;` +
    `${t.background ? `background:${t.background};` : ""}${t.radius ? `border-radius:${t.radius}px;` : ""}${t.padding ? `padding:${t.padding}px;` : ""}opacity:${t.opacity ?? 1};overflow:hidden;word-break:break-word;`
  );
}

export function buildPageHtml(page: Page, width: number, height: number): string {
  const blocks = page.blocks
    .map((block) => {
      if (block.type === "image") {
        const fit = block.fit === "contain" ? "contain" : "cover";
        const fx = Math.round((block.focalX ?? 0.5) * 100);
        const fy = Math.round((block.focalY ?? 0.5) * 100);
        const zoom = block.zoom ?? 1;
        const img = block.src
          ? `<img src="${escHtml(block.src)}" alt="${escHtml(block.alt ?? "")}" style="width:100%;height:100%;object-fit:${fit};object-position:${fx}% ${fy}%;transform:scale(${zoom});${block.filter ? `filter:${escHtml(block.filter)};` : ""}display:block"/>`
          : "";
        return `<div data-block="${escHtml(block.id)}" style="${blockStyle(block)}">${img}</div>`;
      }
      const text = escHtml(block.text).replace(/\n/g, "<br/>");
      return `<div data-block="${escHtml(block.id)}" style="${blockStyle(block)}">${text}</div>`;
    })
    .join("\n");
  return `<section class="vt-page" style="position:relative;width:${width}px;height:${height}px;background:${escHtml(page.background)};overflow:hidden;flex:none;">\n${blocks}\n</section>`;
}

export function buildSvgExport(doc: CarouselDoc): string {
  const pages = doc.pages
    .map((page, index) => `<g transform="translate(0 ${index * doc.height})">${buildPageHtml(page, doc.width, doc.height)
      .replace(/^<section class="vt-page"/, `<foreignObject width="${doc.width}" height="${doc.height}"><div xmlns="http://www.w3.org/1999/xhtml"><section class="vt-page"`)
      .replace(/<\/section>$/, "</section></div></foreignObject>")}</g>`)
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height * Math.max(1, doc.pages.length)}" viewBox="0 0 ${doc.width} ${doc.height * Math.max(1, doc.pages.length)}">\n${pages}\n</svg>`;
}

export function buildHtmlExport(doc: CarouselDoc): string {
  const pages = doc.pages.map((p) => buildPageHtml(p, doc.width, doc.height)).join("\n");
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escHtml(doc.title)}</title>
<style>html,body{margin:0;padding:0;background:#e9ebef;font-family:'PingFang SC','Microsoft YaHei',system-ui,sans-serif}main{display:flex;flex-direction:column;align-items:center;gap:24px;padding:24px}.vt-page{box-shadow:0 8px 30px rgb(0 0 0/.12)}@media print{body{background:#fff}main{gap:0;padding:0}.vt-page{box-shadow:none;page-break-after:always}}</style>
</head><body><main>${pages}</main></body></html>`;
}

// ---------- ZIP (store) ----------
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc ^= data[i]!;
    for (let j = 0; j < 8; j += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(n: number): number[] {
  return [n & 0xff, (n >>> 8) & 0xff];
}
function u32(n: number): number[] {
  return [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
}
function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function buildZip(files: ReadonlyArray<{ name: string; data: Uint8Array | string }>): Uint8Array {
  const enc = new TextEncoder();
  const locals: number[] = [];
  const centrals: number[] = [];
  let offset = 0;
  for (const file of files) {
    const name = enc.encode(file.name);
    const data = typeof file.data === "string" ? enc.encode(file.data) : file.data;
    const crc = crc32(data);
    const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...name, ...data]);
    locals.push(local as unknown as number);
    const central = new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name]);
    centrals.push(central as unknown as number);
    offset += local.length;
  }
  const localBytes = concat(locals.map((x) => x as unknown as Uint8Array));
  const centralBytes = concat(centrals.map((x) => x as unknown as Uint8Array));
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(centralBytes.length), ...u32(localBytes.length), ...u16(0)]);
  return concat([localBytes, centralBytes, end]);
}

// ---------- PDF (JPEG pages) ----------
function bytesOf(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

export function buildPdfFromJpegs(jpegs: ReadonlyArray<{ data: Uint8Array; width: number; height: number }>): Uint8Array {
  const enc = new TextEncoder();
  const objects: Uint8Array[] = [];
  const add = (chunks: Array<string | Uint8Array>): number => {
    objects.push(concat(chunks.map((c) => (typeof c === "string" ? enc.encode(c) : c))));
    return objects.length;
  };
  const catalogId = add([""]); // placeholder
  const pagesId = add([""]); // placeholder
  const pageIds: number[] = [];
  for (let i = 0; i < jpegs.length; i += 1) {
    const img = jpegs[i]!;
    const imgId = add([
      `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`,
      img.data,
      "\nendstream",
    ]);
    const content = `q\n${img.width} 0 0 ${img.height} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentId = add([`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
    const pageId = add([`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${img.width} ${img.height}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`]);
    pageIds.push(pageId);
  }
  objects[catalogId - 1] = enc.encode(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  objects[pagesId - 1] = enc.encode(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
  const parts: Uint8Array[] = [enc.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  const offsets: number[] = [0];
  let offset = parts[0]!.length;
  objects.forEach((obj, i) => {
    offsets.push(offset);
    const head = enc.encode(`${i + 1} 0 obj\n`);
    const tail = enc.encode("\nendobj\n");
    parts.push(head, obj, tail);
    offset += head.length + obj.length + tail.length;
  });
  const xrefStart = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  parts.push(enc.encode(xref));
  return concat(parts);
}

// ---------- Canvas rendering ----------
export type ImageResolver = (src: string) => Promise<CanvasImageSource | null>;

export async function defaultImageResolver(src: string): Promise<CanvasImageSource | null> {
  if (!src) return null;
  try {
    const blob = await fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("fetch failed"))));
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImage(url);
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  } catch {
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = src;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("image load failed"));
      });
      return img;
    } catch {
      return null;
    }
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of String(text ?? "").split("\n")) {
    if (!paragraph) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const ch of paragraph) {
      const next = line + ch;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawImageFit(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: "cover" | "contain",
  focalX = 0.5,
  focalY = 0.5,
  zoom = 1,
): void {
  const iw = Number((img as HTMLImageElement).naturalWidth ?? (img as { width?: number }).width ?? w);
  const ih = Number((img as HTMLImageElement).naturalHeight ?? (img as { height?: number }).height ?? h);
  if (!iw || !ih) return;
  const safeZoom = Math.max(1, zoom);
  const sw = iw / safeZoom;
  const sh = ih / safeZoom;
  const sx = (iw - sw) * Math.min(1, Math.max(0, focalX));
  const sy = (ih - sh) * Math.min(1, Math.max(0, focalY));
  const scale = fit === "cover" ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(img, sx, sy, sw, sh, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

export async function renderPageToCanvas(page: Page, width: number, height: number, resolve: ImageResolver = defaultImageResolver): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("当前环境不支持 Canvas 导出");
  ctx.fillStyle = page.background || "#ffffff";
  ctx.fillRect(0, 0, width, height);
  for (const block of page.blocks) {
    ctx.save();
    ctx.globalAlpha = block.opacity ?? 1;
    if (block.type === "image") {
      const b = block as ImageBlock;
      roundRect(ctx, b.x, b.y, b.width, b.height, b.radius ?? 0);
      ctx.clip();
      const img = b.src ? await resolve(b.src) : null;
      if (img) {
        ctx.filter = b.filter || "none";
        drawImageFit(ctx, img, b.x, b.y, b.width, b.height, b.fit, b.focalX, b.focalY, b.zoom);
        ctx.filter = "none";
      }
      else {
        ctx.fillStyle = "#d8dde6";
        ctx.fillRect(b.x, b.y, b.width, b.height);
      }
    } else {
      const b = block;
      if (b.background) {
        ctx.fillStyle = b.background;
        roundRect(ctx, b.x, b.y, b.width, b.height, b.radius ?? 0);
        ctx.fill();
      }
      const pad = b.padding ?? 0;
      ctx.fillStyle = b.color || "#111";
      const family = b.fontFamily === "serif" ? "Georgia, 'Songti SC', serif" : b.fontFamily === "mono" ? "ui-monospace, Menlo, monospace" : "'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif";
      ctx.font = `${b.fontWeight || 400} ${b.fontSize}px ${family}`;
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, b.text, Math.max(10, b.width - pad * 2));
      const lineHeight = Math.round(b.fontSize * (b.lineHeight || 1.35));
      let y = b.y + pad;
      for (const line of lines) {
        if (y > b.y + b.height - pad) break;
        let x = b.x + pad;
        if (b.align === "center") x = b.x + (b.width - ctx.measureText(line).width) / 2;
        else if (b.align === "right") x = b.x + b.width - pad - ctx.measureText(line).width;
        ctx.fillText(line, x, y);
        y += lineHeight;
      }
    }
    ctx.restore();
  }
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("导出图片失败"))), mime, quality);
  });
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** 生成本组图文的系列计划：每页信息增量、翻页理由与结尾 CTA。 */
export function buildSeriesPlan(doc: CarouselDoc): string {
  const titleOf = (page: CarouselPage) => {
    const texts = page.blocks.filter((b): b is TextBlock => b.type === "text" && Boolean(b.text.trim())).sort((a, b) => b.fontSize - a.fontSize || a.y - b.y);
    return texts[0]?.text.trim() ?? "";
  };
  const bodyOf = (page: CarouselPage) => {
    const texts = page.blocks.filter((b): b is TextBlock => b.type === "text" && Boolean(b.text.trim())).sort((a, b) => b.fontSize - a.fontSize || a.y - b.y);
    return texts.slice(1).map((b) => b.text.trim()).filter(Boolean).join(" / ").slice(0, 220);
  };
  const pages = doc.pages.map((page, i) => {
    const next = doc.pages[i + 1];
    return {
      index: i + 1,
      layout: (page.blocks.find((b) => b.type === "image") ? "image+" : "") + (bodyOf(page) ? "text" : "text-only"),
      hook: titleOf(page),
      message: bodyOf(page),
      swipeReason: next ? `下一页：${titleOf(next) || `第 ${i + 2} 页`}` : "结尾兑现承诺并引导行动",
      imagePrompt: page.blocks.find((b): b is ImageBlock => b.type === "image")?.prompt ?? "",
      hasImage: page.blocks.some((b) => b.type === "image" && Boolean(b.src)),
    };
  });
  const last = doc.pages[doc.pages.length - 1];
  return JSON.stringify(
    {
      schemaVersion: 1,
      source: "viral-topic-distill",
      title: doc.title,
      ratio: doc.ratio,
      width: doc.width,
      height: doc.height,
      templateId: doc.templateId ?? null,
      hook: pages[0]?.hook ?? doc.title,
      promise: pages[0]?.message ?? "",
      pages,
      payoff: last ? bodyOf(last) || titleOf(last) : "",
      cta: last ? titleOf(last) : "",
      visualDirection: { theme: "editorial", paletteFromTemplate: doc.templateId ?? null, ratio: doc.ratio },
    },
    null,
    2,
  );
}

/** 生成图文交付自检清单：真实检查每页空文案、缺图、越界与 CTA。 */
export function buildCarouselChecklist(doc: CarouselDoc): string {
  const titleOf = (page: CarouselPage) => page.blocks.find((b): b is TextBlock => b.type === "text" && Boolean(b.text.trim()))?.text.trim() ?? "";
  const emptyTextPages: number[] = [];
  const emptyImagePages: number[] = [];
  const missingImageSrcPages: number[] = [];
  const outOfBounds: string[] = [];
  const denseText: string[] = [];
  doc.pages.forEach((page, i) => {
    const texts = page.blocks.filter((b): b is TextBlock => b.type === "text" && Boolean(b.text.trim()));
    const images = page.blocks.filter((b): b is ImageBlock => b.type === "image");
    if (!texts.length) emptyTextPages.push(i + 1);
    if (!images.length) emptyImagePages.push(i + 1);
    if (images.some((b) => !b.src)) missingImageSrcPages.push(i + 1);
    for (const block of page.blocks) {
      if (block.x < 0 || block.y < 0 || block.x + block.width > doc.width || block.y + block.height > doc.height) outOfBounds.push(`第 ${i + 1} 页 ${block.type === "text" ? block.text.slice(0, 12) || "文本块" : "图片块"}`);
      if (block.type === "text" && block.text.trim()) {
        const capacity = Math.max(1, Math.floor((block.width * block.height) / Math.max(1, (block.fontSize * block.fontSize) * 0.95)));
        if (block.text.replace(/\s+/g, "").length > capacity) denseText.push(`第 ${i + 1} 页「${block.text.slice(0, 16)}」`);
      }
    }
  });
  const lastTitle = doc.pages.length ? titleOf(doc.pages[doc.pages.length - 1]) : "";
  const hasCallToAction = /收藏|关注|评论|行动|现在|下一步|照着|试试|选|学|做/.test(`${lastTitle} ${doc.pages[doc.pages.length - 1]?.blocks.map((b) => (b.type === "text" ? b.text : "")).join(" ") ?? ""}`);
  const list = (arr: number[]) => (arr.length ? arr.map((n) => `#${n}`).join("、") : "无");
  return [
    `# 图文交付自检清单 — ${doc.title}`,
    "",
    `- 画幅：${doc.ratio} · ${doc.width}×${doc.height} · 共 ${doc.pages.length} 页`,
    `- 模板：${doc.templateName ?? "未使用模板"}`,
    "",
    "## 结构与内容",
    `- 空文案页：${list(emptyTextPages)}`,
    `- 无图片页：${list(emptyImagePages)}（没有配图时仅文字排版）`,
    `- 有提示词但尚未生成真实图片的页：${list(missingImageSrcPages)}`,
    `- 结尾行动页 / CTA：${hasCallToAction ? "已包含行动引导" : "未识别到明显行动引导，建议在结尾补充收藏/关注/下一步动作"}`,
    `- 页面开头钩子：${doc.pages[0] ? titleOf(doc.pages[0]) || "（空）" : "（空）"}`,
    "",
    "## 版式检查",
    `- 越界元素：${outOfBounds.length ? outOfBounds.join("；") : "无"}`,
    `- 文字可能拥挤的块：${denseText.length ? denseText.join("；") : "无"}`,
    "",
    "## 发布前人工核对",
    "- [ ] 手机宽度下逐页可读，标题不超过 2–3 行",
    "- [ ] 图片主体没有拉伸变形，文字没有遮挡人物或关键产品",
    "- [ ] 每页只传达一个新增信息，翻页有理由，结尾兑现开头承诺",
    "- [ ] 发布文案、话题标签与封面标题已确认",
    "",
  ].join("\n");
}

/** 解析 SRT 字幕文件，返回起止时间与文本。 */
export function parseSrt(text: string): Array<{ start: number; end: number; text: string }> {
  const blocks = String(text ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const toSeconds = (h: number, m: number, s: number, ms: number) => h * 3600 + m * 60 + s + ms / 1000;
  const cues: Array<{ start: number; end: number; text: string }> = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const timeIndex = lines.findIndex((l) => l.includes("-->"));
    if (timeIndex < 0) continue;
    const m = /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/.exec(lines[timeIndex]!);
    if (!m) continue;
    const body = lines.slice(timeIndex + 1).join(" ").replace(/<[^>]+>/g, "").trim();
    if (!body) continue;
    const start = toSeconds(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4].padEnd(3, "0")));
    const end = toSeconds(Number(m[5]), Number(m[6]), Number(m[7]), Number(m[8].padEnd(3, "0")));
    cues.push({ start, end, text: body });
  }
  return cues;
}

/** 按 SRT 字幕更新镜头台词与时长；返回更新/新增的镜头数。 */
export function applySrtToShots(plan: RemakePlan, srtText: string): { shots: RemakeShot[]; count: number } {
  const cues = parseSrt(srtText);
  if (!cues.length) return { shots: plan.shots ?? [], count: 0 };
  const shots = [...(plan.shots ?? [])];
  cues.forEach((cue, i) => {
    const seconds = Math.max(1, Math.round(cue.end - cue.start));
    const existing = shots[i];
    if (existing) {
      shots[i] = {
        ...existing,
        subtitle: cue.text,
        dialogue: existing.dialogue?.trim() ? existing.dialogue : cue.text,
        seconds: seconds || existing.seconds,
      };
    } else {
      shots.push({ no: shots.length + 1, seconds, visualPrompt: cue.text.slice(0, 60), subtitle: cue.text, dialogue: cue.text });
    }
  });
  return { shots, count: cues.length };
}

export async function exportCarousel(doc: CarouselDoc, format: "png" | "jpg" | "html" | "pdf" | "zip" | "svg", resolve: ImageResolver = defaultImageResolver): Promise<void> {
  const safeTitle = (doc.title || "图文").replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
  if (format === "svg") {
    downloadBlob(`${safeTitle}.svg`, new Blob([buildSvgExport(doc)], { type: "image/svg+xml;charset=utf-8" }));
    return;
  }
  if (format === "html") {
    downloadBlob(`${safeTitle}.html`, new Blob([buildHtmlExport(doc)], { type: "text/html;charset=utf-8" }));
    return;
  }
  if (format === "png" || format === "jpg") {
    const pages = await Promise.all(doc.pages.map((page) => renderPageToCanvas(page, doc.width, doc.height, resolve)));
    for (let i = 0; i < pages.length; i += 1) {
      const blob = await canvasToBlob(pages[i]!, format === "png" ? "image/png" : "image/jpeg", 0.92);
      downloadBlob(`${safeTitle}-${String(i + 1).padStart(2, "0")}.${format}`, blob);
    }
    return;
  }
  if (format === "pdf") {
    const jpegs: Array<{ data: Uint8Array; width: number; height: number }> = [];
    for (const page of doc.pages) {
      const canvas = await renderPageToCanvas(page, doc.width, doc.height, resolve);
      const blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
      jpegs.push({ data: new Uint8Array(await blob.arrayBuffer()), width: doc.width, height: doc.height });
    }
    downloadBlob(`${safeTitle}.pdf`, new Blob([buildPdfFromJpegs(jpegs) as BlobPart], { type: "application/pdf" }));
    return;
  }
  const files: Array<{ name: string; data: Uint8Array }> = [];
  for (let i = 0; i < doc.pages.length; i += 1) {
    const canvas = await renderPageToCanvas(doc.pages[i]!, doc.width, doc.height, resolve);
    const blob = await canvasToBlob(canvas, "image/png");
    files.push({ name: `${safeTitle}-${String(i + 1).padStart(2, "0")}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
  }
  files.push({ name: "project.json", data: new TextEncoder().encode(JSON.stringify(doc, null, 2)) });
  files.push({ name: "series-plan.json", data: new TextEncoder().encode(buildSeriesPlan(doc)) });
  files.push({ name: "delivery-checklist.md", data: new TextEncoder().encode(buildCarouselChecklist(doc)) });
  files.push({ name: `${safeTitle}.html`, data: new TextEncoder().encode(buildHtmlExport(doc)) });
  downloadBlob(`${safeTitle}-图文.zip`, new Blob([buildZip(files) as BlobPart], { type: "application/zip" }));
}

// ---------- Video helpers ----------
function srtTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
}

export function buildSrt(shots: readonly RemakeShot[]): string {
  // 时间轴统一来自 cuesFromShots（与字幕时序自检同一口径），避免导出与检查各算一套。
  return cuesFromShots(shots).map((cue, i) => `${i + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}\n`).join("\n");
}

export function buildStoryboardMarkdown(plan: RemakePlan, title: string): string {
  const lines = [`# ${title || plan.title || "复刻分镜"}`, "", `## 拆解`, plan.instruction || "", "", "## 镜头表", ""];
  lines.push("| # | 秒 | 画面提示词 | 运镜 | 台词/字幕 | 声音 |", "| - | - | - | - | - | - |");
  for (const shot of plan.shots ?? []) {
    const esc = (v: string | undefined) => String(v ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
    lines.push(`| ${shot.no} | ${shot.seconds ?? ""} | ${esc(shot.visualPrompt)} | ${esc(shot.camera)} | ${esc(shot.dialogue ?? shot.subtitle)} | ${esc(shot.sound)} |`);
  }
  if (plan.caption || plan.hashtags?.length) lines.push("", "## 发布文案", plan.caption ?? "", ...(plan.hashtags ?? []));
  return lines.join("\n");
}

export function buildVoiceScript(plan: RemakePlan, title: string): string {
  const lines = [`# 配音 / 口播稿 — ${title}`, ""];
  let at = 0;
  for (const shot of plan.shots ?? []) {
    const dur = Math.max(1, shot.seconds ?? 3);
    const text = (shot.dialogue || shot.subtitle || "").trim();
    const mm = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
    lines.push(`## 镜 ${String(shot.no).padStart(2, "0")} · ${mm(at)}–${mm(at + dur)}（${dur}s）`, text || "（无台词，可用环境声/音乐）", "");
    at += dur;
  }
  return lines.join("\n");
}

export function buildCapCutMeta(title: string, durationUs: number): string {
  return JSON.stringify({
    draft_id: `viral-topic-${Date.now()}`,
    draft_name: title,
    draft_fold_path: "",
    draft_root_path: "",
    draft_timeline_duration: durationUs,
    draft_create_time: Math.floor(Date.now() / 1000),
    draft_update_time: Math.floor(Date.now() / 1000),
    draft_removable: false,
    draft_timeline_materials_size: 0,
    tm_draft_create: Date.now() * 1000,
    tm_draft_modified: Date.now() * 1000,
    tm_duration: durationUs,
  }, null, 2);
}

export function buildDeliveryChecklist(
  plan: RemakePlan,
  assets: Array<{ kind: "image" | "video"; url: string; prompt: string; shot?: number }>,
  meta: { continuity?: string; hasVoiceover?: boolean; hasMusic?: boolean; targetPlatform?: string },
): string {
  const shots = plan.shots ?? [];
  const missingImg = shots.filter((s) => !assets.some((a) => a.kind === "image" && (a.shot === s.no || a.prompt.includes(s.visualPrompt))));
  const missingVideo = shots.filter((s) => !assets.some((a) => a.kind === "video" && (a.shot === s.no || a.prompt.includes(s.visualPrompt))));
  const noSubtitle = shots.filter((s) => !(s.subtitle || s.dialogue));
  return [
    `# 交付自检清单 — ${plan.title ?? ""}`,
    "",
    `- 目标平台：${meta.targetPlatform ?? "同原平台"}`,
    `- 镜头数：${shots.length}；估时：${shots.reduce((sum, s) => sum + (s.seconds ?? 3), 0)} 秒`,
    `- 连贯性设定：${meta.continuity?.trim() || "未填写"}`,
    "",
    "## 素材",
    `- 缺少分镜图的镜头：${missingImg.length ? missingImg.map((s) => `#${s.no}`).join("、") : "无"}`,
    `- 缺少视频片段的镜头：${missingVideo.length ? missingVideo.map((s) => `#${s.no}`).join("、") : "无（可使用分镜图合成预览）"}`,
    `- 缺少台词/字幕的镜头：${noSubtitle.length ? noSubtitle.map((s) => `#${s.no}`).join("、") : "无"}`,
    `- 配音音频：${meta.hasVoiceover ? "已提供" : "未提供（成片将只有画面/模型原生声音）"}`,
    `- 背景音乐：${meta.hasMusic ? "已提供" : "未提供"}`,
    "",
    "## 字幕时序自检",
    ...(() => {
      const issues = checkCueTiming(cuesFromShots(shots));
      if (!issues.length) return ["- 字幕无重叠，时长与语速均在建议范围内"];
      return issues.slice(0, 12).map((issue) => `- ${issue.message}`);
    })(),
    "",
    "## 发布前检查",
    "- [ ] 成片比例与目标平台一致，关键文字在安全区内",
    "- [ ] 人物、产品、场景在镜头间保持一致（对照连贯性设定）",
    "- [ ] 字幕无错字、无遮挡主体，时长与口播对齐",
    "- [ ] 音乐/配音音量平衡，无爆音与突然截断",
    "- [ ] 发布文案、话题标签与封面标题已确认",
    "",
    "## 镜头清单",
    ...shots.map((s) => `- 镜 ${s.no}（${s.seconds ?? 3}s）：${s.visualPrompt}${s.motion ? ` · ${s.motion}` : ""}`),
  ].join("\n");
}

export function buildCapCutDraft(
  plan: RemakePlan,
  title: string,
  assets: Array<{ kind: "image" | "video"; url: string; prompt: string; shot?: number }>,
  audio?: { voiceover?: { name: string; dataUrl: string } | null; music?: { name: string; dataUrl: string } | null; musicVolume?: number },
): string {
  let at = 0;
  const videoMaterials: Array<Record<string, unknown>> = [];
  const textMaterials: Array<Record<string, unknown>> = [];
  const segments: Array<Record<string, unknown>> = [];
  const textSegments: Array<Record<string, unknown>> = [];
  const audioMaterials: Array<Record<string, unknown>> = [];
  const audioSegments: Array<Record<string, unknown>> = [];
  (plan.shots ?? []).forEach((shot, i) => {
    const durUs = Math.max(1, shot.seconds ?? 3) * 1_000_000;
    const asset = assets.find((a) => a.shot === shot.no) ?? assets.find((a) => a.prompt === shot.visualPrompt) ?? assets[i];
    const materialId = `material-video-${i + 1}`;
    videoMaterials.push({
      id: materialId,
      type: asset?.kind === "video" ? "video" : "photo",
      path: asset?.url ?? "",
      duration: durUs,
      width: 1080,
      height: 1920,
    });
    segments.push({
      id: `segment-video-${i + 1}`,
      material_id: materialId,
      target_timerange: { start: at, duration: durUs },
      source_timerange: { start: 0, duration: durUs },
      speed: 1,
    });
    const subtitle = (shot.subtitle || shot.dialogue || "").trim();
    if (subtitle) {
      const textId = `material-text-${i + 1}`;
      textMaterials.push({ id: textId, type: "subtitle", content: subtitle });
      textSegments.push({
        id: `segment-text-${i + 1}`,
        material_id: textId,
        target_timerange: { start: at, duration: durUs },
      });
    }
    at += durUs;
  });
  audioMaterials.push({ id: "material-audio-voice", type: "extract_music", name: audio?.voiceover?.name ?? "voiceover", path: audio?.voiceover?.dataUrl ?? "" });
  audioMaterials.push({ id: "material-audio-music", type: "extract_music", name: audio?.music?.name ?? "bgm", path: audio?.music?.dataUrl ?? "", volume: audio?.musicVolume ?? 0.25 });
  audioSegments.push({ id: "segment-audio-voice", material_id: "material-audio-voice", target_timerange: { start: 0, duration: at }, volume: 1 });
  audioSegments.push({ id: "segment-audio-music", material_id: "material-audio-music", target_timerange: { start: 0, duration: at }, volume: audio?.musicVolume ?? 0.25 });
  return JSON.stringify(
    {
      schemaVersion: 1,
      platform: "jianying-capcut-draft",
      title,
      canvas_config: { width: 1080, height: 1920, ratio: "9:16" },
      duration: at,
      fps: 30,
      materials: { videos: videoMaterials, texts: textMaterials, audios: audioMaterials },
      tracks: [
        { type: "video", segments },
        { type: "text", segments: textSegments },
        { type: "audio", segments: audioSegments },
      ],
      note: "素材 URL 为工作台导出时的地址；离线导入剪映时请把素材包里的文件放回对应路径。",
    },
    null,
    2,
  );
}

export function timelineJson(plan: RemakePlan, title: string, assets: Array<{ kind: "image" | "video"; url: string; prompt: string; shot?: number }>): string {
  let at = 0;
  const clips = (plan.shots ?? []).map((shot, i) => {
    const dur = Math.max(1, shot.seconds ?? 3);
    const asset = assets.find((a) => a.shot === shot.no) ?? assets.find((a) => a.prompt === shot.visualPrompt) ?? assets[i];
    const clip = {
      id: `shot-${String(shot.no).padStart(2, "0")}`,
      start: at,
      duration: dur,
      visualPrompt: shot.visualPrompt,
      camera: shot.camera ?? "",
      dialogue: shot.dialogue ?? "",
      subtitle: shot.subtitle ?? shot.dialogue ?? "",
      sound: shot.sound ?? "",
      asset: asset ? { kind: asset.kind, url: asset.url } : null,
    };
    at += dur;
    return clip;
  });
  return JSON.stringify({ schemaVersion: 1, title, width: 1080, height: 1920, fps: 30, duration: at, clips, caption: plan.caption ?? "", hashtags: plan.hashtags ?? [] }, null, 2);
}
