import { describe, expect, it } from "vitest";
import {
    DEFAULT_HOST,
    hostName,
    namespaceKey,
    normalizeHost,
    normalizeProjectPath,
    parseGitlabRemote,
    projectId,
    projectKey,
    splitProjectPath,
    webUrl,
} from "../domain/instance";

describe("normalizeHost", () => {
    it("keeps the bare host and drops scheme, credentials and path", () => {
        expect(normalizeHost("gitlab.com")).toBe("gitlab.com");
        expect(normalizeHost("https://GitLab.Example.com/group/proj")).toBe("gitlab.example.com");
        expect(normalizeHost("http://user:tok@gitlab.example.com:8443/g/p")).toBe("gitlab.example.com:8443");
        expect(normalizeHost("git@gitlab.example.com:g/p")).toBe("gitlab.example.com");
    });

    it("treats http and https as the same instance but keeps the port", () => {
        expect(normalizeHost("http://gitlab.example.com")).toBe(normalizeHost("https://gitlab.example.com"));
        expect(normalizeHost("https://gitlab.example.com:8443/")).toBe("gitlab.example.com:8443");
    });

    it("rejects an empty value instead of inventing a host", () => {
        expect(normalizeHost("   ")).toBeNull();
    });

    it("builds browser URLs from host plus path", () => {
        expect(webUrl("gitlab.example.com:8443", "/group/proj/")).toBe("https://gitlab.example.com:8443/group/proj");
        expect(hostName("gitlab.example.com:8443")).toBe("gitlab.example.com");
    });
});

describe("project paths", () => {
    it("accepts nested namespaces, which is the normal GitLab shape", () => {
        expect(splitProjectPath("group/subgroup/team/project")).toEqual({ namespace: "group/subgroup/team", name: "project" });
        expect(splitProjectPath("group/project")).toEqual({ namespace: "group", name: "project" });
    });

    it("strips .git and stray slashes without lower-casing", () => {
        expect(normalizeProjectPath("/Group/Sub/Proj.git/")).toBe("Group/Sub/Proj");
        expect(projectKey("gitlab.com", "/Group/Sub/Proj.git")).toBe("gitlab.com:group/sub/proj");
    });

    it("encodes the whole path as one segment for /projects/:id", () => {
        expect(projectId("group/sub/proj")).toBe("group%2Fsub%2Fproj");
    });

    it("keys namespaces per instance", () => {
        expect(namespaceKey("gitlab.example.com", "Group/Sub")).toBe("gitlab.example.com:group/sub");
    });
});

describe("parseGitlabRemote", () => {
    it("reads every common remote form", () => {
        expect(parseGitlabRemote("git@gitlab.com:group/proj.git")).toEqual({ host: "gitlab.com", path: "group/proj" });
        expect(parseGitlabRemote("ssh://git@gitlab.example.com:2222/group/sub/proj")).toEqual({
            host: "gitlab.example.com",
            path: "group/sub/proj",
        });
        expect(parseGitlabRemote("https://gitlab.com/group/proj.git")).toEqual({ host: "gitlab.com", path: "group/proj" });
        expect(parseGitlabRemote("https://oauth2:token@gitlab.example.com/group/proj")).toEqual({
            host: "gitlab.example.com",
            path: "group/proj",
        });
    });

    it("keeps a web port, drops an ssh port", () => {
        // 8443 是网站端口，必须留着；2222 是 SSH 端口，网站仍在 https://host。
        expect(parseGitlabRemote("ssh://git@gitlab.example.com:2222/group/proj")?.host).toBe("gitlab.example.com");
        expect(parseGitlabRemote("https://gitlab.example.com:8443/group/proj")?.host).toBe("gitlab.example.com:8443");
    });

    it("refuses a remote from another instance when one is expected", () => {
        expect(parseGitlabRemote("git@code.example.net:group/proj.git", DEFAULT_HOST)).toBeNull();
        expect(parseGitlabRemote("git@gitlab.com:a/b.git", "gitlab.example.com")).toBeNull();
    });

    it("returns null for anything that is not a remote", () => {
        expect(parseGitlabRemote("")).toBeNull();
        expect(parseGitlabRemote("not a url")).toBeNull();
    });
});
