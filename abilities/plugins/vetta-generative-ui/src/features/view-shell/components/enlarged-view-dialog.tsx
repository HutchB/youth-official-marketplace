import { __PluginI18nContext } from "@vetta-org/plugin-sdk";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@vetta-org/ui";
import type { ReactNode } from "react";
import en from "../../../../locales/en.json";
import zh from "../../../../locales/zh.json";
import { PLUGIN_ID } from "./plugin-scope";

/**
 * 放大查看的容器。
 *
 * 对话列最宽约 768px（宿主 `max-w-3xl`），生成出来的仪表盘、宽表格和自定义页面按桌面宽度
 * 排版时会被挤成换行或裁切。这里给内容一个接近桌面设计宽度的画布，高度占满可视区，内容自己滚。
 */
export const ENLARGED_WIDTH = 1180;

/**
 * 宿主把弹层 portal 到 `document.body`，那是插件 CSS `@scope` 与 i18n 目录之外：
 * 不重新建这两层，弹层里的界面会掉样式、文案会退化成裸 key。
 * 所以弹层内容自己带一份目录与 `data-vetta-plugin-root` 包装。
 */
const CATALOGS = { locales: { en, zh }, defaultLocale: "en" };

export function EnlargedViewDialog({
    title,
    description,
    onClose,
    children,
}: {
    title: string;
    description?: string;
    onClose: () => void;
    children: ReactNode;
}) {
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent
                aria-describedby={undefined}
                // maxWidth 必须显式覆盖：宿主 DialogContent 自带 24rem 上限，twMerge 后仍会被它压住。
                style={{
                    width: `min(${ENLARGED_WIDTH}px, calc(100vw - 3rem))`,
                    maxWidth: "none",
                    height: "min(88vh, 960px)",
                    gridTemplateRows: "auto minmax(0, 1fr)",
                    gap: "1rem",
                }}
            >
                <DialogHeader>
                    <DialogTitle className="truncate pr-8">{title}</DialogTitle>
                    {/* 标题只在这里出现一次：弹层里的视图不再重复渲染自己的页头。 */}
                    {description ? <p className="truncate pr-8 text-[13px] text-muted-foreground">{description}</p> : null}
                </DialogHeader>
                {/*
                 * `overflow:hidden` 只是把内容关在弹层里，真正滚的是子组件自己。
                 * 留 2px 内边距：卡片圆角、焦点环贴着裁剪边界时看起来就是「被切了一块」。
                 */}
                <div style={{ minHeight: 0, display: "flex", overflow: "hidden", padding: 2 }}>
                    <__PluginI18nContext.Provider value={CATALOGS}>
                        <div style={{ display: "contents" }} data-vetta-plugin-root={PLUGIN_ID}>
                            {children}
                        </div>
                    </__PluginI18nContext.Provider>
                </div>
            </DialogContent>
        </Dialog>
    );
}
