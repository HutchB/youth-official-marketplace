import { describe, expect, it, vi } from "vitest";
import { GlabClient } from "../domain/glab-client";

/**
 * 用户在对话里让 AI 装好 glab 之后，Youth 进程的 PATH 还是启动时的快照。
 *
 * 而且宿主的 command.run 只放行 plugin.json 里声明过的**命令名**，绝对路径会被拒——
 * 所以带路径的执行必须经 `cmd /c` / `sh -c`。这些测试就是按这个真实约束写的。
 */
const WIN_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";

interface HostOptions {
    /** 已安装的绝对路径；null 表示没装。 */
    installedAt: string | null;
    /** PATH 上直接能不能跑 `glab`。 */
    onPath?: boolean;
    /** `where` / `which` 是否认得它。 */
    lookup?: boolean;
    home?: string;
    /** 触发某个 API 时的响应体。 */
    apiBody?: string;
}

function fakeHost(options: HostOptions) {
    const calls: Array<{ file: string; args: string[] }> = [];
    const run = vi.fn(async (file: string, args: string[]) => {
        calls.push({ file, args });
        const line = args.join(" ");
        if (file === "glab" || file === "glab.exe") {
            if (!options.onPath) throw Object.assign(new Error(`spawn ${file} ENOENT`), { code: "ENOENT" });
            if (args.includes("--version")) return { stdout: "glab 1.64.0", stderr: "", exitCode: 0 };
            if (args.includes("login")) return { stdout: "", stderr: "", exitCode: 0 };
            return { stdout: options.apiBody ?? "[]", stderr: "", exitCode: 0 };
        }
        if (file === "where" || file === "which") {
            return options.lookup && options.installedAt
                ? { stdout: `${options.installedAt}\r\n`, stderr: "", exitCode: 0 }
                : { stdout: "", stderr: "INFO: Could not find files", exitCode: 1 };
        }
        if (file === "cmd" || file === "sh") {
            if (line.includes("%LOCALAPPDATA%") || line.includes("$HOME")) {
                return { stdout: `${options.home ?? ""}\r\n`, stderr: "", exitCode: 0 };
            }
            // Windows 的真实形状：cmd /c <abs path> <args…>，路径是单独一个参数（libuv 负责加引号）。
            const path = args[0] === "/c" ? args[1] : /'([^']+)'/.exec(args[1] ?? "")?.[1];
            if (path && path === options.installedAt) {
                if (line.includes("--version")) return { stdout: "glab 1.135.0", stderr: "", exitCode: 0 };
                return { stdout: options.apiBody ?? "[]", stderr: "", exitCode: 0 };
            }
            // 自己拼成一条带引号的字符串会被 cmd 当成字面量；模拟这个失败，防止回退。
            if (/^"/.test(args[1] ?? "")) {
                return { stdout: "", stderr: `'${args[1]}' is not recognized as an internal or external command`, exitCode: 1 };
            }
            return { stdout: "", stderr: "not found", exitCode: 1 };
        }
        return { stdout: "", stderr: "not found", exitCode: 1 };
    });
    return { run, calls };
}

function withWindowsAgent<T>(body: () => Promise<T>): Promise<T> {
    const spy = vi.spyOn(navigator, "userAgent", "get").mockReturnValue(WIN_UA);
    return body().finally(() => spy.mockRestore());
}

