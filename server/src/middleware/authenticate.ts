import type { Request, RequestHandler } from "express";
import type { Role } from "@receipt/shared";
import { database, type User } from "../db/models";
import { forbidden, unauthorised } from "../lib/errors";
import { ACCESS_COOKIE, verifyAccessToken } from "../modules/auth/tokens";

export interface SignedInUser {
  id: string;
  name: string;
  username: string;
  phone: string;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      user?: SignedInUser;
    }
  }
}

export const toSignedInUser = (user: User): SignedInUser => ({
  id: String(user._id),
  name: user.name,
  username: user.username,
  phone: user.phone,
  role: user.role,
});

/** Reads the account fresh each time, so deactivation takes effect on the next request. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const claims = await verifyAccessToken(req.cookies[ACCESS_COOKIE]);
  if (!claims) throw unauthorised();
  const user = await database().User.findById(claims.userId).lean();
  if (!user || user.status !== "ACTIVE" || user.tokenVersion !== claims.version) throw unauthorised();
  req.user = toSignedInUser(user);
  next();
};

export function currentUser(req: Request): SignedInUser {
  if (!req.user) throw unauthorised();
  return req.user;
}

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (currentUser(req).role !== "ADMIN") throw forbidden();
  next();
};
