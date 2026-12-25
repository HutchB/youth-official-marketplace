import "./style.css";
import { definePlugin } from "@vetta-org/plugin-sdk";
import type { PluginContext } from "@vetta-org/plugin-sdk";
import type { PluginToolCallSlotProps } from "@vetta-org/plugin-sdk";
import type { Disposable } from "@vetta-org/plugin-sdk";
import type { JSX } from "react";
import { CanvasController } from "./runtime";
import { canvasInstruction, isCanvasEngaged, setCanvasEngaged } from "./domain/canvas-engagement";
import { getCanvasSettings, loadCanvasSettings, rememberPanelLayout } from "./domain/canvas-settings";
import { BRAND_ICON_DATA_URL } from "./brand-icon";
import { PluginChipIcon } from "./shared/components/plugin-chip-icon";
import { VIEW_ID } from "./runtime-contract";
import { CanvasTabPanel } from "./features/canvas-tab/components/canvas-tab-panel";
import { CanvasView } from "./features/canvas-workspace/components/canvas-view";
import { AbilityWorkbenchEntry } from "./features/ability-detail/ability-workbench-entry";
import { CanvasToolCallCard } from "./features/canvas-activity/components/canvas-tool-call-card";
import { CanvasTurnSummary } from "./features/canvas-activity/components/canvas-turn-summary";
import type { CanvasWorkReportActions } from "./features/canvas-activity/components/canvas-work-report-card";
import { createCanvasLedgerStore } from "./domain/canvas-action-ledger";
import { CANVAS_TOOL_NAMES, canvasToolHostNames } from "./domain/canvas-tool-kinds";

/** 活动面板里的画布 tab id。 */
const TAB_ID = "canvas";

/**
 * 会话回复行里要换成卡片渲染的 MCP 工具。
 *
 * 名单来自 `canvas-tool-kinds.ts`，且是**全部** 34 个画布工具：
 * 锚点是「本轮最后一次画布调用」，只要有一个工具没注册，锚点就可能落在它身上，
 * 而那张卡不存在——仪表板随之消失。名单分散在两处就一定会漏，所以只留一处。
 */
const CARD_TOOL_NAMES = CANVAS_TOOL_NAMES;

/**
 * 一次激活独占的资源。宿主升级插件时会先激活新版本、再拆旧版本，两段生命周期
 * 因此交叠：句柄若放在模块作用域，旧激活的 cleanup 会释放掉新激活
 * 刚注册的视图，侧栏入口就此消失，直到重启 App 或重载插件。
 */
interface Activation {
  controller: CanvasController;
  ctx: PluginContext;
  disposables: Disposable[];
  timer: ReturnType<typeof setTimeout>;
  released: boolean;
}

let current: Activation | null = null;

/**
 * 打开画布面板：带上次记下的宽度，并把「用过」写下来。
 *
 * 宿主的拖拽不会回调插件，所以宽度只能在"我们自己打开"时同步一次；这是"记住上次打开的
 * 位置"能做的全部，不要宣称和用户手拖实时同步。
 */
function openCanvasTab(): void {
	const activation = current;
	if (!activation) return;
	const width = getCanvasSettings().panelWidth;
	activation.ctx.ui.openActivityTab(TAB_ID, width ? { width } : undefined);
	rememberPanelLayout({ tabPinned: true });
}

/** 幂等释放：cleanup 可能被宿主调用两次，宿主视图的 dispose 不耐受重复释放。 */
function release(activation: Activation): void {
  if (activation.released) return;
  activation.released = true;
  clearTimeout(activation.timer);
  setCanvasEngaged(false);
  for (const disposable of activation.disposables) disposable.dispose();
  void activation.controller.dispose();
  if (current === activation) current = null;
}

