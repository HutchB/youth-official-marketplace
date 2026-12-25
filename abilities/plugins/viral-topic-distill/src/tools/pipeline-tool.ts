import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { TOOL_IDS } from "../plugin-ids";
import type { CollectInput, RemakePlan, RunData, Topic } from "../domain/types";
import type { CarouselDoc } from "../domain/carousel";
import type { AppDeps } from "../features/workbench/services/deps";
import type { WorkbenchStore } from "../features/workbench/services/store";
import {
  buildCarouselChecklist,
  buildDeliveryChecklist,
  buildHtmlExport,
  buildSeriesPlan,
  buildSrt,
  buildStoryboardMarkdown,
  buildVoiceScript,
} from "../features/workbench/services/exporter";
import { SCOPES } from "./tool-helpers";

export interface PipelineInput {
  /** 用户的一句话需求（必填，除非给了 url）。 */
  goal?: string;
  /** 可选的参考链接；不填时使用搜集结果里的第一条公开爆款。 */
  url?: string;
  brief?: string;
  profile?: string;
  contentType?: "carousel" | "video" | "both";
  targetPlatform?: string;
  language?: string;
  sound?: string;
  templateId?: string;
  pages?: number;
  style?: string;
  shotLimit?: number;
  generateCovers?: boolean;
  generateCarousel?: boolean;
  generateRemake?: boolean;
  generateMedia?: boolean;
  saveFiles?: boolean;
  keywords?: string;
  channel?: string;
  reddit?: string;
  tiktokRange?: string;
  deep?: boolean;
  xAccounts?: string;
  xhsKeywords?: string;
  douyinKeywords?: string;
  wechatKeywords?: string;
}

const FORM_PRESETS: Array<{ test: RegExp; form: Partial<CollectInput> }> = [
  {
    test: /AI|人工智能|大模型|视频生成|数字人|剪辑|短剧|智能体/i,
    form: {
      keywords: "AI 视频教程",
      channel: "@aivideo",
      reddit: "artificial,editing,videoediting",
      xAccounts: "OpenAI,runwayml",
      xhsKeywords: "AI 视频教程",
      douyinKeywords: "AI 视频制作",
      wechatKeywords: "AI 视频工具",
    },
  },
  {
    test: /美食|烹饪|做饭|菜谱|食谱|烘焙|咖啡|茶/,
    form: {
      keywords: "美食教程",
      channel: "@food",
      reddit: "Cooking,FoodPorn",
      xAccounts: "Tasty",
      xhsKeywords: "美食教程",
      douyinKeywords: "美食做法",
      wechatKeywords: "美食教程",
    },
  },
  {
    test: /旅行|旅游|攻略|城市|出行|景点/,
    form: {
      keywords: "旅行攻略",
      channel: "@travel",
      reddit: "travel,TravelHacks",
      xAccounts: "NatGeo",
      xhsKeywords: "旅行攻略",
      douyinKeywords: "旅行攻略",
      wechatKeywords: "旅行攻略",
    },
  },
  {
    test: /穿搭|服装|时尚|美妆|护肤|彩妆|好物/,
    form: {
      keywords: "穿搭好物",
      channel: "@style",
      reddit: "femalefashionadvice,mensfashion",
      xAccounts: "Vogue",
      xhsKeywords: "穿搭分享",
      douyinKeywords: "穿搭教程",
      wechatKeywords: "穿搭好物",
    },
  },
  {
    test: /健身|运动|减脂|瑜伽|健康|养生/,
    form: {
      keywords: "健身教程",
      channel: "@fitness",
      reddit: "fitness,bodyweightfitness",
      xAccounts: "WHO",
      xhsKeywords: "健身教程",
      douyinKeywords: "健身教学",
      wechatKeywords: "健身教程",
    },
  },
  {
    test: /科技|数码|手机|电脑|评测|软件|工具/,
    form: {
      keywords: "数码评测",
      channel: "@tech",
      reddit: "gadgets,technology",
      xAccounts: "verge",
      xhsKeywords: "数码评测",
      douyinKeywords: "数码测评",
      wechatKeywords: "数码评测",
    },
  },
  {
    test: /学习|教育|考研|英语|职场|效率|读书/,
    form: {
      keywords: "学习方法",
      channel: "@study",
      reddit: "learnprogramming,GetStudying",
      xAccounts: "coursera",
      xhsKeywords: "学习方法",
      douyinKeywords: "学习技巧",
      wechatKeywords: "学习方法",
    },
  },
  {
    test: /历史|文化|博物馆|文物|考古|兵马俑|朝代|古代|国学|非遗/,
    form: {
      channel: "@history",
      reddit: "history,AskHistorians",
      xAccounts: "Historyinmemes",
    },
  },
  {
    test: /家居|装修|收纳|租房|好物|生活/,
    form: {
      keywords: "家居收纳",
      channel: "@home",
      reddit: "HomeImprovement,malelivingspace",
      xAccounts: "IKEA",
      xhsKeywords: "家居收纳",
      douyinKeywords: "家居好物",
      wechatKeywords: "家居收纳",
    },
  },
];

