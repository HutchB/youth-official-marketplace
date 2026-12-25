import { useTranslation } from "@vetta-org/plugin-sdk";
import { useState } from "react";
import type { UiDocument } from "../../../domain/ui-schema";
import { EnlargeButton } from "../../view-shell/components/enlarge-button";
import { EnlargedViewDialog } from "../../view-shell/components/enlarged-view-dialog";
import type { ViewEnv } from "../view-env";
import { BlockView } from "./block-view";

/**
 * 声明式视图。
 *
 * `surface`：
 * - `inline` —— 嵌在对话里，宽度受宿主消息列（约 768px）约束，所以只做「塞得下」的排版；
 * - `enlarged` —— 在放大查看的弹层里，拿到接近桌面的宽度，同一个 document 再渲染一遍。
 *
 * 两层都用 `@container`：块组件按实际可用宽度排版，而不是按视口宽度——对话列窄、弹层宽，
 * 用视口断点会让整条会话在同一个宽度下被切成两种排版。
 */
export function UiView({
    document,
    env,
    surface = "inline",
}: {
    document: UiDocument;
    env: ViewEnv;
    surface?: "inline" | "enlarged";
}) {
    const { t } = useTranslation();
    const [enlarged, setEnlarged] = useState(false);
    const inline = surface === "inline";
    const heading = document.title ?? t("view.untitled");

    return (
        <div
            className={
                inline
                    ? // 宽度完全跟着对话列走：这里再套一层 `max-w-3xl` / `max-w-5xl`，用户把对话区拉宽后
                      // 卡片就停在旧宽度上，右边留一大块空白。
                      "relative my-2 w-full min-w-0 @container"
                    : "flex h-full min-h-0 w-full min-w-0 flex-col @container"
            }
        >
            {/*
             * 页头只在行内出现。放大弹层已经用它自己的标题栏渲染了同一段标题，
             * 视图再画一遍就是两行完全相同的文字。
             */}
            {inline && (document.title || document.description) ? (
                <header className="mb-5 pr-9">
                    {document.title ? <h3 className="text-base font-semibold tracking-tight text-foreground">{document.title}</h3> : null}
                    {document.description ? <p className="mt-1 text-[13px] text-muted-foreground">{document.description}</p> : null}
                </header>
            ) : null}
            {inline ? (
                <div className="absolute top-0 right-0">
                    <EnlargeButton onExpand={() => setEnlarged(true)} label={t("view.expand")} />
                </div>
            ) : null}
            {/*
             * 放大模式下滚动区是 `flex-1 min-h-0`，不是 `h-full`：标题在滚动区外面，
             * `h-full` 会让「标题 + 100% 高的滚动区」超出容器，超出那一段被弹层的
             * `overflow:hidden` 裁掉——最后一张卡看起来就是被圆角容器切了一半。
             * 左右下留出一点内边距：卡片自己的圆角边与焦点环不该贴着裁剪边界。
             */}
            <div
                // 放大模式的回归钩子：测试据此确认标题在滚动区外面，而不是被挤进裁剪边界。
                {...(inline ? {} : { "data-enlarged-scroll": "" })}
                className={
                    inline
                        ? "flex flex-col gap-5"
                        : "flex min-h-0 flex-1 flex-col gap-5 overflow-auto overscroll-contain px-0.5 pt-0.5 pb-2"
                }
            >
                {document.blocks.map((block, index) => (
                    <BlockView key={index} block={block} path={String(index)} env={env} />
                ))}
            </div>
            {inline && enlarged ? (
                <EnlargedViewDialog
                    title={heading}
                    description={document.description}
                    onClose={() => setEnlarged(false)}
                >
                    <UiView document={document} env={env} surface="enlarged" />
                </EnlargedViewDialog>
            ) : null}
        </div>
    );
}
