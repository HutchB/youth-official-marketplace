/**
 * 把 assets/icon.svg（彩色底）与 assets/mark.svg（透明底单色）内联进 src/brand-icon.ts。
 *
 * 为什么必须生成而不是手写：侧栏与活动标签卡都要 data: URL（插件 CSS 的 iconify 规则
 * 被 @scope 包住，宿主也不给插件图标做 @source inline）。手抄 base64 的结果就是两处
 * 源文件改了、常量没跟上——侧栏图标会一直停在旧的可视尺寸上。
 *
 * 跑法：node scripts/sync-brand-icons.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

const read = (name) => fs.readFileSync(path.join(root, "assets", name));
const icon = read("icon.svg").toString("base64");
const mark = read("mark.svg").toString("base64");

const source = `/**
 * 侧栏导航与活动标签卡的图标，都从 \`assets/\` 内联成 data: URL。
 *
 * 为什么要内联、而不是交给宿主回落到 \`plugin.json#icon\`：
 *   · 侧栏按钮由宿主渲染，插件 CSS 里的 iconify 规则被 \`@scope\` 包住，管不到它；
 *   · 宿主那份 \`@source inline(...)\` 白名单只覆盖内置插件；
 *   · 插件图标经 \`vetta-plugin://\` 分发时，在 CSS \`mask-image\` 里不保证被加载，
 *     而且不报错 —— 表现就是「侧栏那一项没有图标」。
 *
 * 为什么要两个文件：
 *   · 侧栏走 \`mask-image\`，mask 取的是不透明度。\`assets/icon.svg\` 带整块底色矩形，
 *     直接做 mask 会得到一整块实心方块。
 *     → 用 \`assets/mark.svg\`：透明底 + 只留图形，viewBox 紧贴包围盒（否则图形只占
 *       侧栏图标的四成，看起来就是「图标偏小」），颜色由 currentColor 跟随主题。
 *   · 活动标签卡的 icon 是 ReactNode，直接 \`<img>\` 显示彩色品牌图（icon.svg）。
 *
 * 两个源文件都在 \`assets/\`，由 scripts/sync-brand-icons.mjs 生成此文件，请勿手改常量。
 */
export const BRAND_ICON_DATA_URL =
	"data:image/svg+xml;base64,${icon}";

/** 透明底单色标记：给 CSS mask 用，不要把带底色的 icon.svg 拿来做 mask。 */
export const BRAND_MARK_DATA_URL =
	"data:image/svg+xml;base64,${mark}";
`;

fs.writeFileSync(path.join(root, "src", "brand-icon.ts"), source);
console.log("[sync-brand-icons] wrote src/brand-icon.ts", { icon: icon.length, mark: mark.length });