/** 从一句话需求里提取可用于平台搜索的短关键词（去掉请求客套、动作词、平台与任务后缀）。 */
export function extractTopicKeywords(goal: string): string {
  let text = String(goal ?? "").replace(/\s+/g, " ").trim();
  let previous = "";
  while (text !== previous) {
    previous = text;
    text = text.replace(/^(请|请你|请帮忙|帮我|帮忙|麻烦|给我|用|使用|通过|基于|我想|我要|我需要|能不能|可以)+/, "").trim();
  }
  const clause = text.split(/[，。！？；,.!?;\n\r]/)[0]?.trim() ?? text;
  let topic = clause;
  previous = "";
  while (topic !== previous) {
    previous = topic;
    topic = topic.replace(/^(做一个|做一条|做一组|做一篇|做|生成|制作|讲解|介绍|聊聊|说说|关于|围绕)+/, "").trim();
  }
  topic = topic
    .replace(/(的)?(小红书|抖音|视频号|TikTok|B站|bilibili|X|YouTube|Instagram)?(图文|视频|笔记|内容|文案|方案|教程)?(和|与|及)?(复刻|同款|全流程|流水线|搜集素材|收集素材|开始选题|出选题|生成选题|完成.*|.*流水线).*$/i, "")
    .replace(/(的)?(小红书|抖音|视频号|TikTok|B站|bilibili|X|YouTube|Instagram)?(图文|视频|笔记|内容|文案|方案)$/i, "")
    .replace(/的+$/, "")
    .trim();
  // 如果整句太长（含很多修饰），优先保留首个空格/的之前的主体，限制 24 字。
  if (topic.length > 24) {
    const trimmed = topic.split(/[的\s]/).filter(Boolean).slice(0, 6).join(" ").trim();
    topic = (trimmed || topic).slice(0, 24);
  }
  return topic || "爆款选题";
}

function compactGoal(goal: string): string {
  return extractTopicKeywords(goal);
}

/** 把一句话目标转成左侧「搜集配置」的全部字段；用户显式传入的值优先。 */
export function inferCollectForm(goal: string, input: Partial<PipelineInput> = {}): CollectInput {
  const topic = extractTopicKeywords(goal);
  const preset = FORM_PRESETS.find((item) => item.test.test(goal) || item.test.test(topic))?.form ?? {};
  const fallbackKeywords = topic.replace(/[^\u4e00-\u9fffA-Za-z0-9 ]/g, "").trim() || "爆款选题";
  const base: CollectInput = {
    keywords: fallbackKeywords,
    channel: "@contentcreator",
    reddit: "ContentCreation",
    tiktokRange: "近 30 天",
    deep: true,
    xAccounts: "OpenAI",
    xhsKeywords: fallbackKeywords,
    douyinKeywords: fallbackKeywords,
    wechatKeywords: fallbackKeywords,
  };
  const merged: CollectInput = {
    keywords: input.keywords?.trim() || preset.keywords || base.keywords,
    channel: input.channel?.trim() || preset.channel || base.channel,
    reddit: input.reddit?.trim() || preset.reddit || base.reddit,
    tiktokRange: input.tiktokRange?.trim() || base.tiktokRange,
    deep: input.deep ?? base.deep,
    xAccounts: input.xAccounts?.trim() || preset.xAccounts || base.xAccounts,
    xhsKeywords: input.xhsKeywords?.trim() || preset.xhsKeywords || fallbackKeywords,
    douyinKeywords: input.douyinKeywords?.trim() || preset.douyinKeywords || fallbackKeywords,
    wechatKeywords: input.wechatKeywords?.trim() || preset.wechatKeywords || fallbackKeywords,
  };
  return merged;
}

function coverRatioFor(platform: string): string {
  if (/TikTok|抖音|Shorts|视频号/.test(platform)) return "9:16";
  if (/X|Twitter/.test(platform)) return "16:9";
  if (/Instagram/.test(platform)) return "4:5";
  return "3:4";
}

