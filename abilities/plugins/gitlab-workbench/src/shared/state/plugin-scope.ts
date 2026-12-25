/**
 * 宿主弹窗（Dialog / Dropdown）会 portal 到 `document.body`，落在插件 CSS 作用域之外，
 * 于是里面的 Tailwind 类不再生效。把这两个属性摊到弹层内容上，样式就还在插件里。
 */
export const PLUGIN_ID = "gitlab-workbench";
export const PLUGIN_SCOPE_PROPS = { "data-vetta-plugin-root": PLUGIN_ID } as const;