describe("locating glab", () => {
    it("uses the absolute path from where, then runs it through the shell", async () =>
        withWindowsAgent(async () => {
            const installedAt = "C:\\Users\\me\\AppData\\Local\\Microsoft\\WinGet\\Links\\glab.exe";
            const host = fakeHost({ installedAt, lookup: true, apiBody: '{"path_with_namespace":"group/proj"}' });
            const client = new GlabClient(host.run);

            await client.api("projects/group%2Fproj").catch(() => null);

            // 绝对路径绝不会被直接交给宿主（那样会被「命令未声明」拒掉）。
            expect(host.calls.some((call) => call.file === installedAt)).toBe(false);
            const shellCalls = host.calls.filter((call) => call.file === "cmd");
            expect(shellCalls.some((call) => call.args.join(" ").includes(installedAt))).toBe(true);
            // 关键：路径是独立参数（cmd /c <path> --version），不是拼成一条带引号的字符串。
            // 拼字符串会被 cmd 当成字面量，实测报「不是内部或外部命令」。
            const versionCall = shellCalls.find((call) => call.args.includes("--version"));
            expect(versionCall?.args).toEqual(["/c", installedAt, "--version"]);
            // 找到之后不再重复探测。
            expect(host.calls.filter((call) => call.file === "where")).toHaveLength(1);
        }));

    it("forgets the answer so a retry after installing can succeed", async () => {
        let present = false;
        const run = vi.fn(async (file: string) => {
            if (file === "glab") {
                if (!present) throw Object.assign(new Error("spawn glab ENOENT"), { code: "ENOENT" });
                return { stdout: "glab 1.64.0", stderr: "", exitCode: 0 };
            }
            return { stdout: "", stderr: "not found", exitCode: 1 };
        });
        const client = new GlabClient(run);
        expect(await client.locate()).toBeNull();
        present = true;
        client.forgetExecutable();
        expect(await client.locate()).toBe("glab");
    });

    it("reports not-installed only when nothing works", async () =>
        withWindowsAgent(async () => {
            const host = fakeHost({ installedAt: null, lookup: false });
            const client = new GlabClient(host.run);
            await expect(client.api("todos")).rejects.toMatchObject({ code: "not-installed" });
        }));

    it("finds a winget per-user install through the home directory from git config", async () =>
        withWindowsAgent(async () => {
            const dir = "C:\\Users\\me\\AppData\\Local\\Programs\\glab";
            const exe = `${dir}\\glab.exe`;
            const run = vi.fn(async (file: string, args: string[], options?: { env?: Record<string, string> }) => {
                if (file === "glab" || file === "glab.exe") {
                    // 只有把该目录放进子进程 PATH 时才找得到——这正是「PATH 是启动快照」的模拟。
                    // 宿主用 cross-spawn，它按 path-key 读 `Path`（Windows）；断言这里必须能读到。
                if (options?.env?.Path === dir || options?.env?.PATH === dir) {
                        return args[0] === "--version"
                            ? { stdout: "glab 1.135.0", stderr: "", exitCode: 0 }
                            : { stdout: "[]", stderr: "", exitCode: 0 };
                    }
                    throw Object.assign(new Error("spawn glab ENOENT"), { code: "ENOENT" });
                }
                if (file === "where") return { stdout: "", stderr: "INFO: Could not find files", exitCode: 1 };
                if (file === "git" && args.includes("--show-origin")) {
                    // git 会把非 ASCII 与引号一起输出；这里验证 homeFromGitConfig 能解析。
                    return { stdout: 'file:"C:/Users/me/.gitconfig"\tuser.name=me\r\n', stderr: "", exitCode: 0 };
                }
                return { stdout: "", stderr: "not found", exitCode: 1 };
            });
            const client = new GlabClient(run as never);
            expect(await client.locate()).toBe(exe);
            // 不需要 cmd：整条探测链都没有经过 shell。
            expect(run.mock.calls.some((call) => call[0] === "cmd")).toBe(false);
        }));

    it("uses a path the user typed in settings before anything else", async () =>
        withWindowsAgent(async () => {
            const typed = "D:\\tools\\glab.exe";
            const host = fakeHost({ installedAt: typed, lookup: false });
            const client = new GlabClient(host.run);
            client.setPreferredPath(typed);
            expect(await client.locate()).toBe(typed);
        }));

    it("prefers glab on PATH when it is already there", async () => {
        const host = fakeHost({ installedAt: null, onPath: true });
        const client = new GlabClient(host.run);
        expect(await client.locate()).toBe("glab");
    });
});

describe("logging in from the plugin", () => {
    it("passes the token to glab auth login and never returns it", async () => {
        const host = fakeHost({ installedAt: null, onPath: true, apiBody: '{"id":1}' });
        const client = new GlabClient(host.run);
        const token = "glpat-abcdefghijklmnop";
        const result = await client.loginWithToken("gitlab.example.com", token);
        expect(result.ok).toBe(true);
        const call = host.calls.find((entry) => entry.args.includes("login"));
        expect(call?.args.join(" ")).toContain("--hostname");
        expect(call?.args.join(" ")).toContain("--token");
        // 返回值里不出现 token（界面会把它写进提示，所以这条必须成立）。
        expect(JSON.stringify(result)).not.toContain(token);
    });

    it("reports the failure instead of pretending the login worked", async () => {
        const run = vi.fn(async (file: string, args: string[]) => {
            if (file === "glab" && args.includes("login")) return { stdout: "", stderr: "401 Unauthorized", exitCode: 1 };
            if (file === "glab") return { stdout: "glab 1.64.0", stderr: "", exitCode: 0 };
            return { stdout: "", stderr: "", exitCode: 1 };
        });
        const client = new GlabClient(run);
        const result = await client.loginWithToken("gitlab.example.com", "glpat-bad");
        expect(result.ok).toBe(false);
        expect(result.message).toMatch(/401|Unauthorized|token/i);
    });
});

describe("host gating", () => {
    it("reports a switched-off command instead of 'not installed'", async () => {
        const run = vi.fn(async () => {
            throw new Error("Command disabled by user: glab");
        });
        const client = new GlabClient(run as never);
        expect(await client.locate()).toBeNull();
        expect(client.describeBlocked()).toBe("command-disabled");
        const diagnosis = await client.diagnose();
        expect(diagnosis.ok).toBe(false);
        expect(diagnosis.detail).toMatch(/disabled by user/i);
    });

    it("reports an undeclared command the same way", async () => {
        const runner = async () => {
            throw new Error("Command not declared: glab");
        };
        const client = new GlabClient(runner as never);
        await client.locate();
        expect(client.describeBlocked()).toBe("undeclared");
    });
});

describe("per-command status", () => {
    it("tells which of the six commands are blocked, undeclared or absent", async () => {
        const run = vi.fn(async (file: string) => {
            if (file === "glab") return { stdout: "glab 1.135.0", stderr: "", exitCode: 0 };
            if (file === "git") throw new Error("Command disabled by user: git");
            if (file === "where") throw new Error("Command not declared: where");
            throw Object.assign(new Error(`Command failed to start: ${file} (ENOENT)`), { code: "ENOENT" });
        });
        const client = new GlabClient(run as never);
        expect(await client.probeCommands()).toEqual([
            { name: "glab", state: "ok" },
            { name: "git", state: "disabled" },
            { name: "where", state: "undeclared" },
            { name: "which", state: "missing" },
            { name: "cmd", state: "missing" },
            { name: "sh", state: "missing" },
        ]);
    });
});
