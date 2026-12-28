import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The USB link from an Android phone reaches 127.0.0.1 only, not the newer ::1 form of localhost.
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy: { "/api": `http://127.0.0.1:${process.env.PORT ?? 4000}` } },
  test: { environment: "jsdom", setupFiles: "./src/test/setup.ts" },
});
