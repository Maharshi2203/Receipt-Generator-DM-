export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthorised = () => new AppError(401, "UNAUTHENTICATED", "Please sign in.");
export const forbidden = () => new AppError(403, "FORBIDDEN", "You do not have access to this.");
export const notFound = () => new AppError(404, "NOT_FOUND", "Not found.");
export const conflict = (message: string, fields?: Record<string, string>) =>
  new AppError(409, "CONFLICT", message, fields);

/** The field whose unique index refused a write, or null for any other error. */
export function duplicateField(error: unknown): string | null {
  if (!isDuplicateKey(error)) return null;
  return Object.keys((error as { keyPattern?: object }).keyPattern ?? {})[0] ?? null;
}

export function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000;
}