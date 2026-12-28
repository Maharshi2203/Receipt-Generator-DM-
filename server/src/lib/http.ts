import type { z } from "zod";
import { objectIdSchema } from "@receipt/shared";
import { AppError, notFound } from "./errors";

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join(".") || "form"] ??= issue.message;
  throw new AppError(400, "VALIDATION", "Please check the highlighted fields.", fields);
}

/** A malformed id is reported exactly like an unknown one. */
export function idParam(value: unknown): string {
  const result = objectIdSchema.safeParse(value);
  if (!result.success) throw notFound();
  return result.data;
}

export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");