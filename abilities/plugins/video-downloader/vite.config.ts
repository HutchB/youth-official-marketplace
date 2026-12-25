import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { vettaPluginFederation } from "@vetta-org/plugin-vite";
import { servicePayloadPlugin } from "./scripts/service-payload-plugin.mjs";

export default defineConfig({
  base: "./",
  plugins: [
    servicePayloadPlugin(),
    tailwindcss(),
    vettaPluginFederation({ name: "video-downloader", entry: "./src/index.tsx" }),
  ],
  build: { assetsInlineLimit: 0 },
  esbuild: { jsx: "automatic", jsxImportSource: "react" },
});
