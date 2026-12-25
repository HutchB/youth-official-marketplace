/**
 * 侧栏导航与活动标签卡的图标，都从 `assets/` 内联成 data: URL。
 *
 * 为什么要内联、而不是交给宿主回落到 `plugin.json#icon`：
 *   · 侧栏按钮由宿主渲染，插件 CSS 里的 iconify 规则被 `@scope` 包住，管不到它；
 *   · 宿主那份 `@source inline(...)` 白名单只覆盖内置插件；
 *   · 插件图标经 `vetta-plugin://` 分发时，在 CSS `mask-image` 里不保证被加载，
 *     而且不报错 —— 表现就是「侧栏那一项没有图标」。
 *
 * 为什么要两个文件：
 *   · 侧栏走 `mask-image`，mask 取的是不透明度。`assets/icon.svg` 带整块底色矩形，
 *     直接做 mask 会得到一整块实心方块。
 *     → 用 `assets/mark.svg`：透明底 + 只留图形，viewBox 紧贴包围盒（否则图形只占
 *       侧栏图标的四成，看起来就是「图标偏小」），颜色由 currentColor 跟随主题。
 *   · 活动标签卡的 icon 是 ReactNode，直接 `<img>` 显示彩色品牌图（icon.svg）。
 *
 * 两个源文件都在 `assets/`，由 scripts/sync-brand-icons.mjs 生成此文件，请勿手改常量。
 */
export const BRAND_ICON_DATA_URL =
	"data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAyNCIgaGVpZ2h0PSIxMDI0IiB2aWV3Qm94PSIwIDAgMTAyNCAxMDI0IiBmaWxsPSJub25lIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgogIDwhLS0g5qGM6Z2i5bqU55So5Zu+5qCH5bqV5Zu+77ya5ZOB54mM5bqV6ImyICsg5LuT5bqT546w5pyJ5qCH6K+G55qE5pS+5aSn5Ymv5pys77yId2ViL3B1YmxpYy9sb2dvLnN2Z++8ieOAggogICAgICAg5pu/5o2i5q2j5byP5Zu+5qCH5pe25L+d5oyBIDEwMjTDlzEwMjQg5pa55b2i5Y2z5Y+v77yMc2NyaXB0cy9nZW5lcmF0ZS1pY29ucy5zaCDkvJrph43mlrDnlJ/miJDmlbTlpZflsLrlr7jjgIIgLS0+CiAgPHJlY3Qgd2lkdGg9IjEwMjQiIGhlaWdodD0iMTAyNCIgcng9IjIzMCIgZmlsbD0iIzAwMDdjZCIvPgogIDxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDI1NiAyNTYpIHNjYWxlKDgpIiBmaWxsPSIjZmZmZmZmIj4KICAgIDxwYXRoIGQ9Ik02IDhIMzZWMTZIMTRWMzZIMjhWNDRINlY4Wk01OCAyMEgzNlYyOEg1MFY0OEgyOFY1Nkg1OFYyMFpNMjQgMjdINDBWMzdIMjRWMjdaIi8+CiAgPC9nPgo8L3N2Zz4K";

/** 透明底单色标记：给 CSS mask 用，不要把带底色的 icon.svg 拿来做 mask。 */
export const BRAND_MARK_DATA_URL =
	"data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDE2IiBoZWlnaHQ9IjM4NCIgdmlld0JveD0iMzA0IDMyMCA0MTYgMzg0IiBmaWxsPSJub25lIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgogIDwhLS0g5L6n5qCPIC8g5qCH562+5Y2h55So55qE5Y2V6Imy5qCH6K6w77ya6YCP5piO5bqVICsg5LiN6YCP5piO5Zu+5b2i77yMdmlld0JveCDntKfotLTlm77lvaLljIXlm7Tnm5LjgIIKICAgICAgIOS4pOS4que6puadn+mDveadpeiHquWuv+S4u++8muWvvOiIquWbvuagh+aYryBDU1MgYG1hc2staW1hZ2Vg77yI5Y+W5LiN6YCP5piO5bqm77yM5bim5bqV6Imy55qEIGljb24uc3ZnCiAgICAgICDlgZogbWFzayDkvJrlj5jmiJDlrp7lv4PmlrnlnZfvvInvvIzogIwgbWFzay1zaXplIOaYryBgY29udGFpbmDigJTigJR2aWV3Qm94IOiLpeeVmeedgCAxMDI0w5cxMDI0CiAgICAgICDnmoTnqbrnmb3vvIzlm77lvaLlj6rkvJrljaDkvqfmoI/lm77moIfnmoTlm5vmiJDvvIznnIvotbfmnaXlsLHmmK/jgIzlm77moIflgY/lsI/jgIHkuI3ljY/osIPjgI3jgIIKICAgICAgIOWbvuW9ouiMg+WbtO+8mnBhdGgg5Z2Q5qCHIHggNi4uNTggLyB5IDguLjU277yM57uPIHRyYW5zbGF0ZSgyNTYpIHNjYWxlKDgpIOWQjuS4ugogICAgICAgeCAzMDQuLjcyMCAvIHkgMzIwLi43MDTvvIzljbPov5nph4znmoQgdmlld0JveOOAguS4pOerr+WQhOeVmSAw77yM55SxIG1hc2stc2l6ZSDotJ/otKPnvKnmlL7jgIIgLS0+CiAgPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMjU2IDI1Nikgc2NhbGUoOCkiIGZpbGw9IiNmZmZmZmYiPgogICAgPHBhdGggZD0iTTYgOEgzNlYxNkgxNFYzNkgyOFY0NEg2VjhaTTU4IDIwSDM2VjI4SDUwVjQ4SDI4VjU2SDU4VjIwWk0yNCAyN0g0MFYzN0gyNFYyN1oiLz4KICA8L2c+Cjwvc3ZnPgo=";
