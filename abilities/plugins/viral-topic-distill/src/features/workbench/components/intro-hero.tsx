import { useState, type ReactElement } from "react";
import type { WorkbenchState, WorkbenchStore } from "../services/store";
import { SAMPLE_DATA } from "../../../reference/sample.generated";
import { fmt } from "../../../domain/format";
import { Button } from "../../../shared/components/button";
import { TextInput } from "../../../shared/components/field";
import { Icon } from "../../../shared/components/icons";
import heroBanner from "../../../assets/hero-banner.jpg";
import { PlatformIcon } from "../../../shared/components/platform-icon";

const PLATFORMS: Array<[string, string, string, string]> = [
  ["YouTube", "yt", "#ff0033", "免费公开页"],
  ["TikTok", "tt", "#00c2c7", "公开页"],
  ["Reddit", "rd", "#ff4500", "免费"],
  ["X", "x", "#667085", "公开页"],
  ["小红书", "xhs", "#ff2442", "公开页"],
  ["抖音", "dy", "#e5197e", "公开页"],
  ["B 站", "bili", "#00a1d6", "公开搜索兜底"],
  ["视频号", "wx", "#fa8c16", "公开索引 + 链接解析"],
];

export function IntroHero({ store, state }: { store: WorkbenchStore; state: WorkbenchState }): ReactElement {
  const [url, setUrl] = useState("");
  const sample = SAMPLE_DATA as unknown as { topics?: Array<{ t: string; why: string; fmt?: string }>; yt?: unknown[]; tt?: unknown[]; ch?: unknown[]; rd?: unknown[]; x?: unknown[]; xhs?: unknown[]; dy?: unknown[] };
  const topics = sample.topics ?? [];
  const counts = [sample.yt, sample.tt, sample.ch, sample.rd, sample.x, sample.xhs, sample.dy].map((a) => a?.length ?? 0);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const target = url.trim();
    if (!target) return;
    store.updateRemake({ url: target });
    store.setActiveTab("R");
    void store.parseRemake(target);
  };

  return (
    <div className="w-full min-w-0 max-w-none px-5 py-4">
      {state.error ? <div className="mb-4 rounded-xl bg-red-500/10 px-3.5 py-2.5 text-[12.5px] text-red-600 dark:text-red-400">{state.error}</div> : null}
      <div className="relative mb-4 overflow-hidden rounded-xl bg-[var(--vt-inset)]">
        <img src={heroBanner} alt="把爆款拆成选题，把灵感变成作品" className="absolute inset-0 size-full object-cover object-center" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(4,7,18,0.92)_0%,rgba(5,9,24,0.72)_38%,rgba(5,9,24,0.18)_72%,rgba(5,9,24,0)_100%)]" />
        <div className="relative flex min-h-[176px] flex-col justify-end gap-2 p-5 text-white sm:min-h-[196px] sm:p-6 md:min-h-[208px] md:p-7">
          <span className="w-fit rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold tracking-wide">数据 × 灵感 × 宿主模型</span>
          <h2 className="m-0 max-w-[34rem] text-[clamp(19px,2.2vw,30px)] leading-[1.15] font-extrabold tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)]">
            把爆款拆成选题，<br className="sm:hidden" />把灵感变成作品
          </h2>
          <p className="m-0 max-w-[36rem] text-[12.5px] leading-relaxed text-white/78 sm:text-[13.5px]">
            一次搜集多平台爆款 → 10 个带数据依据的选题 → 一键生成封面、可编辑图文与复刻分镜。全程使用宿主已配置模型，不需要额外 Key。
          </p>
        </div>
      </div>
      <h1 className="m-0 text-[clamp(22px,2.6vw,32px)] leading-[1.15] font-extrabold tracking-tight">
        今天该做什么选题？<br /><em className="not-italic text-primary">让数据告诉你。</em>
      </h1>
      <p className="mt-2 mb-4 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
        一次搜完 YouTube、TikTok、Reddit、B 站、小红书、抖音、微信视频号上你这个赛道的爆款，再一键出 10 个带数据依据的选题；也可以粘贴任意爆款链接，直接拆解并复刻同款。所有 AI 生成走宿主已经配置好的模型，不需要额外填 Key。
      </p>
      <div className="mb-4 flex min-w-0 flex-wrap items-center gap-2">
        {PLATFORMS.map(([name, key, color, tag]) => (
          <span key={name} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-card px-3 text-[12px] font-semibold whitespace-nowrap">
            <PlatformIcon source={key} size={16} />
            <span className="text-foreground/80" style={{ color }}>{name}</span>
            <span className="text-[11px] font-normal text-muted-foreground">{tag}</span>
          </span>
        ))}
      </div>

      <form onSubmit={submit} className="mb-2 flex min-w-0 flex-wrap items-center gap-2 rounded-xl bg-card p-2">
        <span className="pl-2 text-[12px] font-bold">复刻爆款</span>
        <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="已经有想做的爆款？粘贴抖音、小红书、X、TikTok、YouTube 等链接" aria-label="粘贴爆款链接" className="h-10 flex-1 text-[13.5px]" />
        <Button variant="primary" size="md" type="submit">复刻同款</Button>
      </form>
      <p className="m-0 mb-4 text-[12px] leading-relaxed text-muted-foreground">
        <b className="text-foreground/80">注意事项</b> 小红书 / 视频号用手机端复制链接；抖音手机端、电脑端都可以；整段分享文案直接粘进来也行，会自动识别链接。
      </p>

      <div className="rounded-xl bg-card p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <b className="text-[14px] font-bold">示例结果：AI 视频赛道</b>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary dark:bg-primary/15 dark:text-primary">真实示例数据</span>
          <span className="ml-auto text-[12px] text-muted-foreground">
            {counts.reduce((a, b) => a + b, 0)} 条内容 · {topics.length} 个选题
          </span>
        </div>
        <div className="divide-y divide-border">
          {topics.slice(0, 4).map((topic, index) => (
            <div key={index} className="flex gap-3 py-2.5">
              <span className="w-6 shrink-0 font-mono text-[15px] font-extrabold text-primary">{String(index + 1).padStart(2, "0")}</span>
              <div className="min-w-0">
                <div className="text-[13px] leading-snug font-bold">{topic.t}</div>
                <div className="mt-0.5 text-[12px] text-muted-foreground">{topic.why}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <Button variant="primary" icon="play" onClick={() => store.loadDemo()}>看完整示例 →</Button>
          <span className="flex items-center gap-1 text-[12px] text-muted-foreground"><Icon name="check" className="size-3.5" /> 示例数据可直接用来体验出封面、复制 Markdown</span>
        </div>
      </div>

    </div>
  );
}
