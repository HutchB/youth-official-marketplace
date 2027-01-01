import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it } from "vitest";
import { rawDeployment } from "./fake-vercel";
import { createHost, type Host, HostFrame, LINKED } from "./host-double";

let host: Host;
beforeEach(() => {
	host = createHost();
});
afterEach(() => {
	cleanup();
	host.deactivate();
});

const show = (params: Record<string, string> = {}) =>
	render(
		<HostFrame>
			<host.View params={params} />
		</HostFrame>,
	);

it("lists deployments and marks the live one", async () => {
	show();
	const live = await screen.findByRole("button", { name: /change Live/u });
	expect(live.textContent).toContain("线上版本");
	expect(screen.getByRole("button", { name: /change Bad/u }).textContent).toContain("失败");
	await userEvent.click(live);
	expect(host.ui.openWorkspaceView).toHaveBeenCalledWith("vercel", {
		params: { tab: "deployments", deployment: "dpl_Live" },
	});
});

it("explains a failed deployment and hands it to the agent in the project's folder", async () => {
	host.fs.pickDirectory.mockResolvedValue({ path: LINKED });
	show({ deployment: "dpl_Bad" });
	expect(await screen.findByText("Error: Cannot find module './cart'")).toBeTruthy();
	expect(screen.getByText("Build failed")).toBeTruthy();
	await userEvent.click(screen.getByRole("button", { name: "交给 Agent 修复" }));
	await waitFor(() => expect(host.conversation.sendPrompt).toHaveBeenCalled());
	expect(host.conversation.createSession).toHaveBeenCalledWith(LINKED);
	const prompt = host.conversation.sendPrompt.mock.calls[0]![0];
	expect(prompt).toContain("| Error: Cannot find module './cart'");
	expect(prompt).not.toContain("abcdef1234567890");
});

it("does nothing when the user picks no folder", async () => {
	show({ deployment: "dpl_Bad" });
	await userEvent.click(await screen.findByRole("button", { name: "交给 Agent 修复" }));
	await waitFor(() => expect(host.fs.pickDirectory).toHaveBeenCalled());
	expect(host.conversation.createSession).not.toHaveBeenCalled();
});

it("rolls back only after the user confirms", async () => {
	show({ deployment: "dpl_Old" });
	await userEvent.click(await screen.findByRole("button", { name: "回滚" }));
	const dialog = await screen.findByRole("dialog");
	expect(dialog.textContent).toContain("shop.dev");
	expect(dialog.textContent).toContain("不再自动上线新版本");
	expect(host.vercel.writes()).toEqual([]);
	await userEvent.click(within(dialog).getByRole("button", { name: "回滚" }));
	await waitFor(() => expect(host.ui.notify).toHaveBeenCalledWith(expect.objectContaining({ variant: "success" })));
	expect(host.vercel.writes()).toHaveLength(1);
});

it("offers no change while a deployment is building", async () => {
	host.vercel.world.deployments.unshift(rawDeployment("dpl_Busy", { readyState: "BUILDING", ready: null }));
	show({ deployment: "dpl_Busy" });
	await screen.findByRole("heading", { name: "change Busy" });
	expect(screen.queryByRole("button", { name: "重新部署" })).toBeNull();
});

it("shows variable names but no values", async () => {
	show({ deployment: "dpl_Live", section: "info" });
	expect(await screen.findByText("DATABASE_URL")).toBeTruthy();
	expect(document.body.textContent).not.toContain("encrypted-secret");
});

it("shows how to sign in, and loads after that", async () => {
	host.vercel.world.signedIn = false;
	show();
	expect(await screen.findByText("vercel login")).toBeTruthy();
	host.vercel.world.signedIn = true;
	await userEvent.click(screen.getByRole("button", { name: "我已登录" }));
	expect(await screen.findByRole("button", { name: /change Live/u })).toBeTruthy();
});

it("lists projects with their live address", async () => {
	show({ tab: "projects" });
	expect(await screen.findByText("shop.dev")).toBeTruthy();
});

it("shows the conversation's project only for a linked folder", async () => {
	const Probe = ({ cwd }: { cwd: string }) => <>{host.tabs[0]!.useMeta({ cwd }) ? "offered" : "hidden"}</>;
	const { rerender } = render(<Probe cwd="/elsewhere" />);
	expect(screen.getByText("hidden")).toBeTruthy();
	rerender(<Probe cwd={LINKED} />);
	expect(await screen.findByText("offered")).toBeTruthy();
	cleanup();
	render(
		<HostFrame cwd={LINKED}>
			<host.Tab />
		</HostFrame>,
	);
	await userEvent.click(await screen.findByRole("button", { name: /change Bad/u }));
	expect(host.ui.openWorkspaceView).toHaveBeenCalledWith("vercel", {
		params: { tab: "deployments", team: "team_one", project: "prj_shop", deployment: "dpl_Bad" },
	});
});
