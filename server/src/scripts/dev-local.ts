// Runs the server with a practice database on this computer, so neither Atlas nor the internet is needed.
// These win over .env. The separate name keeps practice data apart from any other local database.
Object.assign(process.env, {
  NODE_ENV: "development",
  MONGODB_URI: "mongodb://127.0.0.1:27018/?replicaSet=rs0",
  DB_NAME: "receipts_local",
  ADMIN_RESET: "false",
});
const { connectPatiently, disconnect } = await import("../db/connection");
await connectPatiently();
await disconnect();
await import("./seed");
await import("../index");

export {};
