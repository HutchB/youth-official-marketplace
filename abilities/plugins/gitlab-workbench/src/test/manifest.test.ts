import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const readJson = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

const manifest = readJson("plugin.json");
const ability = readJson("ability.json");

describe("plugin identity", () => {
    it("names the same plugin in the manifest and the market entry", () => {
        expect(ability.type).toBe("plugin");
        expect(ability.slug).toBe(manifest.id);
        expect(ability.version).toBe(manifest.version);
    });

    it("ships the GitLab icon the market entry points at", () => {
        expect(manifest.icon).toBe("assets/icon.png");
        const bytes = readFileSync(join(root, "assets/icon.png"));
        expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    });

    it("keeps the manifest name and description in the locale catalogs", () => {
        const en = readJson("locales/en.json") as Record<string, string>;
        const zh = readJson("locales/zh.json") as Record<string, string>;
        expect(manifest.name).toBe("%name%");
        expect(manifest.description).toBe("%description%");
        expect(en.name).toBe("GitLab Workbench");
        expect(zh.name).toBe("GitLab 工作台");
    });

    it("declares the plugin API version the header action actually needs", () => {
        // registerHeaderAction = 2.9.0；`pin` 是 2.11.0。写成更低版本时，2.9/2.10 的宿主会
        // 接受注册后因未知字段 fail-closed，按钮静默消失。
        expect(manifest.pluginApiVersion).toBe("^2.11.0");
    });

    it("declares the permissions the code uses", () => {
        expect(manifest.permissions).toEqual([
            "ui.slot.workspace-view",
            "ui.slot.activity-tab",
            "ui.slot.global",
            "ui.slot.header-action",
            "ui.slot.tool-call",
            "ui.slot.turn-card",
            "ui.slot.ability-detail",
            "agent.command.run",
            "agent.session.write",
            "agent.session.read",
            "agent.tools.register",
            "agent.toolHandler.execute",
            "storage.read",
            "storage.write",
            "fs.read",
            "shell.openExternal",
        ]);
        expect(manifest.commands).toEqual(["glab", "git", "where", "which", "cmd", "sh"]);
    });
});

describe("locales", () => {
    const en = readJson("locales/en.json") as Record<string, string>;
    const zh = readJson("locales/zh.json") as Record<string, string>;

    it("carries the same keys in both languages", () => {
        expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
    });

    it("never ships an empty string", () => {
        for (const [key, value] of Object.entries(en)) {
            expect(value.trim().length, `en: ${key}`).toBeGreaterThan(0);
            expect(zh[key]!.trim().length, `zh: ${key}`).toBeGreaterThan(0);
        }
    });

    it("keeps every key the UI looks up at runtime", () => {
        for (const key of ["view.title", "tab.inbox", "tab.project", "common.close", "mr.detail", "pipeline.title", "write.explain"]) {
            expect(en[key], key).toBeTruthy();
            expect(zh[key], key).toBeTruthy();
        }
    });
});
