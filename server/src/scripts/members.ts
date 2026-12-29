import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Usage: npm run members [database name]. Without a name it uses DB_NAME.
const [name] = process.argv.slice(2);
if (name) process.env.DB_NAME = name;
const { env } = await import("../config/env");
const { connect, disconnect } = await import("../db/connection");
const { parseMembers, replaceMembers } = await import("../db/members");

const members = parseMembers(readFileSync(resolve(import.meta.dirname, "../../../reference/members.csv"), "utf8"));
await connect();
try {
  console.log(`Saved ${await replaceMembers(members)} members in "${env.DB_NAME}", replacing the earlier list.`);
} finally {
  await disconnect();
}

export {};
