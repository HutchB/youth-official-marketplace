import tailwindcss from "@tailwindcss/vite";
import { vettaPluginFederation } from "@vetta-org/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		tailwindcss(),
		vettaPluginFederation({
			name: "yongsi_mes",
			entry: "./src/index.tsx",
			package: true,
		}),
	],
	server: {
		warmup: {
			clientFiles: ["./src/**/*.ts", "./src/**/*.tsx"],
		},
	},
	esbuild: {
		jsx: "automatic",
		jsxImportSource: "react",
	},
});
