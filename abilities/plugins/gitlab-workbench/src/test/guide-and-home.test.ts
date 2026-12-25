import { describe, expect, it, vi } from "vitest";
import { decodeGitPath, homeFromGitConfig } from "../domain/glab-client";
import { installAndLoginPrompt, loginPrompt } from "../domain/connect-guide";

/**
 * 家目录只能从 `git config --show-origin` 推：git 会把非 ASCII 路径转义成 `\\NNN` 八进制，
 * Windows 上还带引号。解析错了就推不出 winget 的安装目录——这正是「装了仍说没装」的一半原因。
 */
describe("git config path decoding", () => {
    it("decodes octal escapes for a non-ASCII home", () => {
        const raw = String.raw`C:/Users/\350\257\270\350\221\233\350\267\203/.gitconfig`;
        expect(decodeGitPath(`"${raw}"`)).toBe("C:/Users/诸葛跃/.gitconfig");
    });

    it("extracts the home from --show-origin output", () => {
        const output = [
            `file:"C:/Users/\\350\\257\\270\\350\\221\\233\\350\\267\\203/.gitconfig"\tuser.name=me`,
            "\tuser.email=me@example.com",
        ].join("\r\n");
        expect(homeFromGitConfig(output)).toBe("C:/Users/诸葛跃");
    });

    it("handles the plain ASCII form and skips lines without a config path", () => {
        expect(homeFromGitConfig("file:C:/Users/me/.gitconfig\tuser.name=me")).toBe("C:/Users/me");
        expect(homeFromGitConfig("nothing here")).toBeNull();
    });
});

describe("connect prompts", () => {
    it("tells the AI the install command, the token path and what not to do", () => {
        const prompt = installAndLoginPrompt({ host: "gitlab.example.com" }, "win32");
        expect(prompt).toContain("winget install --id GitLab.GLab");
        expect(prompt).toContain("--token");
        // 真机教训：不要让人重启应用；PATH 是启动快照，插件自己会找。
        expect(prompt).toContain("不要重启 Youth");
        expect(prompt).toContain("%LOCALAPPDATA%");
        expect(prompt).toContain("不要修改我的全局 git 配置");
    });

    it("does not ask to reinstall when the CLI is already there", () => {
        const prompt = loginPrompt({ host: "gitlab.example.com" });
        expect(prompt).toContain("不要重装");
        expect(prompt).toContain("glab auth status --hostname gitlab.example.com");
        expect(prompt).toContain("--token");
    });
});
