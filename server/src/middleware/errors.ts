import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiErrorBody } from "@receipt/shared";
import { AppError, notFound } from "../lib/errors";

export const unknownRoute: RequestHandler = () => {
  throw notFound();
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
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
