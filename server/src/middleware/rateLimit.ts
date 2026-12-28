import type { Request, RequestHandler } from "express";
import { env } from "../config/env";
import { getConnection } from "../db/connection";
import { sha256 } from "../lib/crypto";
import { AppError, isDuplicateKey } from "../lib/errors";

const WINDOW_MS = 15 * 60 * 1000;

interface Bucket {
  _id: string;
  count: number;
  expiresAt: Date;
}

function buckets() {
  const db = getConnection().db;
  if (!db) throw new Error("The database is not connected");
  return db.collection<Bucket>("rateLimits");
}

async function hit(key: string): Promise<Bucket> {
  const now = new Date();
  const live = { $gt: ["$expiresAt", now] };
  const update = [
    {
      $set: {
        count: { $cond: [live, { $add: ["$count", 1] }, 1] },
        expiresAt: { $cond: [live, "$expiresAt", new Date(now.getTime() + WINDOW_MS)] },
      },
    },
  ];
  const run = () => buckets().findOneAndUpdate({ _id: sha256(key) }, update, { upsert: true, returnDocument: "after" });
  const bucket = await run().catch((error: unknown) => {
    // Two first attempts can race to insert the same bucket.
    if (isDuplicateKey(error)) return run();
    throw error;
  });
  if (!bucket) throw new Error("Rate limit bucket was not saved");
  return bucket;
}

export const clientIp = (req: Request) => (env.CLIENT_IP_HEADER && req.get(env.CLIENT_IP_HEADER)) || req.ip;

/** Counts one attempt against each key and rejects when any key is over its limit. */
export async function consume(limits: { key: string; max: number }[]): Promise<void> {
  const results = await Promise.all(limits.map(async ({ key, max }) => ({ bucket: await hit(key), max })));
  if (results.some(({ bucket, max }) => bucket.count > max)) {
    throw new AppError(429, "RATE_LIMITED", "Too many attempts. Please wait 15 minutes and try again.");
  }
}

export async function clearLimit(...keys: string[]): Promise<void> {
  await buckets().deleteMany({ _id: { $in: keys.map(sha256) } });
}

export const limitByIp =
  (name: string, max: number): RequestHandler =>
  async (req, _res, next) => {
    await consume([{ key: `${name}:ip:${clientIp(req)}`, max }]);
    next();
  };
