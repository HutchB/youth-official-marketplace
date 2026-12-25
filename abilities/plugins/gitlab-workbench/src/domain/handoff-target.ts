/**
 * 决定「交给 AI」的文本该落到哪个会话。
 *
 * 宿主只提供 `conversation.insertText`（写当前会话的输入框），没有「发到指定会话」的接口。所以
 * 默认行为要反过来做：**当用户正停在一个项目克隆的会话里时，先把话带到普通对话**——否则点插件
 * 里的按钮，内容就落在那个项目会话里，回到普通对话反而看不到。
 */
export type HandoffTarget = "chat" | "current";

export interface HandoffInput {
    /** 宿主当前显示的会话 cwd；没有活跃会话时为 null。 */
    activeCwd: string | null;
    /** 这个 cwd 是不是某个已配置项目的克隆目录。 */
    activeIsProject: boolean;
    /** 学到过的普通对话 cwd（插件在用户待在普通对话时记下来的）。 */
    chatCwd: string | null;
    target: HandoffTarget;
}

export type HandoffPlan =
    | { kind: "insert" }
    | { kind: "start-chat"; cwd: string }
    | { kind: "learn-chat"; cwd: string };

/**
 * `start-chat` 表示「先新建/切到普通对话再插入」，`learn-chat` 表示「这次就在当前会话插入，
 * 顺便把它的 cwd 记成普通对话」。
 */
/**
 * 决策顺序（与设置项一一对应）：
 *
 * 1. `target === "current"`：就地插入，从不切会话。
 * 2. 有记住的普通对话目录且不同于当前目录：切过去（这是「普通对话」唯一的依据）。
 * 3. 没有可用的普通对话目录：就地插入，并且如果当前不是项目克隆，顺手把当前目录记成普通对话。
 *
 * 关键点：**不按「当前是不是项目克隆」猜测意图**。之前用 `activeIsProject` 决定要不要切，
 * 用户在项目会话里点「起草 Issue」就被带走；现在只认用户显式选的目标 + 记住的目录。
 */
export function planHandoff({ activeCwd, activeIsProject, chatCwd, target }: HandoffInput): HandoffPlan {
    if (target === "current" || !activeCwd) return { kind: "insert" };

    const known = chatCwd && chatCwd !== activeCwd ? chatCwd : null;
    if (known) return { kind: "start-chat", cwd: known };

    // 没有可用的普通对话：就地插入；当前若确实是普通对话则记下来，供以后使用。
    if (!activeIsProject) return chatCwd === activeCwd ? { kind: "insert" } : { kind: "learn-chat", cwd: activeCwd };
    return { kind: "insert" };
}
