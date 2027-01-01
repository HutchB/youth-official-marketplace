import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHost, type Host, HostFrame, LINKED } from "./host-double";

let host: Host;
beforeEach(() => {
	host = createHost();
});
afterEach(() => {
	cleanup();
	host.deactivate();
	vi.useRealTimers();
});

type Result = Record<string, any>;
const showCard = () =>
	render(
		<HostFrame>
			<host.Card pending descriptor={{ payload: {} }} />
		</HostFrame>,
	);
/** Start a request and wait for its card. */
async function request(input: object): Promise<{ result: Promise<Result> }> {
	const result = host.callTool<Result>("vercel_operate", { reason: "needed", ...input });
	if (!screen.queryByRole("button", { name: "批准" })) showCard();
	await screen.findByRole("button", { name: "批准" });
	return { result };
}

describe("reading", () => {
	it("defaults to the project the folder is linked to and never returns secrets", async () => {
		const result = await host.callTool<Result>("vercel_deployments", {});
		expect(result.project).toMatchObject({ name: "shop", environmentVariables: ["DATABASE_URL (production)"] });
		expect(result.deployments.find((item: Result) => item.isLive).id).toBe("dpl_Live");
		expect(JSON.stringify(result)).not.toMatch(/encrypted-secret|private@example/u);
		expect(host.vercel.calls.every(({ via }) => via === "command")).toBe(true);
	});

	it("lists projects when the folder is not linked", async () => {
		const result = await host.callTool<Result>("vercel_deployments", {}, "/elsewhere");
		expect(result.projects).toHaveLength(1);
	});

	it("returns the build log with secrets hidden", async () => {
		const result = await host.callTool<Result>("vercel_logs", { kind: "build", deployment: "dpl_Bad" });
		expect(result.lines.at(-1)).toContain("Cannot find module");
		expect(result.lines.join()).not.toContain("abcdef1234567890");
	});

	it("passes a search as one argument, so it cannot become an option", async () => {
		await host.callTool("vercel_logs", { kind: "runtime", search: "--follow" });
		const args = host.vercel.calls.find(({ args: [name] }) => name === "logs")!.args;
		expect(args).toContain("--query=--follow");
		expect(args).not.toContain("--follow");
	});

	it("tells the agent to have the user sign in", async () => {
		host.vercel.world.signedIn = false;
		expect(await host.callTool("vercel_deployments", {})).toMatchObject({
			ok: false,
			hint: expect.stringContaining("vercel login"),
		});
	});
});

