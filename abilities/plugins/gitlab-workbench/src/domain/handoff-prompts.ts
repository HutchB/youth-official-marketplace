import type { RemoteTarget } from "./instance";

/**
 * Prompts the AI receives when the user hands an item over.
 *
 * Each one carries what the model needs to start without asking again: where the clone is, which
 * branch, what the pipeline said. They all end with the same boundary — draft, do not publish — so
 * an accidental push never comes from a template.
 */
/**
 * 交给 AI 时的边界。中文为主——这些提示词是给用户自己看的，母语更省心。
 */
const RULES = `只在这个仓库里动手。改任何东西之前，先读相关代码和仓库已有的写法。
先给草稿并说明理由；提交、推送、合并、批准、评论、改远端都要等我确认。`;

export interface PipelineLine {
    id: number;
    status: string;
    ref?: string;
    web_url?: string;
}

/** 评审：要能直接贴到 MR 里的意见。 */
export function reviewPrompt(input: { target: RemoteTarget; mr: { iid: number; title: string; source_branch: string; target_branch: string }; pipeline?: PipelineLine }): string {
    return [
        `审查 ${label(input.target, input.mr)}「${input.mr.title}」，我要的是一份能直接贴进评论区的评审意见。`,
        branchLine(input.mr),
        input.pipeline ? pipelineLine(input.pipeline) : null,
        "",
        "1. 先看这次改动要解决的问题，再看实现是否真的解决了它；偏题或没解决的问题直接说出来。",
        "2. 按顺序检查：边界与空值 → 并发与失败重试 → 权限与注入面 → 是否补了对应测试 → 是否符合相邻文件的写法。",
        "3. 每条意见给三样东西：文件:行号、为什么是问题（一句话说清后果）、具体怎么改。",
        "4. 按「必须改 / 建议改 / 可以忽略」分三组，必须改的排前面。",
        "5. 没问题的部分用一句话说明你看过了，不要为了凑条数编问题。",
        "",
        RULES,
    ]
        .filter((line): line is string => line !== null)
        .join("\n");
}

/** 修流水线：先定位第一条真实报错，再改。 */
export function fixPipelinePrompt(input: {
    target: RemoteTarget;
    mr?: { iid: number; title: string; source_branch: string; target_branch: string };
    pipeline: PipelineLine;
    failedJobs: Array<{ name: string; status: string; failure_reason?: string | null; web_url?: string }>;
}): string {
    const jobs = input.failedJobs.filter((job) => job.status === "failed");
    return [
        input.mr ? `流水线 #${input.pipeline.id} 在 ${label(input.target, input.mr)}「${input.mr.title}」上失败了，先定位再修。` : `流水线 #${input.pipeline.id} 在 ${input.target.path} 上失败了，先定位再修。`,
        input.mr ? branchLine(input.mr) : `分支：${input.pipeline.ref ?? "未知"}`,
        pipelineLine(input.pipeline),
        jobs.length ? `失败的 job：\n${jobs.map((job) => `- ${job.name}${job.failure_reason ? `（${job.failure_reason}）` : ""}: ${job.web_url ?? ""}`).join("\n")}` : "没有报告具体失败的 job，需要从流水线日志里找。",
        "",
        "1. 先看失败 job 的日志尾部，指出第一条真正的报错（忽略紧跟其后的连锁噪音）。",
        "2. 判断是这次改动引入的，还是本来就有问题：前者直接修，后者先告诉我，不要顺手改无关代码。",
        "3. 修完在本地跑 CI 跑过的同一条命令，把通过的结果贴出来。",
        "",
        RULES,
    ].join("\n");
}

/** 判断阻塞点：给结论，不罗列可能性。 */
export function triagePrompt(input: { target: RemoteTarget; mr: { iid: number; title: string; source_branch: string; target_branch: string; head_pipeline?: { id: number; status: string } | null } }): string {
    return [
        `判断 ${label(input.target, input.mr)}「${input.mr.title}」现在卡在哪，我要一个明确结论。`,
        branchLine(input.mr),
        input.mr.head_pipeline ? pipelineLine({ id: input.mr.head_pipeline.id, status: input.mr.head_pipeline.status, ref: input.mr.source_branch }) : null,
        "",
        "1. 列出当前的阻塞项，按「合并前必须解决 / 可以后补」分组；没有阻塞就直说可以合。",
        "2. 每项写清是谁在等谁：等审批、等 CI、等回复，还是等改动。",
        "3. 给出你现在会做的第一件事，以及预计需要谁配合。",
        "",
        RULES,
    ]
        .filter((line): line is string => line !== null)
        .join("\n");
}

/** 起草一个合并请求：从当前分支的真实改动出发，别编。 */
export function draftPrPrompt(input: { target: RemoteTarget; branch: string; base: string | null; changed: number; ahead: number; lastCommit?: string | null }): string {
    return [
        `在这个仓库里起草一个合并请求：\`${input.branch}\` → \`${input.base ?? "默认分支"}\`。`,
        `当前状态：${input.changed} 个未提交改动，领先 ${input.ahead} 个提交${input.lastCommit ? `，最近提交「${input.lastCommit}」` : ""}。`,
        "",
        `1. 先跑 \`git status --porcelain\` 与 \`git diff\`，把真实改动读完；改动为空就先告诉我，不要编写描述。`,
        "2. 写一段标题（不超过 60 字，说清「做了什么」）+ 正文：\n   - 背景：为什么要改；\n   - 做法：关键取舍；\n   - 影响面：哪些表 / 模块 / 调用方会受影响；\n   - 自测：你实际跑了什么。",
        "3. 需要提交时，按逻辑分组提交（不要一个大提交），每条消息写清为什么。",
        "4. 推送与真正创建 MR 之前把命令和参数列给我确认——这两步我自己点。",
        "",
        RULES,
    ].join("\n");
}

