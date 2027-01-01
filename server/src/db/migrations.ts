import type { Connection } from "mongoose";
import { getConnection } from "./connection";

type Database = NonNullable<Connection["db"]>;

/** Migrations must be safe to run again, because a crash can happen before one is recorded. */
interface Migration {
  id: string;
  up(db: Database): Promise<void>;
}

const migrations: Migration[] = [
  {
    id: "001-initial",
    async up(db) {
      await db.collection("users").createIndexes([
        { key: { phone: 1 }, unique: true },
        { key: { name: 1, _id: 1 } },
      ]);
      await db.collection("activationTokens").createIndexes([
        { key: { tokenHash: 1 }, unique: true },
        { key: { userId: 1 } },
      ]);
      await db.collection("refreshTokens").createIndexes([
        { key: { tokenHash: 1 }, unique: true },
        { key: { familyId: 1 } },
        { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
      ]);
      await db.collection("rateLimits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await db.collection("receipts").createIndexes([
        { key: { sequence: -1 }, unique: true },
        { key: { idempotencyKey: 1 }, unique: true },
        { key: { userId: 1, sequence: -1 } },
        { key: { date: 1, sequence: -1 } },
        // A cancelled receipt can be reissued once.
        {
          key: { replacesReceiptId: 1 },
          unique: true,
          partialFilterExpression: { replacesReceiptId: { $type: "objectId" } },
        },
      ]);
      await db
        .collection<{ _id: string; seq: number }>("counters")
        .updateOne({ _id: "receipt" }, { $setOnInsert: { seq: 0 } }, { upsert: true });
    },
  },
  {
    id: "002-usernames",
    async up(db) {
      await db.collection("users").createIndex({ username: 1 }, { unique: true });
    },
  },
  {
    // Signing up no longer needs approval, so people who were waiting can sign in.
    id: "003-no-approval",
    async up(db) {
      await db.collection("users").updateMany({ status: "REQUESTED" }, { $set: { status: "ACTIVE" } });
    },
  },
  {
    // The admin chose 166 as the next number. Receipts already issued keep their numbers.
    id: "004-start-at-166",
    async up(db) {
      await db
        .collection<{ _id: string; seq: number }>("counters")
        .updateOne({ _id: "receipt", seq: { $lt: 165 } }, { $set: { seq: 165 } });
    },
  },
  {
    // Corrects the spelling in Settings. Receipts already issued are corrected when they are printed.
    id: "005-ksheerjamba",
    async up(db) {
      const purposeLine = { $replaceAll: { input: "$purposeLine", find: "क्षीरजम्बा", replacement: "क्षीरजाम्बा" } };
      await db.collection("settings").updateMany({ purposeLine: /क्षीरजम्बा/ }, [{ $set: { purposeLine } }]);
    },
  },
  {
    id: "006-slip-photos",
    async up(db) {
      await db.collection("slipPhotos").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    },
  },
];

/** Applies whatever has not run yet and returns its names. */
export async function migrate(): Promise<string[]> {
  const db = getConnection().db;
  if (!db) throw new Error("The database is not connected");
  const history = db.collection<{ _id: string; appliedAt: Date }>("migrations");
  const done = new Set((await history.find().toArray()).map((entry) => entry._id));
  const applied: string[] = [];
  for (const migration of migrations) {
    if (done.has(migration.id)) continue;
    await migration.up(db);
    await history.updateOne({ _id: migration.id }, { $setOnInsert: { appliedAt: new Date() } }, { upsert: true });
    applied.push(migration.id);
  }
  return applied;
}
