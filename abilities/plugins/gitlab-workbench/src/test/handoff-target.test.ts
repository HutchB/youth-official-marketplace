import { describe, expect, it } from "vitest";
import { planHandoff } from "../domain/handoff-target";

describe("handoff target", () => {
    it("starts the ordinary conversation when parked in a project clone", () => {
        expect(planHandoff({ activeCwd: "/code/proj", activeIsProject: true, chatCwd: "/home/me", target: "chat" })).toEqual({
            kind: "start-chat",
            cwd: "/home/me",
        });
    });

    it("honours an explicit current-conversation choice", () => {
        expect(planHandoff({ activeCwd: "/code/proj", activeIsProject: true, chatCwd: "/home/me", target: "current" })).toEqual({ kind: "insert" });
    });

    it("never switches to the folder it is already in", () => {
        // 反向保护：调用方把 chatCwd 传成当前目录时，这里不能返回 start-chat（否则等于没跳）。
        expect(planHandoff({ activeCwd: "/home/me", activeIsProject: false, chatCwd: "/home/me", target: "chat" })).toEqual({ kind: "insert" });
    });

    it("learns the first ordinary conversation it sees", () => {
        expect(planHandoff({ activeCwd: "/home/me", activeIsProject: false, chatCwd: null, target: "chat" })).toEqual({ kind: "learn-chat", cwd: "/home/me" });
    });

    it("does not invent a session when the ordinary folder is unknown", () => {
        expect(planHandoff({ activeCwd: "/code/proj", activeIsProject: true, chatCwd: null, target: "chat" })).toEqual({ kind: "insert" });
    });
});
