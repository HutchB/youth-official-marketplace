import type { ConversationScenario, Disposable, PluginContext } from "@vetta-org/plugin-sdk";
import { VISUAL_ANSWER_GUIDANCE } from "./visual-answer-guidance";

const BLOCK_PRIORITY = 850;

const SCENARIO = new Set<string>(["im-claw", "conversation", "project", "batch", "automation", "kb-processing", "cli"]);

/**
 * 只能在文字里作答的场景：没有界面可以渲染视图，指导语放进去只会诱导模型调一个画不出来的工具。
 */
const NON_INTERACTIVE = new Set<string>(["batch", "automation", "kb-processing", "im-claw", "cli"]);

/**
 * 交互式会话才加这段指导语。
 *
 * 判据写成「排除已知的非交互场景」而不是「只认 conversation / project」：旧宿主或未来的
 * 新场景不会出现在白名单里，白名单写法会把指导语一起丢掉——模型只能凭工具描述猜，
 * 于是又回到用 Markdown 表格回答。反向写法最坏情况是多一段无害的提示。
 */
function isInteractive(scenario: string | undefined): boolean {
	if (!scenario) return true;
	if (SCENARIO.has(scenario)) return !NON_INTERACTIVE.has(scenario);
	return true;
}

export function registerPromptProvider(ctx: PluginContext): Disposable {
	return ctx.agent.registerSystemPromptProvider({
		id: "visual-answer-guidance",
		timeoutMs: 1000,
		handler({ plugin, session }) {
			if (!isInteractive(session.scenario as ConversationScenario | undefined)) return [];
			return [
				{
					type: "addBlock" as const,
					block: {
						id: `plugin.${plugin.id}.visual-answers`,
						content: VISUAL_ANSWER_GUIDANCE,
						priority: BLOCK_PRIORITY,
					},
				},
			];
		},
	});
}
