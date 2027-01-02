import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Usage: npm run past-receipts [database name]. Without a name it uses DB_NAME.
const [name] = process.argv.slice(2);
if (name) process.env.DB_NAME = name;
const { env } = await import("../config/env");
const { connect, disconnect } = await import("../db/connection");
const { addPastReceipts, parsePastReceipts } = await import("../db/pastReceipts");

const receipts = parsePastReceipts(readFileSync(resolve(import.meta.dirname, "../../../reference/past-receipts.csv"), "utf8"));
await connect();
try {
  const { added, already } = await addPastReceipts(receipts);
  console.log(`Added ${added} past receipts to "${env.DB_NAME}". ${already} were already there.`);
} finally {
  await disconnect();
}

export {};
