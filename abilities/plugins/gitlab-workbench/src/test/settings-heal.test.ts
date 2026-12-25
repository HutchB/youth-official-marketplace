import { describe, expect, it } from "vitest";
import { canonicalProjectKey, parseProjectKey, projectKey } from "../domain/instance";
import { healSettings, parseSettings } from "../domain/settings";

describe("project keys", () => {
    it("reads a healthy host:path key", () => {
        expect(parseProjectKey("gitlab.example.com:group/sub/proj")).toEqual({ host: "gitlab.example.com", path: "group/sub/proj" });
    });

    it("repairs a whole URL that an older build wrote into the recents", () => {
        // 实测坏数据：界面上出现名为「https」的实例、路径以 // 开头、请求打到 https://https/api/v4
        expect(parseProjectKey("https://git.rongshantech.com/data-sql-hub/property")).toEqual({
            host: "git.rongshantech.com",
            path: "data-sql-hub/property",
        });
        expect(canonicalProjectKey("https://git.rongshantech.com/data-sql-hub/property")).toBe("git.rongshantech.com:data-sql-hub/property");
    });

    it("keeps the port when the instance has one", () => {
        expect(parseProjectKey("http://10.0.0.9:8080/g/p")).toEqual({ host: "10.0.0.9:8080", path: "g/p" });
    });

    it("refuses junk instead of inventing an instance", () => {
        expect(parseProjectKey("https")).toBeNull();
        expect(parseProjectKey("")).toBeNull();
        expect(parseProjectKey(":only-path")).toBeNull();
    });
});

describe("settings healing", () => {
    it("drops the broken instance names and canonicalises the recents", () => {
        const healed = parseSettings({
            instances: ["https", "https://git.example.com/", "//git.example.com", "git.example.com"],
            recentProjects: ["https://git.example.com/group/proj", "git.example.com:Group/Proj", "https"],
            projectPaths: { "https://git.example.com/group/proj": "/code/proj", junk: "/tmp/x" },
        });

        expect(healed.instances).toEqual(["git.example.com"]);
        expect(healed.recentProjects).toEqual(["git.example.com:group/proj"]);
        expect(healed.projectPaths).toEqual({ "git.example.com:group/proj": "/code/proj" });
    });

    it("drops mappings for GitHub mirrors and ssh aliases that are not GitLab clones", () => {
        const healed = parseSettings({
            projectPaths: {
                "ghfast.top:https/github.com/maomaochong-ai/open-youth": "/Users/me/open-youth",
                "github-maomaochong-ai:maomaochong-ai/open-ai-canvas": "/Users/me/open-ai-canvas",
                "gitlab.example.com:group/proj": "/Users/me/proj",
            },
        });
        expect(healed.projectPaths).toEqual({ "gitlab.example.com:group/proj": "/Users/me/proj" });
    });

    it("keeps a clean configuration untouched", () => {
        const settings = healSettings({
            instances: ["gitlab.com"],
            scopes: [],
            projectPaths: { "gitlab.com:g/p": "/code/p" },
            pollMinutes: 5,
            staleDays: 7,
            notifyNew: true,
            recentProjects: [projectKey("gitlab.com", "g/p")],
            lastLoginHost: "gitlab.com",
            chatCwd: "/home/me",
            handoffTarget: "chat",
            codeRoots: ["/code"],
            digestTime: "",
            digestWeekdaysOnly: true,
            glabPath: "",
        });
        expect(settings.instances).toEqual(["gitlab.com"]);
        expect(settings.recentProjects).toEqual(["gitlab.com:g/p"]);
    });
});

describe("keys with a port", () => {
    it("keeps the port in the host instead of pushing it into the path", () => {
        // 实测脏数据：`120.24.36.236:8080:data-sql-hub/loan-npl` 被切成 host=120.24.36.236、
        // path=8080:data-sql-hub/...，键从此对不上任何项目。
        expect(parseProjectKey("120.24.36.236:8080:data-sql-hub/loan-npl")).toEqual({
            host: "120.24.36.236:8080",
            path: "data-sql-hub/loan-npl",
        });
    });

    it("still reads a plain host:path key", () => {
        expect(parseProjectKey("git.rongshantech.com:data-sql-hub/property")).toEqual({
            host: "git.rongshantech.com",
            path: "data-sql-hub/property",
        });
    });
});
