import { createPortal } from "react-dom";
import type { ReactElement, ReactNode } from "react";
import { PLUGIN_ID } from "../../plugin-ids";

/**
 * 弹窗渲染到 document.body：离开活动栏/宿主页头的 stacking context，
 * 不会被宿主标签栏盖住或混进页头；同时补回插件根节点，让 @scope 样式继续生效。
 */
export function PluginPortal({ children }: { children: ReactNode }): ReactElement {
  if (typeof document === "undefined") return <>{children}</>;
  return createPortal(
    <div data-vetta-plugin-root={PLUGIN_ID} style={{ display: "contents" }}>
      <div className="vt-root" style={{ display: "contents" }}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