describe("changing", () => {
	it("runs nothing before the user approves, then confirms the live version", async () => {
		const { result } = await request({ action: "rollback", deployment: "dpl_Old" });
		expect(host.vercel.writes()).toEqual([]);
		expect(screen.queryByRole("checkbox")).toBeNull();
		await userEvent.click(screen.getByRole("button", { name: "批准" }));
		expect(await result).toMatchObject({
			ok: true,
			status: "succeeded",
			nextStep: expect.stringContaining("confirmed"),
		});
		expect(host.vercel.writes()).toEqual([
			["rollback", "dpl_Old", "--yes", "--timeout", "0", "--scope", "acme", "--non-interactive"],
		]);
	});

	it("runs nothing when declined", async () => {
		const { result } = await request({ action: "promote", deployment: "dpl_Preview" });
		await userEvent.click(screen.getByRole("button", { name: "拒绝" }));
		expect(await result).toMatchObject({ ok: false, status: "declined" });
		expect(host.vercel.writes()).toEqual([]);
	});

	it.each([
		[
			"the live version changed",
			() => {
				host.vercel.world.liveId = "dpl_Bad";
			},
		],
		[
			"another account is signed in",
			() => {
				host.vercel.world.accountId = "user_2";
			},
		],
	])("runs nothing when %s while waiting", async (_name, change) => {
		const { result } = await request({ action: "rollback", deployment: "dpl_Old" });
		change();
		await userEvent.click(screen.getByRole("button", { name: "批准" }));
		expect(await result).toMatchObject({
			ok: false,
			status: "expired",
			error: expect.stringContaining("nothing was run"),
		});
		expect(host.vercel.writes()).toEqual([]);
	});

	it("reports a failure when Vercel could not move the domains", async () => {
		host.vercel.world.aliasOutcome = "failed";
		const { result } = await request({ action: "rollback", deployment: "dpl_Old" });
		await userEvent.click(screen.getByRole("button", { name: "批准" }));
		expect(await result).toMatchObject({ ok: false, status: "failed" });
	});

	it("uploads the linked folder, pinned to its project, and can remember that", async () => {
		const { result } = await request({ action: "deploy-preview" });
		await userEvent.click(screen.getByRole("checkbox"));
		await userEvent.click(screen.getByRole("button", { name: "批准" }));
		expect(await result).toMatchObject({
			ok: true,
			deployment: "dpl_New",
			nextStep: expect.stringContaining("not finished"),
		});
		const call = host.vercel.calls.find(({ args, via }) => args[0] === "deploy" && via === "provider")!;
		expect(call.options).toMatchObject({
			cwd: LINKED,
			env: { VERCEL_ORG_ID: "team_one", VERCEL_PROJECT_ID: "prj_shop" },
		});
		// Agreed to for this conversation: no second question.
		expect(await host.callTool("vercel_operate", { action: "deploy-preview", reason: "again" })).toMatchObject({
			ok: true,
		});
	});

	it("names files that may hold secrets, and asks every time while there are any", async () => {
		host.vercel.world.uploadFiles = [".env", "apps/api/.env.production", ".env.example", "src/env.ts"];
		await request({ action: "deploy-preview" });
		expect(screen.getByText(/2 个可能含有密钥的文件：\.env, apps\/api\/\.env\.production。/u)).toBeTruthy();
		expect(screen.getByText("4 个文件，2.0 KB")).toBeTruthy();
		expect(screen.queryByRole("checkbox")).toBeNull();
	});

	it("does not start an upload that is far too large", async () => {
		host.vercel.world.uploadFiles = Array.from({ length: 15_001 }, (_, index) => `cache/${index}`);
		expect(await host.callTool("vercel_operate", { action: "deploy-preview", reason: "x" })).toMatchObject({
			ok: false,
			error: expect.stringContaining("15001 files"),
		});
		expect(host.vercel.writes()).toEqual([]);
	});

	it("asks about the first deployment of a project as a live change", async () => {
		host.vercel.world.liveId = null;
		await request({ action: "deploy-preview" });
		expect(screen.getByText(/第一次部署会直接上线/u)).toBeTruthy();
		expect(screen.queryByRole("checkbox")).toBeNull();
	});

	it("stops an upload when the folder was linked to something else meanwhile", async () => {
		const { result } = await request({ action: "deploy-preview" });
		host.files.set(`${LINKED}/.vercel/project.json`, JSON.stringify({ projectId: "prj_other", orgId: "team_one" }));
		await userEvent.click(screen.getByRole("button", { name: "批准" }));
		expect(await result).toMatchObject({ status: "expired" });
		expect(host.vercel.writes()).toEqual([]);
	});

	it.each([
		[{ action: "rollback", deployment: "dpl_Live" }, "already live"],
		[{ action: "promote", deployment: "dpl_Bad" }, "cannot go live"],
		[{ action: "rollback", deployment: "dpl_Preview" }, "production deployment"],
		[{ action: "redeploy" }, "needs a deployment"],
		[{ action: "delete" }, "Invalid input"],
	])("refuses %o without asking", async (input, message) => {
		expect(await host.callTool("vercel_operate", { reason: "x", ...input })).toMatchObject({
			ok: false,
			error: expect.stringContaining(message),
		});
		expect(host.vercel.writes()).toEqual([]);
	});

	it("answers a waiting call when the plugin is switched off", async () => {
		const { result } = await request({ action: "rollback", deployment: "dpl_Old" });
		host.deactivate();
		expect(await result).toMatchObject({ status: "expired" });
	});

	it("notifies when the conversation is not in view and takes it back once answered", async () => {
		const { result } = await request({ action: "rollback", deployment: "dpl_Old" });
		expect(host.ui.notify).toHaveBeenCalledWith(expect.objectContaining({ system: true }));
		await userEvent.click(screen.getByRole("button", { name: "拒绝" }));
		await result;
		expect(host.closeNotice).toHaveBeenCalled();
	});

	it("keeps history across restarts and never leaves a request waiting", async () => {
		await request({ action: "rollback", deployment: "dpl_Old" });
		host.deactivate();
		await waitFor(() => expect(JSON.parse(host.storage.get("operations.json")!)[0].status).toBe("expired"));
	});
});

it("blocks deployments from the shell and lets the rest through", async () => {
	const run = (command: string) =>
		host.hooks[0]!.handler({ event: { eventName: "PreToolUse", toolInput: { command } } } as never);
	expect(await run("vercel --prod")).toMatchObject({ action: "block" });
	expect(await run("npm test")).toEqual({ action: "continue" });
});
