import type { CSSProperties } from "react";
import type { Block } from "../../../domain/ui-schema";
import type { ViewEnv } from "../view-env";
import { BlockStack } from "./block-stack";

interface ColumnsBlockProps {
    columns: Array<{ blocks: Block[] }>;
    weights?: number[];
    path: string;
    env: ViewEnv;
}

/**
 * 分栏只在「每栏都还有说话的空间」时才真正并排，否则堆叠。
 *
 * 对话列最宽约 768px：两栏各约 340px 已经算紧，三栏只剩 220px、四栏不到 160px，
 * 那种宽度下表头被压成一字一行、图表标签叠在一起——比堆叠难读得多。
 * 所以阈值按栏数给：2 栏 672px，3 栏 896px，4 栏 1024px；容器更窄就退回单列。
 */
const SPLIT_AT = {
    2: "@2xl:[grid-template-columns:var(--tracks)]",
    3: "@4xl:[grid-template-columns:var(--tracks)]",
    4: "@5xl:[grid-template-columns:var(--tracks)]",
} as const;

export function ColumnsBlock({ columns, weights, path, env }: ColumnsBlockProps) {
    const tracks = columns.map((_, index) => `minmax(0, ${weights?.[index] ?? 1}fr)`).join(" ");
    const split = SPLIT_AT[Math.min(columns.length, 4) as keyof typeof SPLIT_AT] ?? SPLIT_AT[2];
    return (
        <div className="@container min-w-0">
            <div className={`grid min-w-0 gap-5 ${split}`} style={{ "--tracks": tracks } as CSSProperties}>
                {columns.map((column, index) => (
                    <BlockStack key={index} blocks={column.blocks} path={`${path}.${index}`} env={env} />
                ))}
            </div>
        </div>
    );
}
