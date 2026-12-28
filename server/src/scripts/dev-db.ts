import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";

// A real MongoDB for local development. Data is kept in .data/db between runs.
const dbPath = resolve(import.meta.dirname, "../../../.data/db");
mkdirSync(dbPath, { recursive: true });
console.log("Starting MongoDB. The first run downloads it, which can take a few minutes.");

const replSet = await MongoMemoryReplSet.create({
  replSet: { name: "rs0", count: 1, storageEngine: "wiredTiger" },
  instanceOpts: [{ port: 27018, dbPath, storageEngine: "wiredTiger" }],
});
console.log("MongoDB is ready on port 27018. Leave this window open. Press Ctrl+C to stop.");

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await replSet.stop({ doCleanup: false });
  process.exit(0);
}
process.on("SIGINT", () => void stop());
process.on("SIGTERM", () => void stop());
