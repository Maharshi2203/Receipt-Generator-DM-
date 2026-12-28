import { resolve } from "node:path";
import { createApp } from "./app";
import { env } from "./config/env";
import { connect, disconnect } from "./db/connection";
import { migrate } from "./db/migrations";
import { closeBrowser } from "./render/files";

await connect();
// In production, migrations are a separate deployment step.
if (env.NODE_ENV === "development") await migrate();

// The production bundle runs from /server/dist.
const clientDir = env.NODE_ENV === "production" ? resolve(import.meta.dirname, "../../client/dist") : undefined;
const server = createApp(clientDir).listen(env.PORT, (error) => {
  if (error) throw error;
  console.log(`API listening on port ${env.PORT}`);
});

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close(() => void Promise.allSettled([closeBrowser(), disconnect()]).then(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