export default definePlugin({
  activate(ctx) {
    // 先撤上一份：同一 id 的视图短暂并存会让侧栏出现两个同名入口。
    if (current) release(current);

    // 服务一就绪就把画布面板打开（否则用户只看到空面板，还得自己找 tab）。
    const controller = new CanvasController(ctx, {
      onRunning: () => openCanvasTab(),
    });
    // 模型桥的执行侧必须早于视图存在：用户只要装了插件并启动过服务，画布的请求
    // 就该有人接。它自己会一直重试，shim 没起也不算错。
    controller.startBridge();

		void loadCanvasSettings(ctx);

		// 每个插槽独立注册：任一 registration 抛错（新增权限未被授予最常见）时，
		// 只丟掉那一个插槽，不能让整次 activate 失败——否则插件表现为「没装上」。
		const disposables: Disposable[] = [];
		const safely = (what: string, run: () => Disposable | null | undefined): void => {
			try {
				const disposable = run();
				if (disposable) disposables.push(disposable);
			} catch (error) {
				console.error(`[open-ai-canvas] ${what} 注册失败：`, error);
				// 静默失败正是「插件装了但侧栏没有」最难查的原因：注册抛错只进控制台，
				// 用户看不到任何提示，也分不清是权限没给还是参数不被接受。这里补一条 toast。
				try {
					ctx.ui.notify({
						title: "%name%",
						message: `插槽注册失败（${what}），相关界面不会出现`,
						variant: "error",
						error,
					});
				} catch {
					// notify 自身不可用时保持只写控制台，不能因为报错再抛一次。
				}
			}
		};

		// 本轮动作账本：汇报的唯一数据源。按宿主的轮次事件切分，
		// 时间窗不参与——「最近 30 分钟」不是「这一轮」。
		const ledger = createCanvasLedgerStore();
		/**
		 * 订阅会话事件需要 `agent.session.read`。把它包起来的原因不是「可能没有」，
		 * 而是**一个可选能力的失败不能拖垮整次激活**：宿主的 `require()` 会抛错，
		 * 而这一步排在所有插槽注册之前——抛了就等于侧栏、活动栏、输入栏全部消失，
		 * 表现成「插件装了但什么都没有」。权限缺失时降级为无账本（只少汇报卡）。
		 */
		const subscribeConversation = (): Disposable => {
			try {
				return ctx.conversation.on((event) => {
					switch (event.type) {
						case "turn-start":
							ledger.note({ type: "turn-start" });
							return;
						case "turn-end":
							ledger.note({ type: "turn-end" });
							return;
						case "tool-call-start":
							ledger.note({
								type: "tool-call-start",
								toolCallId: event.toolCallId,
								toolName: event.toolName,
								args: event.args,
							});
							return;
						case "tool-call-end":
							ledger.note({ type: "tool-call-end", toolCallId: event.toolCallId, isError: event.isError });
							return;
						case "conversation-changed":
							// 切会话即换账本：上一本的条目属于上一段对话，算进这一轮就是错的。
							ledger.note({ type: "conversation-changed", id: event.conversation.id });
							return;
						default:
							return;
					}
				});
			} catch (error) {
				console.error("[open-ai-canvas] 会话事件订阅失败（缺 agent.session.read？）：", error);
				try {
					ctx.ui.notify({
						title: "%name%",
						message: "缺少 agent.session.read 权限：本轮工作汇报不可用",
						variant: "warning",
						error,
					});
				} catch {
					// notify 不可用时保持只写控制台。
				}
				return { dispose: () => undefined };
			}
		};
		disposables.push(subscribeConversation());

		// 汇报上的出口。定位走 shim 新增的 `POST /__canvas/agent/command`：这是界面
		// 第一次能给画布页面下指令（此前只有 MCP 工具能），返回值是「几个页面在收」。
		const reportActions: CanvasWorkReportActions = {
			openCanvas: () => openCanvasTab(),
			async focusNode(input) {
				const base = controller.getViewUrl();
				if (!base) return null;
				try {
					const response = await fetch(`${base}/__canvas/agent/command`, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							type: "focus",
							...(input.canvasId ? { canvasId: input.canvasId } : {}),
							...(input.nodeId ? { nodeId: input.nodeId } : {}),
							...(input.label ? { label: input.label } : {}),
						}),
					});
					if (!response.ok) return null;
					const data = (await response.json()) as { viewers?: number };
					return typeof data.viewers === "number" ? data.viewers : null;
				} catch {
					return null;
				}
			},
		};

		safely("workspace-view", () => ctx.ui.registerWorkspaceView({
			id: VIEW_ID,
			// 宿主对 workspace view 的 `icon` **只接受 iconify class 字符串**
			// （PluginWorkspaceViewContribution 注释原文），不认 ReactNode / data URL。
			// 之前传 data:image/svg+xml;base64,… 被当成 class 名拼进 <span class>，
			// 于是侧栏那一项既没有图标也没有可点的形状——表现就是「插件装了但侧栏没有」。
			// 需要彩色图时用 `iconTint: false` + manifest 图标，而不是把 URL 塞进 icon。
			icon: "icon-[solar--videocamera-record-bold]",
			label: "%view.label%",
			description: "%view.description%",
			badge: { kind: "beta" },
			component: function CanvasWorkspaceView(): JSX.Element {
				return (
					<CanvasView
						controller={controller}
						setHeader={(header) => ctx.ui.setWorkspaceViewHeader(VIEW_ID, header)}
					/>
				);
			},
		}));

		// 能力中心详情页的直达入口：详细页里必须有一个能点的「打开工作台」按钮，
		// 用户才知道左侧「影策」工作区在哪里，不必猜入口。
		safely("ability-detail", () => {
			if (!ctx.permissions.has("ui.slot.ability-detail")) return null;
			return ctx.ui.registerAbilityDetailSlot({
				id: "open-ai-canvas:workbench-entry",
				abilityId: "open-ai-canvas",
				component: function CanvasAbilityDetailEntry(props: { abilityId: string; installed: boolean; enabled: boolean }): JSX.Element {
					return (
						<AbilityWorkbenchEntry
							abilityId={props.abilityId}
							installed={props.installed !== false}
							enabled={props.enabled !== false}
							onOpen={() => {
								try {
									const ui = ctx.ui as typeof ctx.ui & { openWorkspaceView?: (viewId: string) => void };
									if (typeof ui.openWorkspaceView !== "function") {
										throw new Error(ctx.i18n.t("abilityEntry.openFailed"));
									}
									ui.openWorkspaceView(VIEW_ID);
								} catch (error) {
									try {
										ctx.ui.notify({
											title: "%name%",
											message: ctx.i18n.t("abilityEntry.openFailed"),
											variant: "error",
											error,
										});
									} catch {
										// 插件已失活时忽略提示失败
									}
								}
							}}
						/>
					);
				},
			});
		});

		// 画布本体就在活动面板的 tab 里；侧栏视图负责启动/配置/诊断，两者不复用一块屏幕。
		safely("activity-tab", () => ctx.ui.registerActivityTab({
			id: TAB_ID,
			label: "%tab.label%",
			// 活动栏图标用官方彩色图标本体，而不是拿单色标记做 mask。
			// 0.1.60 用「白字 + 品牌底」拼出来，深色主题下看起来就是一块纯白，
			// 用户要的是原来那张彩色图标。
			// 显示尺寸仍是 16px：圆角与底色已经在 icon.svg 里，直接缩放即可，
			// 不再自己画一层底板（自己画会把圆角和外圈底色画重）。
			// 尺寸与圆角用内联样式：插件 Tailwind 规则被 @scope 包住，进不了宿主的标签栏，
			// 用 class 会退化成浏览器默认尺寸（这也是上一版只剩一块白的原因之一）。
			icon: (
				<img
					src={BRAND_ICON_DATA_URL}
					alt=""
					aria-hidden
					style={{ width: 16, height: 16, borderRadius: 4, display: "block", flexShrink: 0 }}
				/>
			),
			scope_use: ["conversation", "project"],
			// 注册只入池：打开画布时才上栏。
			initiallyVisible: false,
			component: function CanvasActivityTab(): JSX.Element {
				return <CanvasTabPanel controller={controller} />;
			},
		}));


		// 输入框开关：行内条目 + 激活后的胶囊。
		//
		// 点它不是「去侧栏看控制面板」，而是直接把画布打开：侧栏那个视图是诊断/启动/模型
		// 的控制台，不是画布本体，先跳过去再跳浏览器等于让用户多看一个与来意无关的页面。
		// 所以这里只做两件事：把服务拉起来，把画布在浏览器打开。控制台仍然可从侧栏进入。
		safely("input-action", () => {
			if (!ctx.permissions.has("ui.slot.input-action")) return null;
			ctx.ui.registerInputAction({
					id: "open-ai-canvas:canvas",
					// 与侧栏、面板、顶栏同一个名字（语言表 name），避免"列表里找不到"。
					label: "%name%",
					// 显式给内联图标：省略会回落 plugin.json#icon，在会话气泡里可能取不到而显示碎图。
					icon: <PluginChipIcon />,
					defaultActive: false,
					scope_use: ["conversation", "project"],
					onToggle(active) {
						setCanvasEngaged(active === true);
						if (active !== true) return;
						openCanvasTab();
						// 把服务拉起来即可：没就绪时 iframe 只会看到一个空面板。
						// 外部浏览器只由侧栏视图的按钮打开（或用户自己复制地址），
						// 这里再开一个窗口会与刚打开的面板抢焦点。
						void controller.ensureRunning().catch(() => undefined);
					},
					decoratePrompt: () => {
						if (!isCanvasEngaged()) return {};
						const state = controller.getState();
						return {
							instructions: [
								canvasInstruction({
									ready: state.phase === "running",
									...(state.origin ? { origin: state.origin } : {}),
									...(state.detail ? { detail: state.detail } : {}),
								}),
							],
						};
					},
				});
			return null;
		});

		// 会话里的可视化：本轮最后一次画布调用渲染成工作汇报仪表板，其余渲染成单行动作行
		// 。这是宿主唯一允许「插件渲染自己 agent 工具输出」的位置。
		if (ctx.permissions.has("ui.slot.tool-call")) {
			for (const name of CARD_TOOL_NAMES) {
				for (const [variant, hostName] of canvasToolHostNames(name).entries()) {
				safely(`tool-call:${name}:${variant}`, () =>
					ctx.ui.registerToolCallSlot({
						id: `open-ai-canvas:card:${name}:${variant}`,
						toolName: hostName,
						// 注册面只认识 toolCall；账本与出口从这里注入，卡片本身不碰 context。
						component: function CanvasActionCard(props: PluginToolCallSlotProps): JSX.Element {
							return <CanvasToolCallCard {...props} ledger={ledger} actions={reportActions} />;
						},
					}),
				);
				}
			}
		}

		// 会话页下方的一轮汇总：只在真的动过画布时出现（组件自己判空）。
		safely("turn-card", () => {
			if (!ctx.permissions.has("ui.slot.turn-card")) return null;
			return ctx.ui.registerTurnCard({
					id: "open-ai-canvas:turn-summary",
					// 宿主 fail-closed：不给 scope_use 就永远不挂载（这是"汇总卡不出现"的根因）。
					scope_use: ["conversation", "project"],
					component: function CanvasSummaryCard(): JSX.Element | null {
						return <CanvasTurnSummary ledger={ledger} actions={reportActions} />;
					},
				});
		});

		// 会话顶栏按钮：随时一键打开画布（不必先找输入栏的 chip）。
		// 宿主用 useAction 这个 hook 取声明：返回 null 即不显示，所以服务没跑时也不会占位。
		safely("header-action", () => {
			if (!ctx.permissions.has("ui.slot.header-action")) return null;
			return ctx.ui.registerHeaderAction({
				id: "open-ai-canvas:open",
				order: 40,
				pin: "prefer",
				useAction: () => ({
					title: "%name%",
					icon: <PluginChipIcon tone="mono" />,
					active: controller.getState().phase === "running",
					disabled: controller.getState().busy,
					disabledReason: controller.getState().busy ? "画布正在准备" : undefined,
					onClick: () => openCanvasTab(),
				}),
			} as Parameters<PluginContext["ui"]["registerHeaderAction"]>[0]);
		});

		// 先把它拉回「不上栏」再加载：`initiallyVisible` 只管「没记录时」，而用户先前用过
		// 输入栏开关后宿主会把 attach 记录按工作区持久化 —— 那些记录会让 tab 每次启动都
		// 自己回来，白白多一份 iframe。需要时用输入栏开关或面板的「+」打开。
		// 放在下一个宏任务：激活本身处在一轮渲染里，同步广播会让宿主同轮重入渲染。
		// 服务可能在我们激活前就 ready（上一次会话留下的进程），onRunning 不会再触发。
		// 所以再挂一条"有活动就开面板"的轻量监听：事件流里出现任何画布动作，就把面板摆出来。
		controller.watchActivityForAutoOpen(() => openCanvasTab());

		const timer = setTimeout(() => {
			// 用过画布 tab 的会话保持上栏，位置（宽度）也按上次恢复；没用过才撤下，
			// 避免"装完插件就多一张面板"。
			if (getCanvasSettings().tabPinned === true) {
				ctx.ui.setActivityTabVisible(TAB_ID, true);
				// 不再在这里 setActivityPanelWidth：每次激活都写宽度会把用户刚拖好的
				// 面板弹回去，"拖拽不自适应"就是这么来的。宽度只在 openCanvasTab() 里
				// 首次打开时给一次初值。
			} else {
				ctx.ui.setActivityTabVisible(TAB_ID, false);
			}
			void loadStateAndMaybeStart();
		}, 0);

		/**
		 * 读一次服务状态；**用过的机器上自动把服务拉起来**。
		 *
		 * 为什么必须在插件激活时做、而不是等面板打开：插件 MCP 是 service 类型，宿主在会话
		 * 组装时才解析它，服务没就绪就「defer mcp contribution」（宿主日志原话）。团队会话
		 * 不挂载插件 UI，没人点启动按钮，于是工具清单里永远没有 add_node——
		 * 用户在团队里看到的就是「本轮没有挂载影策画布 MCP」。
		 *
		 * 只对「用过画布」的机器自动启动（tabPinned）：首次安装时不替用户决定下载 250 MB
		 * 载荷；打开面板就上栏，让「自动激活并打开」这件事有可见结果，而不是静默。
		 */
		async function loadStateAndMaybeStart(): Promise<void> {
			await controller.ensureLoaded();
			const state = controller.getState();
			// 已经在跑就不抢焦点：上栏状态上面已经恢复，打开面板是用户自己的选择。
			if (state.phase === "running") return;
			if (getCanvasSettings().tabPinned !== true) return;
			if (state.phase === "installing" || state.phase === "starting" || state.phase === "stopping") return;
			// 已安装但没跑：拉起服务，让宿主下一次组装会话时能拿到 MCP 贡献。
			if (state.phase === "idle" || state.phase === "error") {
				await controller.ensureRunning();
				if (controller.getState().phase === "running") openCanvasTab();
			}
		}

		// 整套资源建好后才入册：中途抛错不会留下半份注册。
		const activation: Activation = {
			controller,
			ctx,
			disposables,
			timer,
			released: false,
		};
		current = activation;
		// 定时器已交给 activation.timer 管；这里不额外持有。

    return () => release(activation);
  },
  deactivate() {},
});
