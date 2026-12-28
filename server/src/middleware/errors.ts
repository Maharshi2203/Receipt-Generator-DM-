import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiErrorBody } from "@receipt/shared";
import { explainConnectionError, isDatabaseUnreachable } from "../db/connection";
import { env } from "../config/env";
import { AppError, notFound } from "../lib/errors";

let lastExplained = 0;

export const unknownRoute: RequestHandler = () => {
  throw notFound();
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (isDatabaseUnreachable(error)) {
    // Every request fails at once, so the reason is logged once a minute.
    if (Date.now() - lastExplained > 60_000) {
      lastExplained = Date.now();
      console.error(`\n${explainConnectionError(error, env.MONGODB_URI)}\n`);
    }
    return new AppError(503, "DATABASE_UNREACHABLE", "The app cannot reach its database right now. Please try again in a minute.");
  }
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 404) return notFound();
  if (status === 413) return new AppError(413, "TOO_LARGE", "That request is too large.");
  if (typeof status === "number" && status >= 400 && status < 500) {
    return new AppError(400, "BAD_REQUEST", "The request could not be read.");
  }
  console.error(error);
  return new AppError(500, "INTERNAL", "Something went wrong. Please try again.");
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const { status, code, message, fields } = toAppError(error);
  const body: ApiErrorBody = { error: { code, message, ...(fields && { fields }) } };
  res.status(status).json(body);
};
