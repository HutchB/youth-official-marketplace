import { useEffect, useMemo, useState, type ReactElement } from "react";
import { useActivityTab } from "@vetta-org/plugin-sdk";
import type { TemplateEntry } from "../../../domain/types";
import type { WorkbenchStore } from "../services/store";
import { Button } from "../../../shared/components/button";
import { MetricChip } from "../../../shared/components/metric-chip";
import { PluginPortal } from "../../../shared/components/plugin-portal";
import { GENERIC_TEMPLATE_HTML } from "../../../reference/generic-template-html.generated";
import { TemplateCover } from "./template-cover";
import { SelectInput, TextInput } from "../../../shared/components/field";
import type { WorkbenchState } from "../services/store";
import { HostResultCard } from "./host-ai-view";

const PLATFORM_LABELS: Record<string, string> = {
  generic: "通用结构",
  xiaohongshu: "小红书",
  tiktok: "TikTok",
  instagram: "Instagram",
};

export function TemplatesPane({
  store,
  state,
  templates,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  templates: readonly TemplateEntry[];
}): ReactElement {
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("all");
  const [category, setCategory] = useState("all");
  const tab = useActivityTab();
  const [previewOpening, setPreviewOpening] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [hostGeneratingId, setHostGeneratingId] = useState<string | null>(null);
  const [guideTemplate, setGuideTemplate] = useState<TemplateEntry | null>(null);
  const [visible, setVisible] = useState(60);
  useEffect(() => {
    if (!guideTemplate) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setGuideTemplate(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guideTemplate]);
  const platforms = useMemo(() => [...new Set(templates.map((t) => t.platform))], [templates]);
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of templates) {
      for (const c of t.categories ?? []) counts.set(c, (counts.get(c) ?? 0) + 1);
      if (!t.categories?.length) for (const g of t.goals.slice(0, 1)) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return [...counts.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 24)
      .map(([name]) => name);
  }, [templates]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (platform !== "all" && t.platform !== platform) return false;
      if (category !== "all") {
        const tags = [...(t.categories ?? []), ...t.goals];
        if (!tags.some((tag) => tag === category || tag.includes(category))) return false;
      }
      if (!q) return true;
      const hay = [t.id, t.name, t.nameEn, t.summary, t.summaryEn, t.useWhen, ...t.goals, ...(t.categories ?? [])].join(" ").toLowerCase();
      return q.split(/\s+/).every((word) => hay.includes(word));
    });
  }, [templates, query, platform, category]);

  const use = (t: TemplateEntry) => {
    store.updateRemake({
      templateId: t.id,
      brief: `使用「${t.name}」结构：${t.useWhen}`,
    });
    store.setActiveTab("R");
    store.notify(`已套用模板：${t.name}`);
  };
  const downloadJson = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  const importFile = async (file?: File | null) => {
    if (!file) return;
    const text = await file.text();
    const result = await store.importTemplates(text);
    if (result.ok) {
      setPlatform("all");
      setCategory("all");
      setQuery("");
      setVisible(60);
    }
  };
  const customIds = new Set(state.customTemplates.map((tpl) => tpl.id));

  return (
    <div className="flex flex-col gap-4">
      <HostResultCard store={store} result={state.hostResult?.kind === "template" ? state.hostResult : null} />
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-card p-4">
        <div className="w-full [max-width:20rem]">
          <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索模板：观点解读 / 对比 / 带货 / 教程…" aria-label="搜索模板" />
        </div>
        <SelectInput value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="模板平台" className="w-40">
          <option value="all">全部平台</option>
          {platforms.map((p) => <option key={p} value={p}>{PLATFORM_LABELS[p] ?? p}</option>)}
        </SelectInput>
        <SelectInput value={category} onChange={(e) => setCategory(e.target.value)} aria-label="模板分类" className="w-40">
          <option value="all">全部分类</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </SelectInput>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[12px] text-muted-foreground">
            共 <MetricChip tone="violet">{templates.length}</MetricChip> 个模板{state.customTemplates.length ? <span>· 自定义 <MetricChip tone="amber">{state.customTemplates.length}</MetricChip></span> : " · 来自社区模板库"}
          </span>
          <label className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--vt-inset)] px-2.5 text-[12px] font-semibold whitespace-nowrap hover:bg-[var(--vt-wash)]">
            导入模板
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-label="导入模板文件"
              onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void importFile(file); }}
            />
          </label>
          <Button
            size="sm"
            variant="secondary"
            icon="download"
            disabled={!state.customTemplates.length}
            title="导出自己导入的模板（JSON，可再次导入）"
            onClick={() => downloadJson("我的模板.json", store.exportTemplatePack(state.customTemplates))}
          >
            导出我的模板
          </Button>
        </span>
      </div>

      {filtered.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3">
          {filtered.slice(0, visible).map((t) => (
            <article key={t.id} className="flex flex-col overflow-hidden rounded-xl bg-card">
              <TemplateCover template={t} store={store} />
              <div className="flex flex-1 flex-col gap-1.5 p-3">
                <div className="flex items-start gap-2">
                  <h3 className="m-0 min-w-0 flex-1 text-[14px] leading-snug font-bold break-words">{t.name}</h3>
                  <span className="flex shrink-0 items-center gap-1">
                    {customIds.has(t.id) ? <span className="rounded-full bg-[var(--vt-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--vt-accent-ink)]">自定义</span> : null}
                    <span className="rounded-full bg-[var(--vt-well)] px-2 py-0.5 text-[11px] font-bold text-muted-foreground">{PLATFORM_LABELS[t.platform] ?? t.platform}</span>
                  </span>
                </div>
                {t.nameEn && t.nameEn !== t.id ? <div className="text-[11px] text-muted-foreground">{t.nameEn}</div> : null}
                <p className="m-0 text-[12px] leading-relaxed break-words text-foreground/80">{t.summary}</p>
                <p className="m-0 text-[12px] leading-relaxed text-muted-foreground"><b>适用：</b>{t.useWhen}</p>
                <p className="m-0 text-[12px] leading-relaxed text-muted-foreground"><b>产出：</b>{t.output}</p>
                <div className="mt-auto grid gap-1.5 pt-2">
                  <Button variant="soft" className="w-full" onClick={() => use(t)}>用这个模板复刻 / 出选题</Button>
                  <Button
                    variant="primary"
                    className="w-full"
                    icon="spark"
                    busy={hostGeneratingId === t.id}
                    onClick={async () => {
                      if (hostGeneratingId) return;
                      setHostGeneratingId(t.id);
                      try {
                        await store.sendTemplateToAi(t, tab.cwd ?? "");
                      } finally {
                        setHostGeneratingId(null);
                      }
                    }}
                  >
                    {hostGeneratingId === t.id ? "正在发给宿主 AI…" : "交给宿主 AI 生成图文"}
                  </Button>
                  <Button
                    variant="secondary"
                    className="h-auto w-full py-1.5 text-center leading-snug whitespace-normal"
                    icon="spark"
                    busy={generatingId === t.id}
                    title="在插件全屏「图文画布」编辑器中生成并打开：可拖拽排版、改字换图、AI 修改与导出"
                    onClick={async () => {
                      if (generatingId) return;
                      setGeneratingId(t.id);
                      try {
                        await store.createCarouselFromTemplate(t, true);
                      } finally {
                        setGeneratingId(null);
                      }
                    }}
                  >
                    {generatingId === t.id ? "正在插件内生成并打开图文画布…" : "插件内生成可编辑图文（图文画布）"}
                  </Button>
                  <Button variant="ghost" className="w-full" disabled={Boolean(generatingId)} onClick={() => void store.createCarouselFromTemplate(t, false)}>用此模板快速草稿</Button>
                  {GENERIC_TEMPLATE_HTML[t.id] ? (
                    <Button
                      variant="ghost"
                      className="h-auto w-full py-1.5 text-center leading-snug whitespace-normal"
                      icon="external"
                      busy={previewOpening === t.id}
                      onClick={async () => {
                        if (previewOpening) return;
                        setPreviewOpening(t.id);
                        try {
                          await store.openHtmlInBrowser({
                            name: `${t.id}-community-template`,
                            html: GENERIC_TEMPLATE_HTML[t.id]!,
                            cwd: tab.cwd ?? undefined,
                          });
                        } finally {
                          setPreviewOpening(null);
                        }
                      }}
                    >
                      {previewOpening === t.id ? "正在外部浏览器打开…" : "在外部浏览器预览原版 HTML"}
                    </Button>
                  ) : null}
                  {t.guide ? (
                    <Button variant="ghost" className="w-full" onClick={() => setGuideTemplate(t)}>查看完整模板规范</Button>
                  ) : null}
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      size="sm"
                      icon="download"
                      onClick={() => downloadJson(`${t.id}.json`, store.exportTemplatePack([t]))}
                    >
                      导出模板
                    </Button>
                    {customIds.has(t.id) ? (
                      <Button size="sm" variant="ghost" className="text-red-600 dark:text-red-400" icon="trash" onClick={() => void store.removeCustomTemplate(t.id)}>删除模板</Button>
                    ) : (
                      <Button size="sm" variant="ghost" disabled>内置模板</Button>
                    )}
                  </div>
                  <p className="m-0 px-1 text-center text-[11px] leading-relaxed text-muted-foreground">生成后在「图文画布」里可拖拽排版、改字换图与导出。</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--vt-inset)] px-4 py-10 text-center text-[12.5px] text-muted-foreground">没有匹配的模板，换个关键词试试。</div>
      )}
      {filtered.length > visible ? (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setVisible((v) => v + 60)}>加载更多（已显示 {Math.min(visible, filtered.length)} / {filtered.length}）</Button>
        </div>
      ) : null}
      {guideTemplate ? (
        <PluginPortal>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`模板规范：${guideTemplate.name}`}
          className="fixed inset-0 z-[2147000000] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setGuideTemplate(null)}
        >
          <div className="vt-pop flex max-h-[88vh] w-full max-w-[780px] flex-col overflow-hidden rounded-xl bg-card" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-2 px-5 pt-4 pb-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-bold">完整模板规范 · {guideTemplate.name}</div>
                <div className="mt-0.5 text-[12px] text-muted-foreground">{PLATFORM_LABELS[guideTemplate.platform] ?? guideTemplate.platform} · {guideTemplate.nameEn ?? guideTemplate.id}</div>
              </div>
              <Button size="icon" variant="ghost" icon="close" title="关闭模板规范" aria-label="关闭模板规范" onClick={() => setGuideTemplate(null)} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
              <pre className="m-0 rounded-xl bg-[var(--vt-inset)] p-4 font-sans text-[12px] leading-relaxed whitespace-pre-wrap break-words">{guideTemplate.guide || "该模板暂无完整规范。"}</pre>
            </div>
          </div>
        </div>
        </PluginPortal>
      ) : null}
    </div>
  );
}
