import { describe, expect, it } from "vitest";
import { WorkbenchStore, decorateExternalHtml } from "../features/workbench/services/store";
import { createFakeDeps } from "./fake-deps";
import { ALL_TEMPLATES } from "../reference/template-index";

describe("host conversation result rendering", () => {
  it("renders host topics response into the topics panel", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.loadDemo();
    await store.sendTopicsToAi("/tmp/project");
    const task = store.getState().hostTask;
    expect(task?.kind).toBe("topics");
    expect(task?.status).toBe("running");
    store.handleConversationEvent({ type: "turn-start" });
    store.handleConversationEvent({
      type: "message-added",
      message: { role: "assistant", text: '思路简述\n```json\n{"topics":[{"t":"宿主选题一","why":"来自真实数据","fmt":"图文"},{"t":"宿主选题二","why":"评论需求","fmt":"短视频"}]}\n```' },
    });
    store.handleConversationEvent({ type: "turn-end" });
    await Promise.resolve();
    expect(store.getState().topics.map((t) => t.t)).toEqual(["宿主选题一", "宿主选题二"]);
    expect(store.getState().hostTask?.status).toBe("done");
    expect(store.getState().hostResult).toBeNull();
  });

  it("renders host materials response and parses markdown fallback", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.loadDemo();
    await store.sendMaterialsToAi("/tmp/project");
    store.handleConversationEvent({ type: "turn-start" });
    store.handleConversationEvent({ type: "message-added", message: { role: "assistant", text: "```json\n{\"insights\":[{\"title\":\"需求洞察\",\"body\":\"评论区最高频问题\"},{\"title\":\"内容机会\",\"body\":\"可做 5 页清单\"}]}\n```" } });
    store.handleConversationEvent({ type: "turn-end" });
    await Promise.resolve();
    expect(store.getState().hostResult?.kind).toBe("materials");
    expect(store.getState().hostResult?.items).toHaveLength(2);
    expect(store.getState().activeTab).toBe("M");
  });

  it("parses host template carousel JSON and opens the editable canvas", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    const template = ALL_TEMPLATES.find((t) => t.id === "comparison")!;
    await store.sendTemplateToAi(template, "/tmp/project");
    store.handleConversationEvent({ type: "turn-start" });
    store.handleConversationEvent({
      type: "message-added",
      message: { role: "assistant", text: JSON.stringify({ title: "宿主图文", pages: [{ heading: "封面", body: "导语", layout: "cover" }, { heading: "结尾", body: "行动", layout: "closing" }] }) },
    });
    store.handleConversationEvent({ type: "turn-end" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(store.getState().carousel?.title).toBe("宿主图文");
    expect(store.getState().carousel?.pages).toHaveLength(2);
    expect(store.getState().hostTask?.status).toBe("done");
  });
});

describe("external HTML preview fixes and template guide modal", () => {
  it("injects responsive zoom and overflow fixes into external preview HTML", () => {
    const html = decorateExternalHtml("<!doctype html><html><head><title>x</title></head><body><section class='post'>hello</section></body></html>");
    expect(html).toContain('data-vt-preview="true"');
    expect(html).toContain("overflow-wrap:anywhere");
    expect(html).toContain("document.querySelectorAll('.post')");
  });
});
