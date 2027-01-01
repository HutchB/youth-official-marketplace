import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { nodeCommand } from "./node-command";

/** Only what reads. Everything else is answered here and never reaches Vercel. */
const isRead = (args: string[]): boolean =>
	args[0] === "logs" ||
	(args[0] === "deploy" && args[1] === "--dry") ||
	(args[0] === "api" &&
		args[1]?.startsWith("/v") === true &&
		args.slice(2).every((arg) => ["--raw", "--non-interactive"].includes(arg)));

export default defineConfig({
	root: import.meta.dirname,
	server: { port: 5201, strictPort: true, host: "127.0.0.1", fs: { allow: [".."] } },
	esbuild: { jsx: "automatic", jsxImportSource: "react" },
	optimizeDeps: { esbuildOptions: { jsx: "automatic", jsxImportSource: "react" } },
	plugins: [
		tailwindcss(),
		{
			name: "vercel-bridge",
			configureServer(server) {
				server.middlewares.use("/preview-locale", async (request, response) => {
					const lang = new URL(request.url ?? "", "http://localhost").searchParams.get("lang") === "en" ? "en" : "zh";
					response.setHeader("content-type", "application/json");
					response.end(await readFile(resolve(import.meta.dirname, `../locales/${lang}.json`), "utf8"));
				});
				server.middlewares.use("/api", async (request, response) => {
					let body = "";
					for await (const chunk of request) body += chunk;
					const {
						args = [],
						options,
						path,
					} = JSON.parse(body || "{}") as {
						args?: string[];
						options?: { cwd?: string; env?: Record<string, string> };
						path?: string;
					};
					const send = (value: unknown) => response.end(JSON.stringify(value));
					try {
						if (request.url === "/file") {
							// The plugin only ever asks for link files; do not serve anything else.
							const allowed = path && /\/\.vercel\/(?:project|repo)\.json$/u.test(path);
							return send({ content: allowed ? await readFile(path, "utf8").catch(() => null) : null });
						}
						if (isRead(args)) return send(await nodeCommand.run("vercel", args, { ...options, timeoutMs: 60_000 }));
						console.info("not sent to Vercel:", args.join(" "));
						send({ stdout: "", stderr: "Error: The preview does not change anything on Vercel.", exitCode: 1 });
					} catch (error) {
						send({ error: String(error) });
					}
				});
			},
		},
	],
});
