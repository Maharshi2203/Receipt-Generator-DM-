import type { ClientSession, Types } from "mongoose";
import { ACTIVATION_HOURS, type ActivationLink } from "@receipt/shared";
import { env } from "../../config/env";
import { database, type User } from "../../db/models";
import { randomToken, sha256 } from "../../lib/crypto";
import { AppError } from "../../lib/errors";

const invalidLink = () =>
  new AppError(400, "INVALID_LINK", "This link has expired or has already been used. Ask your admin for a new one.");

/** Replaces any earlier link for this user. Only the hash of the new token is stored. */
export async function createActivationLink(
  userId: Types.ObjectId,
  createdBy: string,
  session: ClientSession,
): Promise<ActivationLink> {
  const { ActivationToken } = database();
  const now = new Date();
  await ActivationToken.updateMany({ userId, usedAt: null }, { usedAt: now }, { session });
  const token = randomToken();
  const expiresAt = new Date(now.getTime() + ACTIVATION_HOURS * 60 * 60 * 1000);
  await ActivationToken.create([{ userId, tokenHash: sha256(token), expiresAt, createdBy }], { session });
  // The part after # is never sent to a server, so the token stays out of access logs.
  return { url: `${env.APP_ORIGIN}/activate#token=${token}`, expiresAt: expiresAt.toISOString() };
}

/** Resets access: any old password and every session stop working straight away. */
export async function resetAccess(
  userId: string,
  createdBy: string,
  session: ClientSession,
): Promise<{ user: User; activation: ActivationLink } | null> {
  const user = await database()
    .User.findOneAndUpdate(
      { _id: userId, status: { $in: ["PENDING", "ACTIVE"] } },
      { $set: { status: "PENDING", passwordHash: null }, $inc: { tokenVersion: 1 } },
      { returnDocument: "after", session },
    )
    .lean();
  return user && { user, activation: await createActivationLink(user._id, createdBy, session) };
}

export async function findActivation(token: string): Promise<User> {
  const { ActivationToken, User } = database();
  const record = await ActivationToken.findOne({
    tokenHash: sha256(token),
    usedAt: null,
    expiresAt: { $gt: new Date() },
  }).lean();
  const user = record && (await User.findOne({ _id: record.userId, status: "PENDING" }).lean());
  if (!user) throw invalidLink();
  return user;
}

export async function completeActivation(token: string, passwordHash: string): Promise<void> {
  const { ActivationToken, User, transaction } = database();
  await transaction(async (session) => {
    const now = new Date();
    const claimed = await ActivationToken.findOneAndUpdate(
      { tokenHash: sha256(token), usedAt: null, expiresAt: { $gt: now } },
      { usedAt: now },
      { session },
    ).lean();
    if (!claimed) throw invalidLink();
    const result = await User.updateOne(
      { _id: claimed.userId, status: "PENDING" },
      { $set: { status: "ACTIVE", passwordHash }, $inc: { tokenVersion: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) throw invalidLink();
  });
}
