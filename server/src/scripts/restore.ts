import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Usage: npm run restore <backup file> <new database name>
const [path, name] = process.argv.slice(2);
// npm starts this in /server, but the path was typed in the folder npm was run from.
const file = path && resolve(process.env.INIT_CWD ?? process.cwd(), path);
if (!file || !name || !existsSync(file)) {
  console.error(file && !existsSync(file) ? `There is no file at ${file}` : "Usage: npm run restore <backup file> <new database name>");
  process.exitCode = 1;
} else {
  process.env.DB_NAME = name;
  const { connect, disconnect } = await import("../db/connection");
  const { restoreBackup } = await import("../db/backup");
  await connect();
  try {
    const counts = await restoreBackup(file);
    console.log(`Restored ${counts.receipts} receipts and ${counts.users} accounts into "${name}". Set DB_NAME=${name} to use it.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await disconnect();
  }
}
