import { z } from "zod";
import { RELATION_KEYS, TITLE_KEYS } from "../receipt";
import { line, newPasswordSchema, optional, phoneSchema, usernameSchema } from "./common";

const existingPassword = z.string().min(1, "Enter your password").max(128, "Password is too long");

export const loginSchema = z.object({
  username: usernameSchema,
  password: existingPassword,
});
export type LoginInput = z.input<typeof loginSchema>;

/** Asks for what an admin needs to write this person's receipts, with the same limits as the receipt. */
export const signUpSchema = z
  .object({
    title: z.enum(TITLE_KEYS, "Choose a title"),
    name: line(80).min(2, "Enter at least 2 characters"),
    relation: optional(z.enum(RELATION_KEYS)),
    relativeName: optional(line(80)),
    city: z.string("Choose your city").trim().min(1, "Choose your city").min(2, "Enter at least 2 characters").max(80, "Use 80 characters or fewer"),
    phone: phoneSchema,
    username: usernameSchema,
    password: newPasswordSchema,
  })
  .superRefine((value, ctx) => {
    const fail = (field: string, message: string) => ctx.addIssue({ code: "custom", path: [field], message });
    if (value.relation && !value.relativeName) fail("relativeName", "Enter the relative's name");
    if (value.relativeName && !value.relation) fail("relation", "Choose the relation");
  });
export type SignUpInput = z.input<typeof signUpSchema>;

export const activationCheckSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "This link is not valid"),
});
export type ActivationCheckInput = z.input<typeof activationCheckSchema>;

export const activationCompleteSchema = activationCheckSchema.extend({ password: newPasswordSchema });
export type ActivationCompleteInput = z.input<typeof activationCompleteSchema>;