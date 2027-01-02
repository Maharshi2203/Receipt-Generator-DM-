import { z } from "zod";

/** Turns an empty form field into null. */
export const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === undefined || (typeof value === "string" && !value.trim()) ? null : value), schema.nullable());

export const line = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`);

/** Returns an E.164 number, or null. Ten-digit numbers are treated as Indian mobiles. */
export function normalisePhone(input: string): string | null {
  const compact = input.replace(/[\s().-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(compact)) {
    return compact.startsWith("+91") && !/^\+91[6-9]\d{9}$/.test(compact) ? null : compact;
  }
  const match = /^(?:0|91)?([6-9]\d{9})$/.exec(compact);
  return match ? `+91${match[1]}` : null;
}

export const phoneSchema = z
  .string()
  .max(30, "Enter a valid phone number")
  .transform((value, ctx) => {
    const phone = normalisePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Enter a valid phone number, for example 98765 43210" });
      return z.NEVER;
    }
    return phone;
  });

export const nameSchema = z.string().trim().min(2, "Enter at least 2 characters").max(100, "Use 100 characters or fewer");

/** Any text works. Capitals and extra spaces do not matter, so "Asha Patel" and "asha patel" are the same person. */
export const usernameSchema = z
  .string()
  .max(200, "Use 50 characters or fewer")
  .transform((value) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase())
  .pipe(z.string().min(2, "Enter at least 2 characters").max(50, "Use 50 characters or fewer"));

export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use 128 characters or fewer")
  .refine((value) => new Set(value).size >= 5, "Use a less repetitive password");

export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/i);

export const pageQuery = {
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export function maskPhone(phone: string): string {
  return `${phone.slice(0, 3)}******${phone.slice(-4)}`;
}