function firstReferenceUrl(data: RunData): string {
  for (const key of ["yt", "tt", "ch", "dy", "xhs", "bili", "wx", "x", "rd"] as const) {
    const list = data[key] as unknown as Array<{ url?: string }> | undefined;
    const url = list?.find((item) => item?.url)?.url;
    if (url) return url;
  }
  return "";
}

function safeFileName(text: string): string {
  return text.replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "delivery";
}

function topicsMarkdown(topics: readonly Topic[], form: CollectInput): string {
  const lines = ["# 选题清单", "", `- 赛道关键词：${form.keywords}`, `- 对标频道：${form.channel}`, `- 社区：${form.reddit}`, ""];
  topics.forEach((topic, index) => {
    lines.push(`## ${index + 1}. ${topic.t}`, "", `- 依据：${topic.why}`, `- 形式：${topic.fmt ?? "图文"}`, "");
  });
  return lines.join("\n");
}

function remakePlanMarkdown(plan: RemakePlan, title: string): string {
  const parts = [buildStoryboardMarkdown(plan, title), ""];
  if (plan.instruction) parts.push("## 复刻指令", "", plan.instruction, "");
  if (plan.continuity) parts.push("## 全片连贯性", "", plan.continuity, "");
  if (plan.caption) parts.push("## 发布文案", "", plan.caption, "");
  if (plan.hashtags?.length) parts.push("", plan.hashtags.join(" "), "");
  return parts.join("\n");
}

