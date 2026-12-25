import "./style.css";
import type { ConversationState, Disposable, PluginContext } from "@vetta-org/plugin-sdk";
import { definePlugin, useActiveConversation } from "@vetta-org/plugin-sdk";
import { useEffect, useRef } from "react";
import { createBridgeClient } from "./domain/bridge-client";
import { conversationShape, shouldFollowTurn } from "./domain/conversation-shape";
import {
	claimPendingEngagement,
	clearEngagement,
	hasPanelBeenSeen,
	isStrixEngaged,
	lastSeenConversation,
	setStrixEngaged,
} from "./domain/engagement";
import { StrixTab } from "./features/scan-console/components/strix-tab";
import { useStrixSession } from "./features/scan-console/hooks/use-strix-session";
import { createServiceRuntime, type ServiceRuntime } from "./runtime";

/**
 * The tab's own keys, registered while the tab is the surface in front.
 *
 * a panel that behaves like an app has to answer keys even when the
 * focus sits in its own textarea — the launch screen's Ctrl+C previously worked only
 * if the pointer had not moved focus elsewhere, which reads as "shortcuts do nothing".
 * These go through the host's shortcut stack rather than a `document` listener, so the
 * host keeps ownership of what wins when scopes overlap.
 */
let registerShortcutScope: PluginContext["ui"]["registerShortcutScope"] | null = null;

const TAB_ID = "strix.console";
const ACTION_ID = "strix.activate";

/**
 * The tab root binds the panel to the host.
 *
 * `useActiveConversation()` is the wiring that makes this a first-class surface rather
 * than a silo, and it is now the *only* model in the picture: the panel reads the
 * conversation's model, workspace and streaming state, and every prompt it accepts is
 * delivered into that conversation. There is no `ctx.ai` call here — the host agent owns
 * the loop and reaches this plugin through its `strix_*` MCP tools.
 */
function StrixTabRoot({
	ctx,
	runtime,
	onQuit,
	onOpenPath,
}: {
	ctx: PluginContext;
	runtime: ServiceRuntime;
	onQuit: () => void;
	/** 在文件管理器里定位一条路径（宿主 official.shell）。 */
	onOpenPath: (path: string) => void;
}): React.ReactElement {
	// 必须把 params 转发下去：`t("scan.newRows", { count })` 若丢掉第二个参数，
	// 界面就会直接显示 `{count} 条新消息`——真机截图里的那个 bug。
	const t = (key: string, params?: Record<string, string | number>) => ctx.i18n.t(key, params);
	const conversation = useActiveConversation();
	// One client per mounted tab: rebuilding it during render would hand the hook a new
	// identity on every paint, and its effects would re-run the boot sequence forever.
	const client = useRef(createBridgeClient(() => runtime.ensureReady())).current;
	const session = useStrixSession({
		runtime,
		client,
		conversation,
		subscribe: (listener) => ctx.conversation.on(listener),
		// 面板唯一的“说”入口：文字交给宿主会话执行，插件不持有模型调用。
		sendPrompt: (text) => ctx.conversation.sendPrompt(text),
		// 连会话都没有时的退路：把话放回宿主输入框，宿主自己按当前目录建会话。
		insertText: (text) => ctx.conversation.insertText(text),
		// 拿不到工作目录时的退路：把话放进宿主输入框，让宿主的"新会话页"自己建会话。
		createSession: (cwd) => ctx.conversation.createSession(cwd),
		abort: () => ctx.conversation.abort(),
		// 宿主打开的工作目录：会话没有 cwd 时（新会话页、刚切目录）用它，而不是报"先打开目录"。
		workspaceRoot: () => {
			try {
				return ctx.fileExplorer.getWorkspaceRoots()[0]?.path;
			} catch {
				// 老宿主没有 workspace.read，或用户没打开目录：交给上层报错。
				return undefined;
			}
		},
		t,
	});

	// Keys the panel answers wherever focus sits inside it. Registered imperatively through
	// the host's stack (not a `document` listener) and re-reading the live
	// session through a ref, so the bindings do not need re-registering on every render.
	// `when: "always"` on purpose: the composer is a textarea, and a scope that skipped
	// editable targets would be dead exactly when the user is typing.
	const live = useRef(session);
	live.current = session;
	useEffect(() => {
		if (!registerShortcutScope) return;
		const scope = registerShortcutScope({
			id: "console",
			kind: "surface",
			bindings: () => [
				{ key: "mod+k", when: "always", run: () => void live.current.refresh() },
				{
					// Stop the run, not the tab: leaving while a scan is live loses the session.
					key: "escape",
					when: "always",
					run: () => {
						if (live.current.hostStreaming) void live.current.stop();
					},
				},
				{ key: "mod+shift+c", when: "always", run: () => onQuit() },
			],
		});
		return () => scope.dispose();
	}, [onQuit]);

	return (
		<StrixTab
			t={t}
			version={ctx.plugin.version}
			phase={session.phase}
			log={session.log}
			boot={session.boot}
			model={session.model}
			workspace={session.workspace}
			hostStreaming={session.hostStreaming}
			{...(session.live ? { live: session.live } : {})}
			{...(session.installing ? { installing: true } : {})}
			onOpenReport={session.onOpenReport}
			canStop={session.canStop}
			scope={session.scope}
			candidates={session.candidates}
			{...(session.capabilities ? { capabilities: session.capabilities } : {})}
			readOnly={session.readOnly}
			environment={session.environment}
			sandbox={session.sandbox}
			findings={session.findings}
			todos={session.todos}
			notes={session.notes}
			coverage={session.coverage}
			sessions={session.sessions}
			mcp={session.mcp}
			{...(session.budget ? { budget: session.budget } : {})}
			{...(session.telemetry ? { telemetry: session.telemetry } : {})}
			{...(session.history ? { history: session.history } : {})}
			{...(session.team ? { team: session.team } : {})}
			trace={session.trace}
			onOpenNote={session.onOpenNote}
			environmentMode={session.environmentMode}
			environmentReady={session.environment?.docker?.ready !== false}
			docker={session.docker}
			onPullImage={session.pullImage}
			onEnvironmentMode={(mode) => void session.setEnvironmentMode(mode)}
			onInstallDocker={() => void session.installDocker()}
			onRefreshEnvironment={() => void session.refresh()}
			forceLaunch={session.showLaunch}
			onOpenLaunch={session.openLaunch}
			onNewSession={() => void session.newSession()}
			onOpenWorkbench={session.openWorkbench}
			onOpenPath={onOpenPath}
			{...(session.coverageTally ? { coverageTally: session.coverageTally } : {})}
			busy={session.busy}
			stop={session.stop}
			clearTrace={session.clearTrace}
			send={session.send}
			onQuit={onQuit}
		/>
	);
}

