import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts", "src/vercel.ts", "src/scripts/migrate.ts", "src/scripts/seed.ts"],
  outdir: "dist",
  entryNames: "[name]",
  bundle: true,
  splitting: true,
  platform: "node",
  format: "esm",
  target: "node24",
  sourcemap: true,
  packages: "external",
  alias: { "@receipt/shared": "../shared/src/index.ts" },
});
