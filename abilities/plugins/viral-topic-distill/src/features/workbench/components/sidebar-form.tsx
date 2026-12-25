import { useState, type ReactElement } from "react";
import type { WorkbenchState, WorkbenchStore } from "../services/store";
import { list } from "../../../domain/format";
import { Button } from "../../../shared/components/button";
import { MetricChip } from "../../../shared/components/metric-chip";
import { Field, SelectInput, Switch, TextInput } from "../../../shared/components/field";
import { PlatformIcon } from "../../../shared/components/platform-icon";

function iconLabel(source: "yt" | "tt" | "rd" | "x" | "xhs" | "dy" | "wx" | "bili", text: string): ReactElement {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <PlatformIcon source={source} size={14} />
      <span>{text}</span>
    </span>
  );
}

export function SidebarForm({ store, state }: { store: WorkbenchStore; state: WorkbenchState }): ReactElement {
  const [moreOpen, setMoreOpen] = useState(false);
  const form = state.settings.form;
  const kw = list(form.keywords).length;
  const freeJobs = kw * 2 + (form.channel.trim() ? 1 : 0) + list(form.reddit).length + (form.deep ? (kw || form.channel.trim() ? 3 + 3 : 0) : 0);
  const paidJobs = list(form.xAccounts).length + list(form.xhsKeywords).length + list(form.douyinKeywords).length + list(form.wechatKeywords).length;
  const collecting = state.busy === "collect";
  const topicBusy = state.busy === "topics";
  const hasData = (["yt", "tt", "ch", "cm", "rd", "x", "xhs", "dy", "bili", "wx"] as const).some((k) => state.data[k].length > 0);

  return (
    <div className="vt-rail-card flex h-full min-h-0 flex-col">
      <div className="grid min-w-0 flex-1 grid-cols-1 content-start gap-4 overflow-x-hidden overflow-y-auto px-4 py-4">
        <section className="min-w-0 space-y-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[12px] font-bold tracking-wide text-muted-foreground">
            <span>搜什么</span>
            <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-emerald-600 dark:text-emerald-400">宿主已配模型</span>
          </div>
          <Field label="我的定位（出选题时参考）">
            <TextInput value={state.settings.me} onChange={(e) => void store.updateSettings({ me: e.target.value })} placeholder="例：我做 AI 视频教程，发 X 和小红书" />
          </Field>
          <Field label={<span className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5"><span className="whitespace-nowrap">赛道关键词 ·</span> {iconLabel("yt", "YouTube")} <span>和</span> {iconLabel("tt", "TikTok")} <span className="whitespace-nowrap">都搜</span></span>}>
            <TextInput value={form.keywords} onChange={(e) => void store.updateForm({ keywords: e.target.value })} placeholder="AI video, AI tools" />
          </Field>
          <div className="grid min-w-0 gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr))]">
            <Field label={<span className="flex min-w-0 flex-wrap items-center gap-1">{iconLabel("yt", "YouTube 对标频道")}</span>}>
              <TextInput value={form.channel} onChange={(e) => void store.updateForm({ channel: e.target.value })} placeholder="@TheoreticallyMedia" />
            </Field>
            <Field label={<span className="flex min-w-0 flex-wrap items-center gap-1">{iconLabel("rd", "Reddit 社区")}</span>}>
              <TextInput value={form.reddit} onChange={(e) => void store.updateForm({ reddit: e.target.value })} placeholder="aivideo" />
            </Field>
          </div>
          <div className="flex min-w-0 flex-wrap items-end gap-2">
            <div className="min-w-[132px] flex-1">
              <Field label={<span className="flex min-w-0 flex-wrap items-center gap-1">{iconLabel("tt", "TikTok 时间")}</span>}>
                <SelectInput value={form.tiktokRange} onChange={(e) => void store.updateForm({ tiktokRange: e.target.value })}>
                  <option value="this-week">近一周</option>
                  <option value="this-month">近一个月</option>
                  <option value="">不限</option>
                </SelectInput>
              </Field>
            </div>
            <div className="flex h-8 shrink-0 items-center gap-2 rounded-lg bg-[var(--vt-inset)] px-2 text-[12px] whitespace-nowrap">
              <Switch checked={form.deep} onChange={(next) => void store.updateForm({ deep: next })} label="读开头字幕和热评" />
              <span>读开头字幕和热评</span>
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-2.5 pt-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[12px] font-bold tracking-wide text-muted-foreground">
            <span>更多平台对标</span>
            <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-amber-700 dark:text-amber-400">公开网页 + B 站 / 视频号索引</span>
          </div>
          <Field label={<span className="flex min-w-0 flex-wrap items-center gap-1">{iconLabel("x", "X 账号")}</span>}>
            <TextInput value={form.xAccounts} onChange={(e) => void store.updateForm({ xAccounts: e.target.value })} placeholder="op7418, dotey" />
          </Field>
          <Field label={<span className="flex min-w-0 flex-wrap items-center gap-1">{iconLabel("xhs", "小红书关键词")}</span>}>
            <TextInput value={form.xhsKeywords} onChange={(e) => void store.updateForm({ xhsKeywords: e.target.value })} placeholder="AI视频教程" />
          </Field>
          <Field label={<span className="flex min-w-0 flex-wrap items-center gap-1">{iconLabel("dy", "抖音关键词")}</span>}>
            <TextInput value={form.douyinKeywords} onChange={(e) => void store.updateForm({ douyinKeywords: e.target.value })} placeholder="AI视频教程" />
          </Field>
          <Field label={<span className="flex min-w-0 flex-wrap items-center gap-1">{iconLabel("wx", "微信视频号关键词")}</span>}>
            <TextInput value={form.wechatKeywords} onChange={(e) => void store.updateForm({ wechatKeywords: e.target.value })} placeholder="AI视频教程（Bing 公开索引，也可直接粘贴视频号链接解析）" />
          </Field>
          <div className="flex min-w-0 items-start gap-1.5 rounded-lg bg-[var(--vt-inset)] px-2 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <PlatformIcon source="bili" size={16} />
            <span className="min-w-0 break-words">B 站搜索自动跟随「赛道关键词」，作为公开网页兜底数据源</span>
          </div>
        </section>
      </div>

      <div className="vt-rail-foot min-w-0 shrink-0 px-4 py-3">
        {state.error ? <p className="m-0 mb-2 rounded-lg bg-red-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-red-600 dark:text-red-400">{state.error}</p> : null}
        {moreOpen ? (
          <div className="mb-2 flex flex-col gap-0.5 rounded-xl bg-[var(--vt-inset)] p-1.5">
            <button
              type="button"
              disabled={!hasData || topicBusy}
              onClick={() => { setMoreOpen(false); void store.generateTopics(); }}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold hover:bg-[var(--vt-wash)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>{topicBusy ? "出选题中…" : "出选题"}</span>
              <span className="text-[11px] font-normal text-muted-foreground">用当前素材生成</span>
            </button>
            <label title="导入素材 JSON" className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold hover:bg-[var(--vt-wash)]">
              <span>导入素材</span>
              <span className="text-[11px] font-normal text-muted-foreground">JSON</span>
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setMoreOpen(false);
                  void file.text().then((text) => store.importRunData(text, file.name.replace(/\.json$/i, "")));
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => { setMoreOpen(false); store.loadDemo(); }}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold hover:bg-[var(--vt-wash)]"
            >
              <span>看示例数据</span>
              <span className="text-[11px] font-normal text-muted-foreground">无需网络</span>
            </button>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-2.5 pt-1 pb-0.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">免费抓取 <MetricChip tone="emerald">{freeJobs}</MetricChip> 项</span>
              <span className="inline-flex items-center gap-1">额外平台 <MetricChip tone="amber">{paidJobs}</MetricChip> 项</span>
            </div>
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5 rounded-lg bg-[var(--vt-inset)] px-2.5 py-2">
          <span className="text-[11px] font-semibold text-muted-foreground">国内平台登录态（浏览器登录一次后可复用；自动搜集不会模拟登录）</span>
          <div className="flex flex-wrap gap-1.5">
            {([["xhs", "小红书"], ["dy", "抖音"], ["bili", "B 站"]] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                title={`在宿主浏览器中打开${label}登录窗口，登录一次后自动搜集会复用该登录态`}
                onClick={() => void store.openDomesticLogin(key)}
                className="rounded-md bg-card px-2 py-1 text-[11px] font-semibold text-foreground hover:bg-[var(--vt-wash)]"
              >
                {label}登录
              </button>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="primary" size="md" className="min-w-0 flex-1" busy={collecting} onClick={() => void store.collect()}>
            {collecting ? "收集中…" : "开始搜集"}
          </Button>
          <Button size="md" variant="secondary" className="shrink-0" title="更多操作" aria-label="更多操作" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}>
            {moreOpen ? "收起 ▴" : "更多 ▾"}
          </Button>
        </div>
      </div>
    </div>
  );
}
