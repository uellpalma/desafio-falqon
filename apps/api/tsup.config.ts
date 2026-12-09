import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node22",
  platform: "node",
  clean: true,
  sourcemap: true,
  // empacota os pacotes do workspace (exportados como TS fonte)
  noExternal: [/^@reseerve\//],
});
