import { z } from "zod";
import { ROLES, USER_STATUSES } from "../constants";
import { nameSchema, pageQuery, phoneSchema, usernameSchema } from "./common";

export const createUserSchema = z.object({
  name: nameSchema,
  username: usernameSchema,
  phone: phoneSchema,
  role: z.enum(ROLES).default("USER"),
});
export type CreateUserInput = z.input<typeof createUserSchema>;

export const listUsersSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(USER_STATUSES).optional(),
  role: z.enum(ROLES).optional(),
  ...pageQuery,
});