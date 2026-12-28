import { randomUUID } from "node:crypto";
import type { Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import { env } from "../../config/env";
import { database } from "../../db/models";
import { randomToken, sha256 } from "../../lib/crypto";
import { unauthorised } from "../../lib/errors";

export const ACCESS_COOKIE = "access";
export const REFRESH_COOKIE = "refresh";
const ACCESS_SECONDS = 15 * 60;
const REFRESH_SECONDS = 30 * 24 * 60 * 60;
/** Two tabs may refresh at once. A repeat inside this window is not treated as theft. */
const REUSE_GRACE_MS = 10_000;

const secret = new TextEncoder().encode(env.JWT_SECRET);

export interface Subject {
  userId: string;
  version: number;
}

export async function verifyAccessToken(token: unknown): Promise<Subject | null> {
  if (typeof token !== "string") return null;
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"], issuer: "receipt-app" });
    const { sub, ver } = payload;
    return typeof sub === "string" && typeof ver === "number" ? { userId: sub, version: ver } : null;
  } catch {
    return null;
  }
}

function signAccessToken(subject: Subject): Promise<string> {
  return new SignJWT({ ver: subject.version })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("receipt-app")
    .setSubject(subject.userId)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_SECONDS}s`)
    .sign(secret);
}

const cookieBase = { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: "strict" } as const;

export async function startSession(res: Response, subject: Subject, familyId: string = randomUUID()): Promise<void> {
  const { RefreshToken } = database();
  const refresh = randomToken();
  await RefreshToken.create({
    tokenHash: sha256(refresh),
    familyId,
    userId: subject.userId,
    tokenVersion: subject.version,
    expiresAt: new Date(Date.now() + REFRESH_SECONDS * 1000),
  });
  // Closes the gap where the family is revoked while its next token is being created.
  if (await RefreshToken.exists({ familyId, revokedAt: { $ne: null } })) {
    await revokeFamily(familyId);
    throw unauthorised();
  }
  res.cookie(ACCESS_COOKIE, await signAccessToken(subject), {
    ...cookieBase,
    path: "/api",
    maxAge: ACCESS_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, refresh, { ...cookieBase, path: "/api/auth", maxAge: REFRESH_SECONDS * 1000 });
}

export function clearSession(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, { ...cookieBase, path: "/api" });
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase, path: "/api/auth" });
}

async function revokeFamily(familyId: string): Promise<void> {
  await database().RefreshToken.updateMany({ familyId, revokedAt: null }, { revokedAt: new Date() });
}

export async function rotateSession(res: Response, raw: unknown): Promise<void> {
  if (typeof raw !== "string") throw unauthorised();
  const { RefreshToken, User } = database();
  const tokenHash = sha256(raw);
  const now = new Date();
  let token = await RefreshToken.findOneAndUpdate(
    { tokenHash, usedAt: null, revokedAt: null, expiresAt: { $gt: now } },
    { usedAt: now },
  ).lean();
  if (!token) {
    token = await RefreshToken.findOne({ tokenHash }).lean();
    if (!token || token.revokedAt || token.expiresAt <= now || !token.usedAt) throw unauthorised();
    if (now.getTime() - token.usedAt.getTime() > REUSE_GRACE_MS) {
      await revokeFamily(token.familyId);
      throw unauthorised();
    }
  }
  const user = await User.findById(token.userId).lean();
  if (!user || user.status !== "ACTIVE" || user.tokenVersion !== token.tokenVersion) {
    await revokeFamily(token.familyId);
    throw unauthorised();
  }
  await startSession(res, { userId: String(user._id), version: user.tokenVersion }, token.familyId);
}

export async function endSession(res: Response, raw: unknown): Promise<void> {
  if (typeof raw === "string") {
    const token = await database().RefreshToken.findOne({ tokenHash: sha256(raw) }).lean();
    if (token) await revokeFamily(token.familyId);
  }
  clearSession(res);
}
