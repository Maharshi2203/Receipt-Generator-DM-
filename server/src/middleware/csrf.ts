import type { RequestHandler } from "express";
import { CSRF_HEADER } from "@receipt/shared";
import { env } from "../config/env";
import { hmac, randomToken, safeEqual } from "../lib/crypto";
import { AppError } from "../lib/errors";

const COOKIE = "csrf";
const sign = (nonce: string) => hmac(env.CSRF_SECRET, nonce);

export const issueCsrfToken: RequestHandler = (req, res) => {
  const existing: unknown = req.cookies[COOKIE];
  const nonce = typeof existing === "string" && existing.length === 43 ? existing : randomToken();
  res.cookie(COOKIE, nonce, { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: "strict", path: "/api" });
  res.json({ token: sign(nonce) });
};

/** Signed double-submit token plus an Origin check on every request that changes something. */
export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  const nonce: unknown = req.cookies[COOKIE];
  const token = req.get(CSRF_HEADER);
  const originOk = origin === undefined || origin === env.APP_ORIGIN;
  if (!originOk || typeof nonce !== "string" || !token || !safeEqual(token, sign(nonce))) {
    throw new AppError(403, "CSRF", "Your session needs refreshing. Please try again.");
  }
  next();
};
