import { amountInWords, dateSchema, formatReceiptNumber, type PaymentMethod, type Title } from "@receipt/shared";
import { env } from "../config/env";
import { loadLetterhead } from "../modules/settings/service";
import { splitHonorific } from "./members";
import { database } from "./models";

export interface PastReceipt {
  sequence: number;
  date: string;
  title: Title | null;
  receivedFrom: string;
  place: string | null;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  paymentReceivedBy: string | null;
  note: string | null;
}

/** Reads "receipt,date,name,city,amount,method,received by,note" lines. The first line holds the headings. */
export function parsePastReceipts(text: string): PastReceipt[] {
  const seen = new Set<number>();
  return text.replace(/^\uFEFF/, "").split(/\r?\n/).slice(1).flatMap((line, index) => {
    if (!line.replaceAll(",", "").trim()) return [];
    const cells = line.split(",").map((cell) => cell.trim());
    const [number = "", date = "", full = "", city = "", amount = "", method = "", receivedBy = "", note = ""] = cells;
    const sequence = Number(number);
    const { title, name } = splitHonorific(full);
    const valid =
      cells.length === 8 &&
      /^\d+$/.test(number) && sequence >= 1 && sequence < env.FIRST_RECEIPT_NUMBER && !seen.has(sequence) &&
      dateSchema.safeParse(date).success &&
      name.length >= 2 && name.length <= 80 && city.length <= 80 && receivedBy.length <= 80 && note.length <= 40 &&
      /^[1-9]\d{0,8}$/.test(amount) &&
      (method === "CASH" || method === "ONLINE");
    if (!valid) throw new Error(`Line ${index + 2} of the past receipts is not right, so nothing was added.`);
    seen.add(sequence);
    return [{
      sequence,
      date,
      title,
      receivedFrom: name,
      place: city || null,
      amountPaise: Number(amount) * 100,
      paymentMethod: method as PaymentMethod,
      paymentReceivedBy: receivedBy || null,
      note: note || null,
    }];
  });
}

/** Adds the receipts written before the app was used. All are added or none, and running it again adds nothing twice. */
export async function addPastReceipts(receipts: PastReceipt[]): Promise<{ added: number; already: number }> {
  const db = database();
  const admin = await db.User.findOne({ role: "ADMIN" }).sort({ _id: 1 }).lean();
  if (!admin) throw new Error("This database has no admin, so it is probably the wrong one. Nothing was added.");
  const letterhead = await loadLetterhead(db);
  const key = (receipt: PastReceipt) => `past-receipt-${receipt.sequence}`;
  return db.transaction(async (session) => {
    const taken = await db.Receipt.find({ sequence: { $in: receipts.map((receipt) => receipt.sequence) } }).session(session).lean();
    const clash = taken.filter((receipt) => receipt.idempotencyKey !== `past-receipt-${receipt.sequence}`);
    if (clash.length) {
      throw new Error(`Already used by other receipts: ${clash.map((receipt) => formatReceiptNumber(receipt.sequence)).join(", ")}. Nothing was added.`);
    }
    const done = new Set(taken.map((receipt) => receipt.sequence));
    const missing = receipts.filter((receipt) => !done.has(receipt.sequence));
    if (missing.length) {
      await db.Receipt.insertMany(
        missing.map((receipt) => ({
          ...receipt,
          status: "ISSUED" as const,
          amountInWords: amountInWords(receipt.amountPaise),
          letterhead,
          pastRecord: true,
          idempotencyKey: key(receipt),
          requestHash: key(receipt),
          createdBy: admin._id,
        })),
        { session },
      );
    }
    return { added: missing.length, already: done.size };
  });
}
