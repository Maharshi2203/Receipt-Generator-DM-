import { z } from "zod";
import { MAX_PAISE, parseRupees } from "../money";
import {
  PAYMENT_METHOD_KEYS,
  RECEIPT_STATUSES,
  RECEIVERS,
  RELATION_KEYS,
  TITLE_KEYS,
  todayInIndia,
} from "../receipt";
import { objectIdSchema, pageQuery, phoneSchema } from "./common";

/** Turns an empty form field into null. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === undefined || (typeof value === "string" && !value.trim()) ? null : value), schema.nullable());

const line = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`);

export const dateSchema = z.iso.date("Enter a valid date").refine((value) => value >= "2000-01-01", "Enter a later date");

const receiptFields = z.object({
  date: dateSchema.refine((value) => value <= todayInIndia(), "The date cannot be in the future"),
  userId: optional(objectIdSchema),
  recipientPhone: optional(phoneSchema),
  title: z.enum(TITLE_KEYS, "Choose a title"),
  receivedFrom: line(80).min(2, "Enter at least 2 characters"),
  relation: optional(z.enum(RELATION_KEYS)),
  relativeName: optional(line(80)),
  place: optional(line(80)),
  paymentMethod: z.enum(PAYMENT_METHOD_KEYS, "Choose a payment method"),
  referenceNumber: optional(line(40)),
  paymentReceivedBy: z.enum(RECEIVERS, "Choose who received the payment"),
  slipPhotoId: optional(objectIdSchema),
  note: optional(line(40)),
  replacesReceiptId: optional(objectIdSchema),
});

function checkTogether(
  value: Pick<z.output<typeof receiptFields>, "relation" | "relativeName" | "paymentMethod" | "referenceNumber">,
  ctx: z.RefinementCtx,
) {
  const fail = (field: string, message: string) => ctx.addIssue({ code: "custom", path: [field], message });
  if (value.relation && !value.relativeName) fail("relativeName", "Enter the relative's name");
  if (value.relativeName && !value.relation) fail("relation", "Choose the relation");
  if (value.paymentMethod !== "CASH" && value.paymentMethod !== "ONLINE" && !value.referenceNumber) {
    fail("referenceNumber", "Enter the reference or cheque number");
  }
}

const amountRange = z
  .number()
  .int()
  .min(1, "Enter an amount above zero")
  .max(MAX_PAISE, "This amount is too large");

/** What the server accepts. */
export const receiptContentSchema = receiptFields.extend({ amountPaise: amountRange }).superRefine(checkTogether);
export type ReceiptContent = z.output<typeof receiptContentSchema>;

export const createReceiptSchema = receiptFields
  .extend({ amountPaise: amountRange, idempotencyKey: z.uuid() })
  .superRefine(checkTogether);

/** What the admin types. The amount is read as rupees and becomes paise. */
export const receiptFormSchema = receiptFields
  .extend({
    amount: z
      .string()
      .transform((value, ctx) => {
        const paise = parseRupees(value);
        if (paise === null) {
          ctx.addIssue({ code: "custom", message: "Enter an amount such as 1,71,000 or 500.50" });
          return z.NEVER;
        }
        return paise;
      })
      .pipe(amountRange),
  })
  .superRefine(checkTogether)
  .transform(({ amount, ...rest }): ReceiptContent => ({ ...rest, amountPaise: amount }));

export const cancelReceiptSchema = z.object({ reason: line(200).min(3, "Say why, in at least 3 characters") });
export const linkReceiptSchema = z.object({ userId: objectIdSchema });

const receiptFilters = {
  search: z.string().trim().max(100).optional(),
  status: z.enum(RECEIPT_STATUSES).optional(),
  city: z.string().trim().max(80).optional(),
  receivedBy: z.enum(RECEIVERS).optional(),
};
export const listReceiptsSchema = z.object({ ...receiptFilters, ...pageQuery });
export const cityReportSchema = z
  .object(receiptFilters)
  .refine((value) => value.city || value.receivedBy, "Choose a city or who received the payment");

export const myReceiptsSchema = z.object(pageQuery);

export const settingsSchema = z.object({
  invocation: line(80),
  name: line(80).min(2, "Enter at least 2 characters"),
  contactNumbers: line(120).regex(/^[\d+,\s-]*$/, "Use only numbers, separated by commas"),
  purposeLine: line(140).min(3, "Enter the purpose line"),
});
export type SettingsInput = z.output<typeof settingsSchema>;
