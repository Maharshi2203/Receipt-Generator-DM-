import { resolve } from "node:path";

// Usage: npm run backup [database name]. Without a name it uses DB_NAME.
const [name] = process.argv.slice(2);
if (name) process.env.DB_NAME = name;
const { env } = await import("../config/env");
const { connect, disconnect } = await import("../db/connection");
const { writeBackup } = await import("../db/backup");

const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
const file = resolve(import.meta.dirname, "../../../backups", `${env.DB_NAME}-${stamp}.jsonl.gz`);
await connect();
try {
  const counts = await writeBackup(file);
  if (!counts.users) {
    console.error(`"${env.DB_NAME}" has no accounts, so this backup is probably of the wrong database.`);
    process.exitCode = 1;
  }
  console.log(`Saved ${counts.receipts} receipts and ${counts.users} accounts from "${env.DB_NAME}" to ${file}`);
} finally {
  await disconnect();
}
