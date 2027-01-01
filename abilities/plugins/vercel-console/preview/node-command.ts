import { spawn } from "node:child_process";
/** The host's command API over real processes, for scripts and the preview page. */
export const nodeCommand = {
	run: (
		file: string,
		args: string[] = [],
		options: { timeoutMs?: number; cwd?: string; env?: Record<string, string> } = {},
	) =>
		new Promise<{ stdout: string; stderr: string; exitCode: number | null }>((resolve, reject) => {
			const child = spawn(file, args, {
				stdio: ["ignore", "pipe", "pipe"],
				timeout: options.timeoutMs ?? 30_000,
				cwd: options.cwd,
				env: { ...process.env, ...options.env },
			});
			let stdout = "";
			let stderr = "";
			child.stdout.on("data", (data) => {
				stdout += data;
			});
			child.stderr.on("data", (data) => {
				stderr += data;
			});
			child.on("error", reject);
			child.on("close", (exitCode) => resolve({ stdout, stderr, exitCode }));
		}),
};
