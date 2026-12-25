import tailwindcss from "@tailwindcss/vite";
import { vettaPluginFederation } from "@vetta-org/plugin-vite";
import { defineConfig } from "vite";
import { APP } from "./src/app.config";

export default defineConfig({
  plugins: [
    tailwindcss(),
    vettaPluginFederation({
      name: APP.id,
      entry: "./src/index.tsx",
    }),
  ],
  esbuild: {
    jsx: "automatic",
    jsxImportSource: "react",
  },
});
