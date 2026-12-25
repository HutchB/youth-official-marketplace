import { describe, expect, it } from "vitest";
import { WorkbenchStore } from "../features/workbench/services/store";
import { ALL_TEMPLATES } from "../reference/template-index";
import { createFakeDeps, REMAKE_PLAN_JSON } from "./fake-deps";

function response(body: string, status = 200) {
  return { ok: status < 400, status, statusText: status === 200 ? "OK" : "Error", headers: {}, body };
}

describe("history restore and custom template library", () => {
  it("keeps generated remake assets in history so opening the record shows them", async () => {
    const fake = createFakeDeps({
      complete: (req) => (req.prompt.includes("复刻导演") ? REMAKE_PLAN_JSON : "{}"),
      fetch: (url) => {
        if (url.includes("v.douyin.com")) return response('<meta property="og:title" content="原帖"><meta property="og:image" content="https://cdn.example/c.jpg">');
        return response("", 404);
      },
    });
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    store.updateRemake({ url: "https://v.douyin.com/abc/", brief: "茶庄", targetPlatform: "抖音竖屏视频", language: "中文", sound: "先问我" });
    await store.parseRemake();
    await store.planRemake();
    await store.generateShotVideo(0);
    const record = store.getState().remakeHistory[0]!;
    expect(record.assets?.some((asset) => asset.kind === "video")).toBe(true);

    // 模拟重新打开历史记录
    store.openRemakeRecord(record.id);
    const restored = store.getState().remake;
    expect(restored.recordId).toBe(record.id);
    expect(restored.plan?.shots[0]?.visualPrompt).toBe("a teacup on a wooden table");
    expect(restored.assets.some((asset) => asset.kind === "video")).toBe(true);

    // 再生成一张图片也应写回同一条历史记录
    await store.generateShotImage(0);
    const latestRecord = store.getState().remakeHistory.find((item) => item.id === record.id)!;
    expect(latestRecord.assets?.some((asset) => asset.kind === "image")).toBe(true);
    expect(store.getState().remake.assets.some((asset) => asset.kind === "image")).toBe(true);
  });

  it("imports, exports, deduplicates and removes user templates", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    const pack = store.exportTemplatePack([
      {
        id: "my-brand-template",
        platform: "xiaohongshu",
        name: "我的品牌模板",
        summary: "三步介绍产品亮点",
        useWhen: "新品发布",
        instructions: "按封面/亮点/购买引导三页",
        output: "可编辑图文",
        previews: [],
        goals: ["新品发布"],
      },
    ]);
    const first = await store.importTemplates(pack);
    expect(first).toEqual({ ok: true, added: 1 });
    expect(store.getState().customTemplates).toHaveLength(1);
    expect(store.listTemplates().some((tpl) => tpl.id === "my-brand-template")).toBe(true);
    expect(store.getState().customTemplates[0]?.name).toBe("我的品牌模板");

    // 重复导入同 id 应更新而不是产生重复项
    const again = await store.importTemplates(JSON.stringify({ name: "改名模板", id: "my-brand-template", summary: "新摘要", platform: "tiktok" }));
    expect(again.added).toBe(1);
    expect(store.getState().customTemplates.filter((tpl) => tpl.id === "my-brand-template")).toHaveLength(1);
    expect(store.getState().customTemplates[0]?.name).toBe("改名模板");

    // 无效 JSON / 缺字段被拒绝
    expect((await store.importTemplates("{bad")).ok).toBe(false);
    expect((await store.importTemplates(JSON.stringify({ foo: "bar" }))).ok).toBe(false);

    // 与内置模板同 id 的导入不会覆盖内置模板，而是生成 -custom 副本
    const builtinId = ALL_TEMPLATES[0]!.id;
    const copy = await store.importTemplates(JSON.stringify({ id: builtinId, name: "我的内置副本", summary: "自定义副本", platform: ALL_TEMPLATES[0]!.platform }));
    expect(copy.ok).toBe(true);
    expect(store.getState().customTemplates.some((tpl) => tpl.id === `${builtinId}-custom`)).toBe(true);
    expect(store.listTemplates().find((tpl) => tpl.id === builtinId)?.name).toBe(ALL_TEMPLATES[0]!.name);

    await store.removeCustomTemplate("my-brand-template");
    expect(store.getState().customTemplates.some((tpl) => tpl.id === "my-brand-template")).toBe(false);
    expect(JSON.parse(fake.state.files["custom-templates.json"] ?? "[]").length).toBe(1);
  });
});