/** 起草一个 Issue：把现象讲清楚，别急着给方案。 */
export function draftIssuePrompt(input: { target: RemoteTarget; title?: string; context?: string }): string {
    return [
        `在 ${input.target.path} 起草一个 Issue${input.title ? `，主题：「${input.title}」` : ""}。`,
        input.context ? `已知线索：\n${input.context.slice(0, 800)}` : null,
        "",
        "1. 先在仓库里找相关代码与测试，确认这个问题真实存在、影响哪些路径（贴文件:行号）。",
        "2. 按这三段写：\n   - 现象：谁在什么场景下遇到什么，附最小复现步骤；\n   - 期望：正确行为应该是什么；\n   - 环境：分支、版本、数据条件。",
        "3. 方案只放在最后一段，并且明确标「初步想法，待讨论」。",
        "4. 不要在正文里放内部地址、令牌或个人信息。",
        "5. 创建 Issue 之前把标题与正文给我确认。",
        "",
        RULES,
    ]
        .filter((line): line is string => line !== null)
        .join("\n");
}

/** Issue：先读懂现象再给方案，不要直接改。 */
export function issuePrompt(input: { target: RemoteTarget; issue: { iid: number; title: string }; description?: string | null }): string {
    return [
        `看 ${label(input.target, input.issue)}「${input.issue.title}」这条 Issue。`,
        input.description ? `正文摘要：\n${input.description.slice(0, 800)}` : null,
        "",
        "1. 先用两句话复述问题：谁在什么场景下遇到了什么。",
        "2. 在仓库里找到相关代码（贴出文件:行号），说明现状为什么会导致这个现象；找不到就直说找不到。",
        "3. 给 2–3 个可能原因，每个都写上「怎么验证才能排除它」。",
        "4. 最后给一个最小修复方案；不要直接改工作区，等我选。",
        "",
        RULES,
    ]
        .filter((line): line is string => line !== null)
        .join("\n");
}

/** 起草回复：给一条能直接发出去的评论，不要模棱两可。 */
export function replyPrompt(input: { target: RemoteTarget; item: { iid: number; title: string }; kind: "mr" | "issue"; latest?: string[] }): string {
    const what = input.kind === "mr" ? "合并请求" : "Issue";
    return [
        `给 ${label(input.target, input.item)}「${input.item.title}」这条${what}起草一条回复。`,
        input.latest?.length ? `最近的讨论：\n${input.latest.slice(-2).map((line) => `- ${line}`).join("\n")}` : null,
        "",
        "1. 先复述对方的问题或顾虑，确认你理解对了。",
        "2. 给结论：同意 / 不同意 / 还需要什么信息，各自说清理由。",
        "3. 需要我补动作的话，写成「我会在 X 之前做 Y」这种可核对的句子。",
        "4. 控制在 150 字以内，不要客套话，不要分点罗列。",
        "",
        RULES,
    ]
        .filter((line): line is string => line !== null)
        .join("\n");
}

/** Branch-level work: commit, push, pull, or open a merge request. */
export function branchStepPrompt(input: {
    step: "commit-and-mr" | "pull" | "push-and-mr" | "create-mr";
    target: RemoteTarget;
    branch: string;
    defaultBranch: string | null;
    changed: number;
    ahead: number;
    behind: number;
}): string {
    const { step, target, branch, defaultBranch, changed, ahead, behind } = input;
    const head = (() => {
        switch (step) {
            case "commit-and-mr":
                return `这个分支（${branch}）有 ${changed} 个文件没提交，帮我整理成一个提交并发起 MR。`;
            case "pull":
                return `这个分支（${branch}）比远端落后 ${behind} 个提交，帮我把更新拉下来并处理冲突。`;
            case "push-and-mr":
                return `这个分支（${branch}）还没推送到远端，${ahead > 0 ? `本地领先 ${ahead} 个提交，` : ""}帮我推送并发起 MR。`;
            case "create-mr":
                return `这个分支（${branch}）已经有上游了，帮我把它开成到 ${defaultBranch ?? "默认分支"} 的 MR。`;
        }
    })();
    return [
        head,
        `项目：${target.path}。`,
        "",
        "先看 git status 与最近的提交，把要提交的内容按逻辑分组；提交信息说清「改了什么、为什么」，不要罗列文件名。",
        "MR 描述包含：动机、做法、验证方式（跑了什么命令）、风险点。",
        "推送、创建 MR 之前先给我看一遍要执行的动作。",
        "",
        RULES,
    ].join("\n");
}

export function pipelineLine(pipeline: PipelineLine): string {
    const parts = [`Pipeline #${pipeline.id}: ${pipeline.status}`];
    if (pipeline.ref) parts.push(`on ${pipeline.ref}`);
    if (pipeline.web_url) parts.push(pipeline.web_url);
    return parts.join(" · ");
}

function branchLine(mr: { source_branch: string; target_branch: string }): string {
    return `Branch ${mr.source_branch} → ${mr.target_branch}.`;
}

/** `group/project!128` — the form GitLab itself uses in conversation. */
export function label(target: RemoteTarget, mr: { iid: number }): string {
    return `${target.path}!${mr.iid}`;
}
