/**
 * 引擎健康状态 — 工作台顶栏与侧边栏连接管理页共用的状态源。
 *
 * 宿主托管服务在进程异常退出后会停在 failed；插件侧 HTTP 请求只拿到
 * "Service is not ready"，旧实现把它当成"启动中"并每 30s 才复查一次，而且只在
 * 面板首次挂载时调用一次 ensureEngineOnDemand，引擎被杀后界面会一直停在启动中，
 * 侧边栏还保留过期的"已连接"状态。这里统一：
 * - 挂载即按需拉起引擎；
 * - 未就绪时每秒复查，并调用 ensureEngineOnDemand 让宿主的 failed 服务重新启动；
 * - 就绪后低频复查，掉线后能自动恢复；
 * - 连续启动失败时显示异常，而不是永远显示启动中。
 */

import { useEffect, useState } from "react";
import { ensureEngineOnDemand } from "../../runtime";
import { ENGINE_NOT_READY, engineHealth } from "../services/engine-client";

export type EngineHealthState = "checking" | "ready" | "starting" | "error";

export interface EngineHealthStatus {
	readonly state: EngineHealthState;
	readonly version: string | null;
}

const READY_POLL_MS = 15_000;
const STARTING_POLL_MS = 1_000;
const ERROR_RETRY_MS = 30_000;
const MAX_START_ATTEMPTS = 3;

export interface UseEngineHealthOptions {
	readonly readyPollMs?: number;
	readonly startingPollMs?: number;
	readonly errorRetryMs?: number;
}

export function useEngineHealth(options: UseEngineHealthOptions = {}): EngineHealthStatus {
	const readyPollMs = options.readyPollMs ?? READY_POLL_MS;
	const startingPollMs = options.startingPollMs ?? STARTING_POLL_MS;
	const errorRetryMs = options.errorRetryMs ?? ERROR_RETRY_MS;
	const [status, setStatus] = useState<EngineHealthStatus>({ state: "checking", version: null });

	useEffect(() => {
		let alive = true;
		let timer: ReturnType<typeof setTimeout> | null = null;
		let startup: Promise<void> | null = null;
		let startAttempts = 0;
		let hardFailures = 0;

		const schedule = (delay: number): void => {
			if (!alive) return;
			if (timer) clearTimeout(timer);
			timer = setTimeout(() => {
				void poll();
			}, delay);
		};

		const startEngine = (): void => {
			if (startup || startAttempts >= MAX_START_ATTEMPTS) return;
			startAttempts += 1;
			startup = ensureEngineOnDemand()
				.catch(() => undefined)
				.finally(() => {
					startup = null;
				});
		};

		const poll = async (): Promise<void> => {
			if (!alive) return;
			try {
				const health = await engineHealth();
				if (!alive) return;
				startAttempts = 0;
				hardFailures = 0;
				setStatus({ state: "ready", version: health.version || null });
				schedule(readyPollMs);
			} catch (error) {
				if (!alive) return;
				const code = (error as { code?: string } | null)?.code;
				if (code === ENGINE_NOT_READY) {
					const canStart = !startup && startAttempts < MAX_START_ATTEMPTS;
					if (canStart) startEngine();
					if (startup || canStart) {
						setStatus({ state: "starting", version: null });
						schedule(startingPollMs);
						return;
					}
					// 本轮自动启动次数耗尽：显示异常，低频重试时再获得一轮预算。
					setStatus({ state: "error", version: null });
					startAttempts = 0;
					schedule(errorRetryMs);
					return;
				}
				hardFailures += 1;
				setStatus({ state: "error", version: null });
				if (hardFailures >= MAX_START_ATTEMPTS) return;
				schedule(Math.min(30_000 * 2 ** (hardFailures - 1), 5 * 60_000));
			}
		};

		startEngine();
		void poll();
		return () => {
			alive = false;
			if (timer) clearTimeout(timer);
		};
	}, [readyPollMs, startingPollMs, errorRetryMs]);

	return status;
}