/**
 * SVG slide helpers for the workspace view.
 *
 * Slides are rendered inside an <img> data URL. That keeps scripts inert but also
 * blocks relative network requests, so project-relative images are inlined as
 * base64 data URLs before the SVG becomes an image. finalize_svg already embeds
 * icons/images into svg_final; during authoring svg_output may still contain
 * `data-icon` placeholders, which simply stay unrendered in the live view.
 */

function decodeEntities(value: string): string {
	return value
		.replace(/&nbsp;/g, " ")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
		.replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
		.replace(/&amp;/g, "&");
}

export function plainSvgText(fragment: string): string {
	return decodeEntities(
		fragment
			.replace(/<style[\s\S]*?<\/style>/gi, " ")
			.replace(/<script[\s\S]*?<\/script>/gi, " ")
			.replace(/<[^>]+>/g, " "),
	)
		.replace(/\s+/g, " ")
		.trim();
}

/** Slide title for lists and captions: <title>, first meaningful <text>, filename. */
export function slideTitleFromSvg(svg: string, fileName: string): string {
	const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(svg)?.[1];
	const fromTitle = titleTag ? plainSvgText(titleTag) : "";
	if (fromTitle) return fromTitle.slice(0, 80);
	const candidates = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)]
		.map((match) => plainSvgText(match[1] ?? ""))
		.filter((text) => text.length > 1);
	if (candidates.length > 0) return candidates[0]!.slice(0, 80);
	return fileName.replace(/\.svg$/i, "");
}

export function isRemoteAsset(value: string): boolean {
	return /^(?:https?:|data:|blob:|mailto:|javascript:|#)/i.test(value);
}

export interface AssetResolver {
	/** Returns a data URL for a project-relative asset reference, or null. */
	resolve(assetPath: string): Promise<string | null>;
}

const HREF_PATTERN = /\b(href|xlink:href|src)="([^"]+)"/gi;

/** Inline relative image/font references so the SVG renders as a standalone image. */
export async function inlineSvgAssets(svg: string, resolver: AssetResolver): Promise<string> {
	const refs = new Set<string>();
	for (const match of svg.matchAll(HREF_PATTERN)) {
		const value = match[2];
		if (value && !isRemoteAsset(value)) refs.add(value);
	}
	const replacements = new Map<string, string>();
	await Promise.all(
		[...refs].map(async (ref) => {
			const dataUrl = await resolver.resolve(ref);
			if (dataUrl) replacements.set(ref, dataUrl);
		}),
	);
	if (replacements.size === 0) return svg;
	return svg.replace(HREF_PATTERN, (full, attr: string, value: string) => {
		const mapped = replacements.get(value);
		return mapped ? `${attr}="${mapped}"` : full;
	});
}

/**
 * 把幻灯片 SVG 修成可独立作为 <img src="data:image/svg+xml"> 加载的严格 XML：
 * - 移除 XML 声明 / DOCTYPE（避免外部实体与解析差异）
 * - 根 <svg> 缺少 xmlns / width / height 时补齐（否则 data URL 在浏览器里尺寸为 0 或破图）
 * - HTML 命名实体（&nbsp; 等）在 XML 中非法，转成等价字符；裸 & 转义为 &amp;
 * - 去掉 XML 不允许的控制字符
 */
export function normalizeStandaloneSvg(input: string): string {
	let svg = input.replace(/^\uFEFF/, "");
	svg = svg.replace(/<\?xml[^>]*\?>/gi, "").replace(/<!DOCTYPE[^>]*>/gi, "");
	svg = svg.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
	// XML 不认 HTML 命名实体：在 & 转义前替换为字面字符。
	const named: Record<string, string> = {
		nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", mdash: "—", ndash: "–", hellip: "…",
		ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", laquo: "«", raquo: "»", middot: "·",
		bull: "•", copy: "©", reg: "®", trade: "™", times: "×", divide: "÷", deg: "°", plusmn: "±",
	};
	svg = svg.replace(/&([a-zA-Z][a-zA-Z0-9]+);/g, (full, name: string) => named[name] ?? full);
	// 裸 & 会让 XML 解析失败：只转义不是合法数字/命名实体的 &。
	svg = svg.replace(/&(?!(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);)/g, "&amp;");
	// 根节点补齐 xmlns / 尺寸；viewBox 优先作为内在尺寸来源。
	const open = /<svg\b([^>]*)>/i.exec(svg);
	if (open) {
		let attrs = open[1] ?? "";
		const viewBox = /viewBox="\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)\s*"/i.exec(attrs);
		const w = viewBox ? Number(viewBox[3]) : 0;
		const h = viewBox ? Number(viewBox[4]) : 0;
		if (!/\bxmlns=/.test(attrs)) attrs += ' xmlns="http://www.w3.org/2000/svg"';
		if (/xlink:/.test(svg) && !/\bxmlns:xlink=/.test(attrs)) attrs += ' xmlns:xlink="http://www.w3.org/1999/xlink"';
		if (!/\bwidth=/.test(attrs) && w > 0) attrs += ` width="${w}"`;
		if (!/\bheight=/.test(attrs) && h > 0) attrs += ` height="${h}"`;
		svg = svg.slice(0, open.index) + `<svg${attrs}>` + svg.slice(open.index + open[0].length);
	}
	return svg;
}

export function svgToDataUrl(svg: string): string {
	const bytes = new TextEncoder().encode(normalizeStandaloneSvg(svg));
	let binary = "";
	const chunk = 0x8000;
	for (let offset = 0; offset < bytes.length; offset += chunk) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
	}
	return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/** Read the intrinsic viewBox aspect ratio of a slide, falling back to 16:9. */
export function svgAspectRatio(svg: string): number {
	const viewBox = /viewBox="\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)\s*"/i.exec(svg);
	if (viewBox) {
		const width = Number(viewBox[3]);
		const height = Number(viewBox[4]);
		if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) return width / height;
	}
	const width = /\bwidth="([\d.]+)/i.exec(svg)?.[1];
	const height = /\bheight="([\d.]+)/i.exec(svg)?.[1];
	if (width && height) {
		const ratio = Number(width) / Number(height);
		if (Number.isFinite(ratio) && ratio > 0) return ratio;
	}
	return 16 / 9;
}
