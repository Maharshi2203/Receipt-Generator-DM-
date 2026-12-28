import { connect, disconnect } from "../db/connection";
import { migrate } from "../db/migrations";

await connect();
try {
  console.log("Migrations applied:", (await migrate()).join(", ") || "none, already up to date");
} finally {
  await disconnect();
}
