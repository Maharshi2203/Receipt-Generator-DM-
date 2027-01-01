import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import { mongo } from "mongoose";
import { getConnection } from "./connection";
import { migrate } from "./migrations";

const { EJSON } = mongo.BSON;
const FORMAT = "receipt-backup-1";
/** Sign-in sessions and rate limits are left out, and restoring runs the migrations again to rebuild the indexes. */
const COLLECTIONS = ["users", "activationTokens", "members", "settings", "assets", "slipPhotos", "counters", "receipts"] as const;
const BATCH = 200;

export type Counts = Record<string, number>;
type Line = { format: string } | { c: string; d: mongo.BSON.Document } | { end: Counts };

function database() {
  const db = getConnection().db;
  if (!db) throw new Error("The database is not connected");
  return db;
}

/** Writes every record to one compressed file, all as they were at the same moment. */
export async function writeBackup(file: string): Promise<Counts> {
  const db = database();
  const session = getConnection().getClient().startSession({ snapshot: true });
  const counts: Counts = {};
  async function* lines() {
    const line = (value: Line) => `${EJSON.stringify(value, { relaxed: false })}\n`;
    yield line({ format: FORMAT });
    for (const name of COLLECTIONS) {
      counts[name] = 0;
      for await (const document of db.collection(name).find({}, { session })) {
        counts[name]++;
        yield line({ c: name, d: document });
      }
    }
    // Without this last line the file is incomplete, and restoring refuses it.
    yield line({ end: counts });
  }
  const partial = `${file}.partial`;
  await mkdir(dirname(file), { recursive: true });
  try {
    await pipeline(Readable.from(lines()), createGzip(), createWriteStream(partial, { mode: 0o600 }));
    await rename(partial, file);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  } finally {
    await session.endSession();
  }
  return counts;
}

/** Reads the whole file, passing on each record, and fails unless it is complete. */
async function readBackup(file: string, onRecord: (collection: string, document: mongo.BSON.Document) => Promise<void> | void) {
  const counts: Counts = Object.fromEntries(COLLECTIONS.map((name) => [name, 0]));
  let started = false;
  let end: Counts | undefined;
  const source = createReadStream(file);
  const unzipped = createGunzip();
  const piping = pipeline(source, unzipped);
  piping.catch(() => {});
  for await (const text of createInterface({ input: unzipped, crlfDelay: Infinity })) {
    const line = EJSON.parse(text, { relaxed: false }) as Line;
    if (!started) {
      if (!("format" in line) || line.format !== FORMAT) break;
      started = true;
    } else if ("c" in line) {
      if (counts[line.c] === undefined) throw new Error(`The backup has an unknown collection: ${line.c}`);
      counts[line.c]!++;
      await onRecord(line.c, line.d);
    } else if ("end" in line) {
      end = Object.fromEntries(Object.entries(line.end).map(([name, count]) => [name, Number(count)]));
    }
  }
  if (!started) throw new Error("This is not a backup made by this app.");
  await piping;
  // Older backups do not count collections that were added later.
  if (!end || COLLECTIONS.some((name) => (end[name] ?? 0) !== counts[name])) throw new Error("This backup is incomplete.");
  return counts;
}

/** Fills an empty database from a backup. It never changes one that already holds something. */
export async function restoreBackup(file: string): Promise<Counts> {
  const db = database();
  if ((await db.listCollections().toArray()).length > 0) {
    throw new Error(`The database "${db.databaseName}" is not empty. Restore into a new name instead.`);
  }
  // Check the whole file before writing anything.
  await readBackup(file, () => {});
  let batch: { name: string; documents: mongo.BSON.Document[] } | undefined;
  const flush = async () => {
    if (batch) await db.collection(batch.name).insertMany(batch.documents);
    batch = undefined;
  };
  const counts = await readBackup(file, async (name, document) => {
    if (batch && (batch.name !== name || batch.documents.length === BATCH)) await flush();
    batch ??= { name, documents: [] };
    batch.documents.push(document);
  });
  await flush();
  await migrate();
  return counts;
}
