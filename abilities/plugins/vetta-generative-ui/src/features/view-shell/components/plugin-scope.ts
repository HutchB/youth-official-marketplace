/**
 * 插件 id，与 `plugin.json` 一致。
 *
 * 宿主把插件 CSS 编译成 `@scope([data-vetta-plugin-root=<id>])`：渲染到 portal（详情弹层）
 * 的子树必须自己带上这个属性，否则插件自己的工具类全部失效。
 */
export const PLUGIN_ID = "vetta-generative-ui";
