import type { CSSProperties, ReactElement } from "react";
import type { CarouselDoc, CarouselPage } from "../../../domain/carousel";

function family(value: string): string {
  if (value === "serif") return "Georgia,'Songti SC',serif";
  if (value === "mono") return "ui-monospace,Menlo,monospace";
  if (value === "hand") return "'Kaiti SC',cursive";
  return "'PingFang SC','Microsoft YaHei',sans-serif";
}

/** 左侧胶片栏用的真实页面微缩预览：等比缩放渲染所有文字/图片/背景块。 */
export function PageMiniPreview({ doc, page, width }: { doc: CarouselDoc; page: CarouselPage; width: number }): ReactElement {
  const scale = width / doc.width;
  const height = Math.round(doc.height * scale);
  return (
    <div className="relative overflow-hidden rounded-md bg-[var(--vt-well)]" style={{ width, height }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: doc.width, height: doc.height, background: page.background, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        {page.blocks.map((block) => {
          const base: CSSProperties = { position: "absolute", left: block.x, top: block.y, width: block.width, height: block.height, overflow: "hidden" };
          if (block.type === "image") {
            return block.src ? (
              <img key={block.id} src={block.src} alt="" style={{ ...base, borderRadius: block.radius ?? 0, objectFit: block.fit, objectPosition: `${Math.round((block.focalX ?? 0.5) * 100)}% ${Math.round((block.focalY ?? 0.5) * 100)}%`, filter: block.filter }} />
            ) : (
              <div key={block.id} style={{ ...base, borderRadius: block.radius ?? 0, background: "rgba(120,130,160,0.28)", border: "2px solid rgba(255,255,255,0.12)" }} />
            );
          }
          return (
            <div
              key={block.id}
              style={{
                ...base,
                fontSize: block.fontSize,
                fontWeight: block.fontWeight,
                fontFamily: family(block.fontFamily),
                color: block.color,
                background: block.background,
                textAlign: block.align,
                lineHeight: block.lineHeight,
                borderRadius: block.radius,
                padding: block.padding,
                boxSizing: "border-box",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {block.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}
