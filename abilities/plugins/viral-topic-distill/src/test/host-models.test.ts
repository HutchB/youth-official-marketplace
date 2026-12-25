import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mediaOptions } from "../features/workbench/services/media";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps } from "./fake-deps";

describe("host model discovery", () => {
  it("reads provider-level and model-catalog media capabilities from the host", () => {
    const options = mediaOptions(
      [
        {
          id: "provider-level",
          displayName: "Provider Level Image",
          ownerId: "host",
          protocolVersion: 1,
          capabilities: [{ operation: "generate", kind: "image", modes: ["text-to-image"], aspectRatios: ["1:1"] }],
        },
        {
          id: "catalog-video",
          displayName: "Catalog Video",
          ownerId: "host",
          protocolVersion: 1,
          capabilities: [
            {
              operation: "generate",
              kind: "video",
              modes: ["text-to-video", "image-to-video"],
              durationsSeconds: [5],
              models: [{ id: "v-model", displayName: "V Model", modes: ["text-to-video", "image-to-video"], aspectRatios: ["9:16"] }],
            },
          ],
        },
      ],
      "video",
    );
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({ providerId: "catalog-video", modelId: "v-model", modelName: "V Model", aspectRatios: ["9:16"] });
    const images = mediaOptions(
      [
        {
          id: "provider-level",
          displayName: "Provider Level Image",
          ownerId: "host",
          protocolVersion: 1,
          capabilities: [{ operation: "generate", kind: "image", modes: ["text-to-image"], aspectRatios: ["1:1"] }],
        },
      ],
      "image",
    );
    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({ providerId: "provider-level", aspectRatios: ["1:1"] });
    expect(images[0]?.modelId).toBeUndefined();
  });

  it("surfaces host model errors and recovers after a provider refresh", async () => {
    const fake = createFakeDeps();
    const original = fake.deps.ai.listModels;
    const originalMedia = fake.deps.media.listProviders;
    fake.deps.media.listProviders = async () => {
      throw new Error("Plugin permission denied: media.generate");
    };
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    expect(store.getState().modelErrors.media).toContain("media.generate");
    expect(store.getState().imageOptions).toHaveLength(0);

    fake.deps.ai.listModels = original;
    fake.deps.media.listProviders = originalMedia;
    await store.refreshModels();
    const state = store.getState();
    expect(state.modelErrors).toEqual({ ai: null, media: null });
    expect(state.models?.models).toHaveLength(1);
    expect(state.imageOptions[0]?.providerId).toBe("host-image");
    expect(state.videoOptions[0]?.providerId).toBe("host-video");
    expect(state.settings.imageProvider).toBe("host-image");
    expect(state.settings.videoProvider).toBe("host-video");
  });

  it("declares host model permissions, keeps the activity tab, and does not register a workspace view", () => {
    const root = process.cwd();
    const manifest = JSON.parse(readFileSync(join(root, "plugin.json"), "utf8")) as { permissions: string[] };
    expect(manifest.permissions).toContain("ai.complete");
    expect(manifest.permissions).toContain("media.generate");
    expect(manifest.permissions).not.toContain("secrets.read");
    expect(manifest.permissions).toContain("ui.slot.activity-tab");
    expect(manifest.permissions).not.toContain("ui.slot.workspace-view");
    const index = readFileSync(join(root, "src", "index.tsx"), "utf8");
    expect(index).not.toContain("registerWorkspaceView");
    const topbar = readFileSync(join(root, "src", "features", "workbench", "components", "workbench-topbar.tsx"), "utf8");
    expect(topbar).toContain("ModelPicker");
    // 宿主 ModelPicker 的 Popover 以最近 data-slot=dialog-content 为 portal 容器；缺失会被遮罩盖住。
    expect(topbar).toContain('data-slot="dialog-content"');
    // 左右两栏共用同一纸面 token，且卡片不再用投影堆层级。
    const css = readFileSync(join(root, "src", "style.css"), "utf8");
    const railRule = css.match(/\.vt-root \.vt-rail-card \{([^}]*)\}/)?.[1] ?? "";
    const sheetRule = css.match(/\.vt-root \.vt-sheet \{([^}]*)\}/)?.[1] ?? "";
    expect(railRule).toContain("background: var(--vt-surface)");
    expect(sheetRule).toContain("background: var(--vt-surface)");
    expect(railRule).not.toContain("var(--vt-shadow");
    expect(sheetRule).not.toContain("var(--vt-shadow");
    expect(css).toContain("--vt-surface: var(--card)");
    expect(css).toContain("--color-card: var(--vt-raised, var(--card))");
    expect(css).toContain("@layer utilities {");
    expect(css).toContain('[data-slot="popover-content"]');
    // 顶栏弹层统一锚定按钮，且模型弹窗不得被 vt-anchored-pop 的 overflow:hidden 裁掉下拉面板。
    expect(css).toContain(".vt-anchored-pop.vt-model-dialog");
    const workbench = readFileSync(join(root, "src", "features", "workbench", "components", "viral-workbench.tsx"), "utf8");
    expect(workbench).toContain("vt-body-wide");
    expect(workbench).toContain("--vt-sidebar-w");
    expect(css).toContain(".vt-workbench-body.vt-body-wide");
    // 图文画布：容器查询自适应 + 顶栏换行 + 舞台 ResizeObserver 重新 fit。
    expect(css).toContain(".vt-carousel-root");
    expect(css).toContain(".vt-carousel-root > header");
    expect(css).toContain("@container (max-width: 860px)");
    const editor = readFileSync(join(root, "src", "features", "workbench", "components", "carousel-editor.tsx"), "utf8");
    expect(editor).toContain("vt-editor-film");
    expect(editor).toContain("vt-editor-inspector");
    expect(editor).toContain("ResizeObserver(schedule)");
  });
});
