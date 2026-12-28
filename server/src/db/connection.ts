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
  });
  await opened.asPromise();
  connection = opened;
  return opened;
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