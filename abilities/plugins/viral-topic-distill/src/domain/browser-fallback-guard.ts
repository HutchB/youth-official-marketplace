/**
 * 宿主浏览器兜底节流器：访问用户已登录的小红书/抖音/视频号等页面时，避免高频自动搜索触发平台风控或账号风险。
 * 规则：同一平台冷却时间内最多访问一次；每轮搜集最多使用 maxPerRun 次浏览器兜底。
 */
export interface BrowserGuardDecision {
  allowed: boolean;
  reason?: string;
}

export class BrowserFallbackGuard {
  private lastAt = new Map<string, number>();
  private usedInRun = 0;

  constructor(
    private readonly options: { cooldownMs?: number; maxPerRun?: number; now?: () => number } = {},
  ) {}

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  /** 每次 collectRun 开始调用，重置本轮次数（冷却时间跨轮保持）。 */
  beginRun(): void {
    this.usedInRun = 0;
  }

  canUse(platform: string): BrowserGuardDecision {
    if (this.usedInRun >= (this.options.maxPerRun ?? 2)) {
      return { allowed: false, reason: "本轮已达到宿主浏览器兜底次数上限" };
    }
    const last = this.lastAt.get(platform) ?? 0;
    const elapsed = this.now() - last;
    if (last && elapsed < (this.options.cooldownMs ?? 5 * 60_000)) {
      return { allowed: false, reason: `同平台冷却中（${Math.ceil(((this.options.cooldownMs ?? 5 * 60_000) - elapsed) / 1000)}s）` };
    }
    return { allowed: true };
  }

  markUsed(platform: string): void {
    this.lastAt.set(platform, this.now());
    this.usedInRun += 1;
  }

  remainingInRun(): number {
    return Math.max(0, (this.options.maxPerRun ?? 2) - this.usedInRun);
  }

  reset(): void {
    this.lastAt.clear();
    this.usedInRun = 0;
  }
}

/** 进程内共享的默认节流器（卸载插件或重启后重置）。 */
export const sharedBrowserFallbackGuard = new BrowserFallbackGuard();
