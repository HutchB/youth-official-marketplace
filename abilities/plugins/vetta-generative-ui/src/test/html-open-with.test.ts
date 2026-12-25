import { describe, expect, it, vi } from "vitest";
import { createHtmlOpenWithApi } from "../domain/html-open-with";

describe("createHtmlOpenWithApi", () => {
    it("is unavailable when the host has no openHtmlDocument", () => {
        expect(createHtmlOpenWithApi({})).toBeUndefined();
    });

    it("falls back to the default-only menu when the app list API is missing", async () => {
        const openHtmlDocument = vi.fn(async () => {});
        const api = createHtmlOpenWithApi({ openHtmlDocument });
        expect(api).toBeDefined();
        await expect(api?.listApps()).resolves.toEqual({ supported: false, apps: [] });
        await api?.open("<p>ok</p>", { title: "Board" });
        expect(openHtmlDocument).toHaveBeenCalledWith("<p>ok</p>", { title: "Board" });
    });

    it("forwards enumeration and target selection to the host APIs", async () => {
        const apps = {
            supported: true,
            apps: [
                { id: "chrome.exe", name: "Google Chrome", icon: "data:image/png;base64,AAA" },
                { id: "msedge.exe", name: "Microsoft Edge" },
            ],
        };
        const openHtmlDocument = vi.fn(async () => {});
        const listHtmlDocumentOpenWithApps = vi.fn(async () => apps);
        const api = createHtmlOpenWithApi({ openHtmlDocument, listHtmlDocumentOpenWithApps });
        await expect(api?.listApps()).resolves.toEqual(apps);
        await api?.open("<p>ok</p>", { title: "Board", openWith: { appId: "chrome.exe" } });
        expect(openHtmlDocument).toHaveBeenCalledWith("<p>ok</p>", {
            title: "Board",
            openWith: { appId: "chrome.exe" },
        });
    });
});