export function createPipelineTool(
  deps: AppDeps,
  store: WorkbenchStore,
  openWorkbench?: () => void,
): PluginAgentToolRegistration<PipelineInput> {
  const tool: PluginAgentToolRegistration<any> = {
    id: TOOL_IDS.pipeline,
    label: "一键全流程（搜集→选题→封面/图文→复刻→交付）",
    description:
      "当用户在宿主对话中引用本插件（@爆款选题 / 提到爆款选题、复刻同款、出选题、图文画布等），或用一句话要求完成从搜集素材、出选题、封面/图文、复刻方案到交付的完整流程时，优先调用本工具。一次调用会自动：把一句话目标推断并填满左侧「搜集配置」全部字段（关键词、对标频道、Reddit、X、小红书、抖音、视频号、时间范围、深度读取）→ 搜集公开爆款 → 生成 10 个带依据选题 → 生成封面与可编辑图文（图文画布）→ 解析参考链接并生成复刻方案 → 用宿主视频/图片模型生成镜头素材 → 把交付文档写入当前会话工作区并在插件界面（选题、素材、图文画布、复刻面板）渲染全部结果，最后打开插件面板。仅当用户只需要单个步骤时才改用 viral_collect / viral_topics / viral_remake_plan 等单步工具。",
    parameters: {
      type: "object",
      properties: {
        goal: { type: "string", description: "用户的一句话需求，例如「做一条 AI 视频教程的小红书图文并生成复刻视频」。" },
        url: { type: "string", description: "可选参考链接；不填时自动选搜集结果里的第一条爆款链接。" },
        brief: { type: "string", description: "我的内容与目标；不填时使用 goal。" },
        profile: { type: "string", description: "我的定位；不填时根据 goal 生成。" },
        contentType: { type: "string", enum: ["carousel", "video", "both"], description: "交付内容类型，默认 both（图文 + 视频）。" },
        targetPlatform: { type: "string", description: "目标平台：小红书图文 / 抖音竖屏视频 / TikTok / X / YouTube Shorts / Instagram。" },
        language: { type: "string", description: "中文 / 英文 / 与原帖一致，默认中文。" },
        sound: { type: "string", description: "原片声音处理方式，默认先问我。" },
        templateId: { type: "string", description: "可选模板 id（来自 viral_templates）。" },
        pages: { type: "integer", minimum: 3, maximum: 12, description: "图文页数，默认 6。" },
        style: { type: "string", description: "图文风格提示（如 xhs / magazine / minimal）。" },
        shotLimit: { type: "integer", minimum: 1, maximum: 6, description: "生成视频/图片的镜头数，默认 1（控制耗时与费用）。" },
        generateCovers: { type: "boolean", description: "是否生成选题封面，默认 true。" },
        generateCarousel: { type: "boolean", description: "是否生成可编辑图文，默认 true。" },
        generateRemake: { type: "boolean", description: "是否生成复刻方案，默认 true。" },
        generateMedia: { type: "boolean", description: "是否调用宿主媒体模型生成视频/图片，默认 true。" },
        saveFiles: { type: "boolean", description: "是否把交付文档写入当前会话工作区，默认 true。" },
        keywords: { type: "string", description: "可选：赛道关键词覆盖。" },
        channel: { type: "string", description: "可选：YouTube 对标频道覆盖。" },
        reddit: { type: "string", description: "可选：Reddit 社区覆盖。" },
        tiktokRange: { type: "string", description: "可选：TikTok 时间范围覆盖。" },
        deep: { type: "boolean", description: "可选：是否读取字幕/热评。" },
        xAccounts: { type: "string", description: "可选：X 账号覆盖。" },
        xhsKeywords: { type: "string", description: "可选：小红书关键词覆盖。" },
        douyinKeywords: { type: "string", description: "可选：抖音关键词覆盖。" },
        wechatKeywords: { type: "string", description: "可选：视频号关键词覆盖。" },
      },
      additionalProperties: false,
    },
    scope_use: [...SCOPES],
    timeoutMs: 900_000,
    handler: async ({ trigger, session }) => {
      const input = (trigger.input ?? {}) as PipelineInput;
      const goal = String(input.goal ?? "").trim();
      const urlInput = String(input.url ?? "").trim();
      if (!goal && !urlInput) return { ok: false, error: "goal is required（请用一句话说明要做什么，例如：做一条 AI 视频教程的小红书图文和复刻视频）" };
      const contentType = input.contentType ?? "both";
      const wantCarousel = contentType !== "video" && input.generateCarousel !== false;
      const wantVideo = contentType !== "carousel";
      const wantRemake = input.generateRemake !== false;
      const warnings: string[] = [];
      const steps: Array<Record<string, unknown>> = [];

      await store.load();
      if (!store.getState().imageOptions.length || !store.getState().videoOptions.length) {
        await store.refreshModels();
      }

      // 1. 自动填满左侧表单的每一项
      const form = inferCollectForm(goal || urlInput, input);
      const profile = input.profile?.trim() || `围绕「${compactGoal(goal || urlInput)}」持续产出可复用的社媒内容`;
      await store.updateSettings({ me: profile });
      await store.updateForm(form);
      steps.push({ step: "form", filled: { ...form, me: profile } });

      // 2. 搜集公开素材
      await store.collect();
      let state = store.getState();
      if (state.error) warnings.push(`素材搜集：${state.error}`);
      const counts = {
        yt: state.data.yt.length,
        tt: state.data.tt.length,
        ch: state.data.ch.length,
        rd: state.data.rd.length,
        x: state.data.x.length,
        xhs: state.data.xhs.length,
        dy: state.data.dy.length,
        bili: state.data.bili.length,
        wx: state.data.wx.length,
      };
      const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
      const failures = state.logs.filter((entry) => !entry.ok).map((entry) => `${entry.label}: ${entry.err ?? "failed"}`);
      steps.push({ step: "collect", counts, total, failures });
      if (!total) {
        store.setActiveTab("M");
        openWorkbench?.();
        return {
          ok: false,
          error: "没有搜集到任何公开素材（网络或平台受限）。左侧表单已填好，可在插件面板查看失败记录后重试或改用示例数据。",
          steps,
          warnings,
        };
      }
      store.setActiveTab("M");

      // 3. 生成选题
      const targetPlatform = input.targetPlatform?.trim() || (contentType === "video" ? "抖音竖屏视频" : contentType === "carousel" ? "小红书图文" : "小红书图文");
      await store.generateTopics();
      state = store.getState();
      if (state.error) warnings.push(`出选题：${state.error}`);
      const topics = state.topics;
      steps.push({ step: "topics", count: topics.length, titles: topics.slice(0, 3).map((topic) => topic.t) });

      // 4. 封面
      let coverUrl = "";
      if (input.generateCovers !== false && topics.length && store.getState().imageOptions.length) {
        const ratio = coverRatioFor(targetPlatform);
        const okCover = await store.generateCover(0, ratio);
        const cover = store.getState().covers[0]?.[0];
        coverUrl = cover?.url ?? "";
        steps.push({ step: "cover", ok: okCover, ratio, url: coverUrl });
        if (!okCover) warnings.push(`封面生成失败：${store.getState().error ?? "未知错误"}`);
      } else if (input.generateCovers !== false) {
        warnings.push("未找到可用图片模型，已跳过封面生成");
      }
      store.setActiveTab("T");

      // 5. 可编辑图文（图文画布）
      let doc: CarouselDoc | null = null;
      if (wantCarousel && topics.length) {
        const previousError = store.getState().error;
        void previousError;
        await store.createCarouselFromTopic(0, { useAi: true, pageCount: input.pages ?? 6, style: input.style });
        const latest = store.getState();
        doc = latest.lastCarousel ?? latest.carousel;
        if (latest.error) warnings.push(`图文生成：${latest.error}`);
        if (doc) {
          await store.saveCarousel(doc);
          const withImages = doc.pages.filter((page) => page.blocks.some((block) => block.type === "image" && block.src)).length;
          steps.push({ step: "carousel", title: doc.title, pages: doc.pages.length, pagesWithImages: withImages, ratio: doc.ratio });
        }
      }

      // 6. 复刻方案
      let plan: RemakePlan | null = null;
      if (wantRemake) {
        const referenceUrl = urlInput || firstReferenceUrl(store.getState().data);
        store.updateRemake({
          url: referenceUrl,
          brief: input.brief?.trim() || goal || "按选题生成复刻方案",
          targetPlatform,
          language: input.language?.trim() || "中文",
          sound: input.sound?.trim() || "先问我",
          templateId: input.templateId?.trim() || "",
          post: null,
          plan: null,
          assets: [],
          error: null,
          message: null,
        });
        if (referenceUrl) {
          await store.parseRemake(referenceUrl);
          if (store.getState().remake.error) {
            warnings.push(`解析参考链接失败，改用文字 brief 生成方案：${store.getState().remake.error}`);
            store.updateRemake({ url: "", post: null, error: null });
          }
        }
        await store.planRemake();
        const remake = store.getState().remake;
        plan = remake.plan;
        if (remake.error) warnings.push(`复刻方案：${remake.error}`);
        steps.push({
          step: "remake",
          ok: Boolean(plan),
          post: Boolean(remake.post),
          title: plan?.title ?? remake.post?.title ?? "",
          shots: plan?.shots?.length ?? 0,
          caption: plan?.caption ?? "",
        });
      }

      // 7. 生成媒体（视频优先；没有视频模型时用图片兜底）
      let assets: Array<{ kind: "image" | "video"; url: string; prompt: string; shot?: number }> = [];
      if (input.generateMedia !== false && plan && plan.shots.length) {
        const shotLimit = Math.max(1, Math.min(plan.shots.length, input.shotLimit ?? 1));
        const hasVideo = store.getState().videoOptions.length > 0;
        const hasImage = store.getState().imageOptions.length > 0;
        if (wantVideo && hasVideo) {
          for (let i = 0; i < shotLimit; i += 1) {
            await store.generateShotVideo(i);
            if (store.getState().remake.error) {
              warnings.push(`第 ${i + 1} 镜视频生成失败：${store.getState().remake.error}`);
              store.updateRemake({ error: null });
              break;
            }
          }
          const afterVideo = store.getState().remake.assets;
          if (!afterVideo.some((asset) => asset.kind === "video") && hasImage) {
            warnings.push("视频模型没有返回可用视频，已改用宿主图片模型生成镜头图");
            for (let i = 0; i < shotLimit; i += 1) {
              await store.generateShotImage(i);
              const current = store.getState().remake.assets;
              if (current.length) store.updateRemake({ assets: current.map((asset, idx) => (idx === 0 ? { ...asset, shot: plan!.shots[i]?.no ?? i + 1 } : asset)) });
              if (store.getState().remake.error) {
                warnings.push(`第 ${i + 1} 镜图片生成失败：${store.getState().remake.error}`);
                store.updateRemake({ error: null });
                break;
              }
            }
            steps.push({ step: "media", kind: "image", requested: shotLimit, fallback: true });
          } else {
            steps.push({ step: "media", kind: "video", requested: shotLimit });
          }
        } else if (hasImage) {
          for (let i = 0; i < shotLimit; i += 1) {
            await store.generateShotImage(i);
            const current = store.getState().remake.assets;
            if (current.length) store.updateRemake({ assets: current.map((asset, idx) => (idx === 0 ? { ...asset, shot: plan!.shots[i]?.no ?? i + 1 } : asset)) });
            if (store.getState().remake.error) {
              warnings.push(`第 ${i + 1} 镜图片生成失败：${store.getState().remake.error}`);
              store.updateRemake({ error: null });
              break;
            }
          }
          steps.push({ step: "media", kind: "image", requested: shotLimit });
        } else {
          warnings.push("未配置宿主视频/图片模型，已保留逐镜提示词供稍后生成");
        }
        assets = store.getState().remake.assets.map((asset) => ({ kind: asset.kind, url: asset.url, prompt: asset.prompt, shot: asset.shot }));
        store.setActiveTab("R");
      }

      // 8. 交付落盘 + 插件界面渲染
      const files: string[] = [];
      let deliveryDir = "";
      const cwd = String((session as { cwd?: string } | undefined)?.cwd ?? "").trim();
      if (input.saveFiles !== false && cwd && deps.fs) {
        const title = plan?.title || doc?.title || topics[0]?.t || compactGoal(goal);
        const folder = `${safeFileName(title)}-${Date.now().toString(36)}`;
        deliveryDir = `${cwd.replace(/[\\/]+$/, "")}/viral-topic-distill-delivery/${folder}`;
        try {
          await deps.fs.createDirectory(deliveryDir);
          const write = async (name: string, content: string) => {
            await deps.fs!.writeFile(`${deliveryDir}/${name}`, content, "utf8");
            files.push(name);
          };
          await write("01-form.json", JSON.stringify({ goal, profile, form }, null, 2));
          await write("02-topics.md", topicsMarkdown(topics, form));
          if (doc) {
            await write("carousel.html", buildHtmlExport(doc));
            await write("carousel-project.json", JSON.stringify(doc, null, 2));
            await write("carousel-series-plan.json", buildSeriesPlan(doc));
            await write("carousel-checklist.md", buildCarouselChecklist(doc));
          }
          if (plan) {
            await write("media-manifest.json", JSON.stringify({ assets, warnings }, null, 2));
            await write("remake-plan.md", remakePlanMarkdown(plan, plan.title || topics[0]?.t || compactGoal(goal)));
            await write("voice-script.md", buildVoiceScript(plan, plan.title || compactGoal(goal)));
            await write("subtitles.srt", buildSrt(plan.shots ?? []));
            await write(
              "delivery-checklist.md",
              buildDeliveryChecklist(plan, assets, {
                continuity: store.getState().remake.continuity,
                hasVoiceover: Boolean(store.getState().remake.voiceover),
                hasMusic: Boolean(store.getState().remake.music),
                targetPlatform,
              }),
            );
          }
          await write(
            "summary.json",
            JSON.stringify(
              {
                goal,
                form,
                counts,
                topics,
                coverUrl,
                carousel: doc ? { title: doc.title, ratio: doc.ratio, pages: doc.pages.length } : null,
                remake: plan ? { title: plan.title, shots: plan.shots.length, caption: plan.caption, hashtags: plan.hashtags } : null,
                assets,
                warnings,
              },
              null,
              2,
            ),
          );
          store.recordDelivery({ dir: deliveryDir, files });
          steps.push({ step: "delivery", dir: deliveryDir, files });
        } catch (error) {
          warnings.push(`交付文件写入失败：${error instanceof Error ? error.message : String(error)}`);
        }
      }

      // 最终界面：有复刻方案时关闭画布浮层展示复刻面板与视频；纯图文任务则保留画布打开
      if (plan || !doc) store.closeCarousel();
      store.setActiveTab(plan ? "R" : topics.length ? "T" : "M");
      openWorkbench?.();
      store.showToast(`全流程完成：${topics.length} 个选题、${doc ? `${doc.pages.length} 页图文` : "未生成图文"}、${plan ? `${plan.shots.length} 镜方案` : "未生成方案"}、${assets.length} 个媒体`, "success");

      return {
        ok: Boolean(topics.length || doc || plan),
        goal,
        form,
        profile,
        steps,
        counts,
        failures,
        topics: topics.slice(0, 5),
        coverUrl,
        carousel: doc ? { title: doc.title, ratio: doc.ratio, pages: doc.pages.length, id: doc.id } : null,
        remake: plan ? { title: plan.title, shots: plan.shots.length, caption: plan.caption, hashtags: plan.hashtags, instruction: plan.instruction } : null,
        assets,
        files,
        deliveryDir,
        warnings,
        ui: {
          opened: Boolean(openWorkbench),
          activeTab: store.getState().activeTab,
          carouselSaved: Boolean(doc),
          remakeRendered: Boolean(plan),
          assetCount: assets.length,
        },
        note: "全部结果已渲染到插件界面：素材在「爆款素材」、选题与封面在「选题」、图文在「图文画布」（从顶部「继续上次图文」打开）、复刻方案与生成的视频/图片在「复刻」；交付文档已写入 deliveryDir。",
      };
    },
  };
  return tool;
}
