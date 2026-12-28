import mongoose, { type Connection } from "mongoose";
import { env } from "../config/env";

let connection: Connection | undefined;

/** Opens the one connection pool the app uses. */
export async function connect(uri = env.MONGODB_URI): Promise<Connection> {
  if (connection) return connection;
  const opened = mongoose.createConnection(uri, {
    dbName: env.DB_NAME,
    autoIndex: false,
    autoCreate: false,
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10_000,
  });
  try {
    await opened.asPromise();
  } catch (error) {
    // Otherwise a failed connection keeps trying in the background.
    await opened.close().catch(() => {});
    throw error;
  }
  connection = opened;
  return opened;
}

/** For development: explains the problem in plain words and keeps trying, so the app starts by itself once it is solved. */
export async function connectPatiently(uri = env.MONGODB_URI, wait = 5000): Promise<Connection> {
  let said = "";
  for (;;) {
    try {
      const opened = await connect(uri);
      if (said) console.log("Connected to the database.");
      return opened;
    } catch (error) {
      const message = explainConnectionError(error, uri);
      if (message !== said) console.error(`\n${message}\nTrying again every few seconds.\n`);
      said = message;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

const UNREACHABLE = /^(Mongo(ose)?ServerSelectionError|MongoNetwork(Timeout)?Error|MongoPoolClearedError|MongoNotConnectedError)$/;

export function isDatabaseUnreachable(error: unknown): boolean {
  return error instanceof Error && UNREACHABLE.test(error.name);
}

export function explainConnectionError(error: unknown, uri: string): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/auth/i.test(text)) return "The database refused the username or password in MONGODB_URI. Check it in .env, then restart.";
  if (/ENOTFOUND|ECONNREFUSED .*:53|querySrv|EAI_AGAIN|ETIMEOUT/i.test(text)) return "The database address cannot be found. Check your internet connection.";
  if (/mongodb\.net/.test(uri)) {
    return [
      "MongoDB Atlas is not accepting connections from this internet address.",
      "  Fix: cloud.mongodb.com > Network Access > Add IP Address > Add Current IP Address > Confirm",
      '  Or work without Atlas: stop this, then run "npm.cmd run dev:local" in the main project folder.',
    ].join("\n");
  }
  return "The local database is not running yet.";
}

export function getConnection(): Connection {
  if (!connection) throw new Error("The database is not connected");
  return connection;
}

export async function disconnect(): Promise<void> {
  const current = connection;
  connection = undefined;
  await current?.close();
}