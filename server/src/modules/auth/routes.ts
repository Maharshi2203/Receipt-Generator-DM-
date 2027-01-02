import { Router } from "express";
import {
  activationCheckSchema,
  activationCompleteSchema,
  loginSchema,
  signUpSchema,
  type ActivationInfo,
  type Session,
} from "@receipt/shared";
import { database } from "../../db/models";
import { hashPassword, verifyPassword } from "../../lib/crypto";
import { AppError, conflict, duplicateField } from "../../lib/errors";
import { parse } from "../../lib/http";
import { authenticate, currentUser, toSignedInUser, type SignedInUser } from "../../middleware/authenticate";
import { issueCsrfToken } from "../../middleware/csrf";
import { clientIp, clearLimit, consume, limitByIp } from "../../middleware/rateLimit";
import { loadLetterhead } from "../settings/service";
import { completeActivation, findActivation } from "../users/activation";
import { REFRESH_COOKIE, clearSession, endSession, rotateSession, startSession } from "./tokens";

export const ACCOUNT_IP_LIMIT = 8;
export const SIGN_UP_IP_LIMIT = 10;

const toSession = async (user: SignedInUser): Promise<Session> => ({
  organisationName: (await loadLetterhead(database())).name,
  user,
});

export const authRoutes = Router();

authRoutes.get("/csrf", issueCsrfToken);

authRoutes.post("/login", async (req, res) => {
  const { username, password } = parse(loginSchema, req.body);
  // Slows password guessing without letting one stranger lock the real person out.
  const pair = `login:pair:${clientIp(req)}:${username}`;
  await consume([
    { key: `login:ip:${clientIp(req)}`, max: 60 },
    { key: `login:account:${username}`, max: 50 },
    { key: pair, max: ACCOUNT_IP_LIMIT },
  ]);
  const user = await database().User.findOne({ username }).select("+passwordHash").lean();
  const valid = await verifyPassword(user?.passwordHash, password);
  if (!user || !valid || user.status !== "ACTIVE") throw new AppError(401, "BAD_CREDENTIALS", "Username or password is incorrect.");

  await clearLimit(pair);
  await startSession(res, { userId: String(user._id), version: user.tokenVersion });
  res.json(await toSession(toSignedInUser(user)));
});

/** The cities to choose from at sign-up. Open to everyone, so it never includes anything about the members. */
authRoutes.get("/cities", limitByIp("cities", 120), async (_req, res) => {
  const cities = await database().Member.distinct("city");
  res.json(cities.filter((city): city is string => Boolean(city)).sort(new Intl.Collator("hi").compare));
});

/** Creates a user account and signs it in. It sees no receipts until an admin links one to it. */
authRoutes.post("/signup", limitByIp("signup", SIGN_UP_IP_LIMIT), async (req, res) => {
  const { password, ...details } = parse(signUpSchema, req.body);
  await consume([{ key: "signup:all", max: 60 }]);
  try {
    const passwordHash = await hashPassword(password);
    const user = await database().User.create({
      ...details,
      passwordHash,
      role: "USER",
      status: "ACTIVE",
    });
    await startSession(res, { userId: String(user._id), version: user.tokenVersion });
    res.status(201).json(await toSession(toSignedInUser(user)));
  } catch (error) {
    const field = duplicateField(error);
    if (field === "username") throw conflict("Username taken.", { username: "Already taken. Choose another." });
    if (field === "phone") throw conflict("Phone number in use.", { phone: "This number already has an account. Ask your admin." });
    throw error;
  }
});

authRoutes.post("/refresh", async (req, res) => {
  try {
    await rotateSession(res, req.cookies[REFRESH_COOKIE]);
  } catch (error) {
    if (error instanceof AppError) clearSession(res);
    throw error;
  }
  res.status(204).end();
});

authRoutes.post("/logout", async (req, res) => {
  await endSession(res, req.cookies[REFRESH_COOKIE]);
  res.status(204).end();
});

authRoutes.get("/me", authenticate, async (req, res) => {
  res.json(await toSession(currentUser(req)));
});

const activationLimit = limitByIp("activation", 40);

authRoutes.post("/activation/check", activationLimit, async (req, res) => {
  const { token } = parse(activationCheckSchema, req.body);
  const user = await findActivation(token);
  const info: ActivationInfo = { name: user.name, username: user.username };
  res.json(info);
});

authRoutes.post("/activation/complete", activationLimit, async (req, res) => {
  const { token, password } = parse(activationCompleteSchema, req.body);
  // Checked first so that junk tokens never cost a password hash.
  await findActivation(token);
  await completeActivation(token, await hashPassword(password));
  res.status(204).end();
});
