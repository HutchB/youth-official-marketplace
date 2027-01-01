import { vettaPluginFederation } from "@vetta-org/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [vettaPluginFederation({ name: "dbx_mcp", entry: "./src/index.ts" })],
});
