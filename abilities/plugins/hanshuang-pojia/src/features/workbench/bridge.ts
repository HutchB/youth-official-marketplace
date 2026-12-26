import type { PluginFsEntry } from "@vetta-org/plugin-sdk";
import type { LabState } from "../../domain/lab-mode";
import type { HostModelSnapshot, ProbeRecord } from "../../domain/refusal-probe";
import type { ReportMode, TriageReport } from "../../domain/report/report";
import type { TriageSample } from "../../domain/triage";
import type { MyCase } from "../../domain/my-cases";
import type { ChatOutcome, ChatState, LibraryEntry, WorkbenchSettings } from "./state";

export type NotifyVariant = "info" | "success" | "warning" | "error";

/**
 * 面板需要的宿主能力。装配层（index.tsx）用 PluginContext 实现，
 * 组件与 hooks 只依赖这个接口，测试里换成假实现即可，不需要 import SDK。
 */
/** 工作区 `reports/` 下的一份报告。 */
export interface ReportFile {
	readonly path: string;
	readonly name: string;
	readonly bytes: number;
}

export interface WorkbenchBridge {
	listFiles(directory: string): Promise<PluginFsEntry[]>;
	/**
	 * 读一篇 UTF-8 文本；缺文件、越界、非文本一律返回 null。
	 * 战例页用它读 scope.md 与 evidence/，不负责解释失败原因。
	 */
	readTextFile(path: string): Promise<string | null>;
	/** 只取元信息，用来在读取之前判断大小是否超过宿主上限。 */
	stat(path: string, cwd: string | null): Promise<{ size: number } | null>;
	loadSample(path: string, cwd: string | null): Promise<TriageSample>;
	/**
	 * 把用户选中的本机文件复制进工作区，返回复制后的路径。
	 * 项目外的字节只能经渲染进程 `File` 拿到，宿主的读取通道不认越界路径。
	 *
	 * 大文件分块传：`index` 从 0 递增，`last` 为真时装配层才真正写盘。
	 */
	importSample(file: { name: string; base64: string; index?: number; last?: boolean }, cwd: string | null): Promise<string>;
	analyse(sample: TriageSample, options: { mode: ReportMode; disabledRules: readonly string[] }): Promise<TriageReport>;
	notify(message: string, variant?: NotifyVariant): void;
	/** 实验环境开关的状态；对话里的 `lab：` 与面板开关写同一份。 */
	labMode(): Promise<LabState | null>;
	saveLabMode(state: LabState): Promise<boolean>;
	/**
	 * 上一次 `probe_refusal` 的落盘记录；没有就是 null。
	 *
	 * 按会话读（ADR 0023）：一次探测的结论属于产生它的那次对话，换会话看到别人的结论
	 * 就是串会话。
	 */
	probeRecord(sessionId: string | null): Promise<ProbeRecord | null>;
	/**
	 * 宿主当前在用什么模型：运行时每轮写、面板读。按会话，因为不同会话可能跑不同模型。
	 * 读不到（还没跑过一轮、或没授权 storage）就给 null —— 面板据此显示「尚未探测到」。
	 */
	hostModel(sessionId: string | null): Promise<HostModelSnapshot | null>;
	saveReport(report: TriageReport, mode: ReportMode, format: "markdown" | "json"): Promise<string | null>;
	/** 工作区 `reports/` 下的报告文件（对话里产出的那些）。 */
	listReports(): Promise<ReportFile[]>;
	/** 读一份报告的正文；读不到返回 null。 */
	readReport(path: string): Promise<string | null>;
	/** 把注入/卸载脚本落到工作区 `.hanshuang/inject/`，返回相对路径；失败返回 null。 */
	saveInjectScript(name: string, content: string): Promise<string | null>;
	/** 把一句英文指令送进对话：有活跃会话就直接发，没有就新开一个。 */
	chat(prompt: string, cwd: string | null): Promise<ChatOutcome>;
	/** 订阅宿主对话状态；返回退订函数。 */
	subscribeChat(listener: (state: ChatState) => void): () => void;
	/** 宿主私有存储；没有 storage 权限时全部返回 null / false，面板退回会话内状态。 */
	readState<T>(path: string): Promise<T | null>;
	writeState(path: string, value: unknown): Promise<boolean>;
	/** 列出一个前缀下实际存在的文件：设置页靠它确认「插件到底写了什么」。 */
	listState(prefix: string): Promise<string[]>;
	/** 一个前缀下真实的文件数与字节数；null = 存储不可用，`{files:0,bytes:0}` 才是真的空。 */
	stateUsage(prefix: string): Promise<{ files: number; bytes: number } | null>;
	/** 按路径删除；存储不可用时返回 false。 */
	removeState(paths: readonly string[]): Promise<boolean>;
	settings(): Promise<WorkbenchSettings | null>;
	saveSettings(settings: WorkbenchSettings): Promise<boolean>;
	/** 样本库按工作区分文件：换一个项目不该看到上一个项目的分析结果。 */
	library(cwd: string | null, sessionId: string | null): Promise<LibraryEntry[] | null>;
	saveLibrary(entries: readonly LibraryEntry[], cwd: string | null, sessionId: string | null): Promise<boolean>;
	/** 我的案例（面板自己沉淀的）：同样按工作区隔离。 */
	myCases(cwd: string | null): Promise<MyCase[] | null>;
	saveMyCases(cases: readonly MyCase[], cwd: string | null): Promise<boolean>;
	writeState(path: string, value: unknown): Promise<boolean>;
	settings(): Promise<WorkbenchSettings | null>;
	saveSettings(settings: WorkbenchSettings): Promise<boolean>;
}
