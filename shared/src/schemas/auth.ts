import { z } from "zod";
import { newPasswordSchema, phoneSchema, usernameSchema } from "./common";

const existingPassword = z.string().min(1, "Enter your password").max(128, "Password is too long");

export const loginSchema = z.object({
  username: usernameSchema,
  password: existingPassword,
});
export type LoginInput = z.input<typeof loginSchema>;

export const signUpSchema = z.object({
  username: usernameSchema,
  phone: phoneSchema,
  password: newPasswordSchema,
});
export type SignUpInput = z.input<typeof signUpSchema>;

export const activationCheckSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "This link is not valid"),
});
export type ActivationCheckInput = z.input<typeof activationCheckSchema>;

export const activationCompleteSchema = activationCheckSchema.extend({ password: newPasswordSchema });
export type ActivationCompleteInput = z.input<typeof activationCompleteSchema>;