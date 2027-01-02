import type { z } from "zod";
import {
  amountInWords,
  formatReceiptNumber,
  type ReceiptContent,
  type ReceiptDto,
  type ReceiptListItem,
  type createReceiptSchema,
} from "@receipt/shared";
import { env } from "../../config/env";
import type { Letterhead, Receipt } from "../../db/receiptModels";
import { database, type Db } from "../../db/models";
import { sha256 } from "../../lib/crypto";
import { AppError, conflict, isDuplicateKey, notFound } from "../../lib/errors";
import type { SignedInUser } from "../../middleware/authenticate";
import type { PrintableReceipt } from "../../render/receipt";
import { photoGone, slipPhotoId } from "./slipPhoto";
import { loadLetterhead, missingFrom } from "../settings/service";

/** Checks the linked account and works out everything the server decides itself. */
export async function resolveContent(db: Db, content: ReceiptContent) {
  const user = content.userId ? await db.User.findById(content.userId).lean() : null;
  if (content.userId && !user) {
    throw new AppError(400, "VALIDATION", "Please check the highlighted fields.", { userId: "Select a person again" });
  }
  return {
    ...content,
    // An account's own number is used when sharing, so it is never copied here.
    recipientPhone: user ? null : content.recipientPhone,
    amountInWords: amountInWords(content.amountPaise),
  };
}

export const toPrintable = (receipt: Receipt): PrintableReceipt => ({
  ...receipt,
  number: formatReceiptNumber(receipt.sequence),
});

export async function previewContent(content: ReceiptContent): Promise<PrintableReceipt> {
  const db = database();
  const resolved = await resolveContent(db, content);
  return {
    ...resolved,
    number: "#----",
    status: "ISSUED",
    letterhead: await loadLetterhead(db),
  };
}

async function checkReplaced(db: Db, id: string): Promise<void> {
  const original = await db.Receipt.findById(id).lean();
  if (!original) throw notFound();
  if (original.status !== "CANCELLED") throw conflict("Cancel the original receipt before reissuing it.");
  if (await db.Receipt.exists({ replacesReceiptId: id })) throw conflict("This receipt has already been reissued.");
}

/** The number and the receipt are saved together, so numbers never repeat or skip. */
export async function issueReceipt(admin: SignedInUser, input: z.output<typeof createReceiptSchema>) {
  const db = database();
  const { idempotencyKey, ...content } = input;
  const requestHash = sha256(JSON.stringify(Object.entries(content).sort(([a], [b]) => a.localeCompare(b))));

  const earlier = async (): Promise<Receipt | null> => {
    const receipt = await db.Receipt.findOne({ idempotencyKey }).lean();
    if (receipt && receipt.requestHash !== requestHash) {
      const number = formatReceiptNumber(receipt.sequence);
      throw conflict(`Receipt ${number} was already issued from this form. Check it before issuing another.`);
    }
    return receipt;
  };
  const existing = await earlier();
  if (existing) return { receipt: existing, created: false };

  const letterhead: Letterhead = await loadLetterhead(db);
  const missing = missingFrom(letterhead);
  if (missing.length) {
    throw new AppError(409, "SETTINGS_INCOMPLETE", `Add the ${missing.join(" and ")} in Settings before issuing receipts.`);
  }
  const resolved = await resolveContent(db, content);
  if (content.replacesReceiptId) await checkReplaced(db, content.replacesReceiptId);

  try {
    const receipt = await db.transaction(async (session) => {
      const counter = await db.Counter.findOneAndUpdate(
        { _id: "receipt" },
        [{ $set: { seq: { $max: [{ $add: ["$seq", 1] }, env.FIRST_RECEIPT_NUMBER] } } }],
        { returnDocument: "after", session, updatePipeline: true },
      ).lean();
      if (!counter) throw new Error("The receipt counter is missing. Run the migrations.");
      if (content.slipPhotoId) {
        // From now on the photo belongs to a receipt, so it is kept.
        const kept = await db.SlipPhoto.updateOne({ _id: content.slipPhotoId }, { $unset: { expiresAt: 1 } }, { session });
        if (!kept.matchedCount) throw photoGone();
      }
      const [created] = await db.Receipt.create(
        [
          {
            ...resolved,
            sequence: counter.seq,
            status: "ISSUED",
            letterhead,
            idempotencyKey,
            requestHash,
            createdBy: admin.id,
            ...(content.userId && { linkedAt: new Date(), linkedBy: admin.id }),
          },
        ],
        { session },
      );
      if (!created) throw new Error("Receipt was not created");
      return created.toObject();
    });
    return { receipt, created: true };
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const receipt = await earlier();
    if (receipt) return { receipt, created: false };
    throw conflict("This receipt has already been reissued.");
  }
}

export const toListItem = (receipt: Receipt): ReceiptListItem => ({
  id: String(receipt._id),
  number: formatReceiptNumber(receipt.sequence),
  status: receipt.status,
  date: receipt.date,
  receivedFrom: receipt.receivedFrom,
  amountPaise: receipt.amountPaise,
  paymentMethod: receipt.paymentMethod,
  linked: receipt.userId !== null,
});

const toOwnerDto = (receipt: Receipt): ReceiptDto => ({
  id: String(receipt._id),
  number: formatReceiptNumber(receipt.sequence),
  status: receipt.status,
  date: receipt.date,
  title: receipt.title,
  receivedFrom: receipt.receivedFrom,
  relation: receipt.relation,
  relativeName: receipt.relativeName,
  place: receipt.place,
  amountPaise: receipt.amountPaise,
  amountInWords: receipt.amountInWords,
  paymentMethod: receipt.paymentMethod,
  referenceNumber: receipt.referenceNumber,
  note: receipt.note,
  organisationName: receipt.letterhead.name,
  issuedAt: receipt.createdAt.toISOString(),
  cancelledAt: receipt.cancelledAt?.toISOString() ?? null,
});

export async function toReceiptDto(viewer: SignedInUser, receipt: Receipt): Promise<ReceiptDto> {
  if (viewer.role !== "ADMIN") return toOwnerDto(receipt);
  const db = database();
  const [people, replaces, replacedBy] = await Promise.all([
    db.User.find({ _id: { $in: [receipt.userId, receipt.createdBy, receipt.cancelledBy].filter((id) => id !== null) } }).lean(),
    receipt.replacesReceiptId ? db.Receipt.findById(receipt.replacesReceiptId).lean() : null,
    db.Receipt.findOne({ replacesReceiptId: receipt._id }).lean(),
  ]);
  const person = (id: unknown) => people.find((user) => id !== null && String(user._id) === String(id));
  const reference = (other: Receipt | null) =>
    other && { id: String(other._id), number: formatReceiptNumber(other.sequence) };
  const owner = person(receipt.userId);
  return {
    ...toOwnerDto(receipt),
    admin: {
      linkedUser: owner ? { id: String(owner._id), name: owner.name, phone: owner.phone } : null,
      recipientPhone: receipt.recipientPhone,
      paymentReceivedBy: receipt.paymentReceivedBy ?? null,
      slipPhotoId: slipPhotoId(receipt.slipPhotoId),
      issuedBy: person(receipt.createdBy)?.name ?? "",
      pastRecord: receipt.pastRecord ?? false,
      cancelReason: receipt.cancelReason,
      cancelledBy: person(receipt.cancelledBy)?.name ?? null,
      replaces: reference(replaces),
      replacedBy: reference(replacedBy),
    },
  };
}
