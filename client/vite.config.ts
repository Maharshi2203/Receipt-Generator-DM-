import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** The server accepts sign-in from localhost only, so pages opened at 127.0.0.1 move there. */
const useLocalhost: Plugin = {
  name: "use-localhost",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const { host, accept } = req.headers;
      if (!host?.startsWith("127.0.0.1:") || !accept?.includes("text/html")) return next();
      res.writeHead(302, { location: `http://${host.replace("127.0.0.1", "localhost")}${req.url ?? "/"}` }).end();
    });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), useLocalhost],
  // The USB link from an Android phone reaches 127.0.0.1 only, not the newer ::1 form of localhost.
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy: { "/api": `http://127.0.0.1:${process.env.PORT ?? 4000}` } },
  test: { environment: "jsdom", setupFiles: "./src/test/setup.ts" },
});