/**
 * 在系统的文件管理器里定位一条路径。
 *
 * 只有一个入口能干净地做这件事：`ctx.official.shell.showItemInFolder`
 * （宿主刻意把 `file://` 从 `ui.openExternal` 里排除了）。它对非官方来源会抛错，
 * 所以这里**不吞异常**：抛出去让面板退回复制，而不是让用户点了没反应。
 */
async function revealPath(ctx: PluginContext, target: string): Promise<void> {
	await ctx.official.shell.showItemInFolder(target);
}

export default definePlugin({
	async activate(ctx: PluginContext): Promise<Disposable> {
		// 胶囊状态从零开始：宿主 reload 后胶囊回到「未开」，我们如果还记着上一个会话开着，
		// 两边不一致的结果就是「用户没开胶囊，面板却自己跳出来」。
		clearEngagement();
		const runtime = createServiceRuntime(ctx);
		// 先把 bridge 拉起再注册贡献：宿主的 MCP 贡献是「服务就绪才物化」的
		// （plugin-runtime-config-builder / resolveServiceMcp 返回 undefined 就跳过），
		// 所以等到用户点胶囊才启动，这一会话已经建好，`strix_*` 永远不会出现在工具表里。
		// 这里不 await：激活不能等一个子进程，失败了由胶囊/面板再报一次。
		void runtime.ensureReady().catch(() => undefined);
		// Captured once: the React tree needs it to register the panel's own keys, the same
		// pattern `notify` uses (a component cannot reach `ctx`).
		registerShortcutScope = ctx.ui.registerShortcutScope?.bind(ctx.ui) ?? null;

		const tab: Disposable = ctx.ui.registerActivityTab({
			id: TAB_ID,
			label: ctx.i18n.t("tab.label"),
			order: 31,
			scope_use: ["conversation", "project"],
			// Requirement: no panel until the user asks for one.
			initiallyVisible: false,
			component: () => (
				<StrixTabRoot
					ctx={ctx}
					runtime={runtime}
					// ctrl+c closes the tab, the way it quits the CLI: the screen is a
					// terminal, and the tab is what it occupies here.
					onQuit={() => ctx.ui.setActivityTabVisible(TAB_ID, false)}
					onOpenPath={(target) => void revealPath(ctx, target)}
				/>
			),
		});

		/**
		 * 轮次一开始就把面板带到前面（1.0.6）。
		 *
		 * 订阅挂在这里而不是组件里：宿主的 docked 面板关着时整棵子树是不挂载的
		 * （ActivityPanelView `renderDockedPanel = model.isOpen`），面板根本收不到事件，
		 * 也就无法自己跳出来。
		 *
		 * 三道门（1.0.6 审查后）：
		 *  1. 胶囊开着——这一轮交给了 Strix；没开就不是插件的活，抢焦点就是骚扰。
		 *  2. `hasPanelBeenSeen`——这个会话里面板确实开过。胶囊在状态机里也是个模块级布尔，
		 *     不然在 A 会话开着的胶囊会让 B 会话的面板被拽出来。
		 *  3. 传当前会话的 cwd——宿主在“没有活动工作区”时是**静默跳过**的
		 *     （plugin-ui-context: resolveActivityTabScopeKey 返回 null → no-activity-workspace），
		 *     不传 cwd 就只能在已有工作区的会话里生效，新会话页永远跳不过去。
		 *
		 * 不带 `width`：`openActivityTab` 已经把“上栏 + 激活 + 展开”做完了，再指定 max
		 * 等于每轮把用户手动拖的宽度覆掉，那不是“跳过去”。
		 */
		let activeConversation: Pick<ConversationState, "id" | "cwd" | "sessionPath"> = {
			id: null,
			cwd: null,
			sessionPath: null,
		};
		const turnFocus: Disposable = ctx.conversation.on((event) => {
			if (event.type === "conversation-changed") {
				activeConversation = {
					id: event.conversation.id,
					cwd: event.conversation.cwd,
					sessionPath: event.conversation.sessionPath,
				};
				// 在新会话页就先开了胶囊：这个 id 出现时把它接过去。
				claimPendingEngagement(event.conversation.id);
				return;
			}
			if (event.type !== "turn-start") return;
			// 第一道问的是「这个会话开没开胶囊」：胶囊按会话记（曾被写成模块级布尔，结果
			// 在 A 开过一次后，**每一个**会话的每一轮都把面板拽出来）。
			if (!shouldFollowTurn(conversationShape(activeConversation), isStrixEngaged(activeConversation.id))) return;
			try {
				// cwd 未知（团队会话很常见：override 的变化可能比我们订阅更早）时，
				// 退回面板上次记住的会话——它比"什么都不传"更可能落进正确的抽屉。
				const cwd = activeConversation.cwd ?? lastSeenConversation()?.cwd ?? null;
				ctx.ui.openActivityTab(TAB_ID, cwd ? { cwd } : undefined);
			} catch {
				// 老宿主没有这个方法：拿不到焦点不影响评估本身，不报错。
			}
		});

		const action: Disposable = ctx.ui.registerInputAction({
			id: ACTION_ID,
			label: ctx.i18n.t("action.label"),
			scope_use: ["conversation", "project"],
			onToggle: (active) => {
				setStrixEngaged(active === true, activeConversation.id);
				if (!active) {
					ctx.ui.setActivityTabVisible(TAB_ID, false);
					return;
				}
				ctx.ui.setActivityTabVisible(TAB_ID, true);
				// Enabling the chip is the moment the user expects the toolkit to exist. Install
				// and start the bridge now, not when a tab happens to mount: a capsule that only
				// sets a flag, while the service is not installed, does nothing at all.
				void runtime.ensureReady().catch((cause: unknown) => {
					ctx.ui.notify({
						message: `${ctx.i18n.t("log.bridgeError")}: ${cause instanceof Error ? cause.message : String(cause)}`,
						variant: "warning",
						durationMs: 8_000,
					});
				});
				ctx.ui.openActivityTab(TAB_ID, { width: "max" });
			},
			// The method travels with the prompt: the agent then knows which tools exist
			// and in what order to use them, without the user reciting a skill name.
			decoratePrompt: () => ({
				instructions: [ctx.i18n.t(runtime.lastStatus()?.phase === "ready" ? "prompt.instructions" : "prompt.instructionsStarting")],
			}),
		});

		return {
			dispose(): void {
				setStrixEngaged(false);
				turnFocus.dispose();
				action.dispose();
				tab.dispose();
				runtime.dispose();
			},
		};
	},
});
