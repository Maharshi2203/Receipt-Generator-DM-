import { Schema, type Types } from "mongoose";
import {
  IMAGE_KINDS,
  PAYMENT_METHOD_KEYS,
  RECEIPT_STATUSES,
  RELATION_KEYS,
  TITLE_KEYS,
  type ImageKind,
  type PaymentMethod,
  type ReceiptStatus,
  type Relation,
  type Title,
} from "@receipt/shared";

/** What the organisation prints on its receipts. Each receipt keeps its own copy. */
export interface Letterhead {
  invocation: string;
  name: string;
  contactNumbers: string;
  purposeLine: string;
  leftEmblemId: Types.ObjectId | null;
  rightEmblemId: Types.ObjectId | null;
  signatureId: Types.ObjectId | null;
}

export interface Settings extends Letterhead {
  _id: "settings";
}

/** Images are only ever added, so receipts that point at an old one keep it. */
export interface Asset {
  _id: Types.ObjectId;
  kind: ImageKind;
  mimeType: string;
  data: Buffer;
}

/** A photo of the payment slip, which only admins see. */
export interface SlipPhoto {
  _id: Types.ObjectId;
  mimeType: string;
  data: Buffer;
  createdBy: Types.ObjectId;
  /** Removed once a receipt uses the photo. Until then MongoDB deletes it at this time. */
  expiresAt?: Date;
}

export interface Counter {
  _id: string;
  seq: number;
}

export interface Receipt {
  _id: Types.ObjectId;
  sequence: number;
  status: ReceiptStatus;
  /** Calendar date in India, YYYY-MM-DD. */
  date: string;
  userId: Types.ObjectId | null;
  recipientPhone: string | null;
  title: Title | null;
  receivedFrom: string;
  relation: Relation | null;
  relativeName: string | null;
  place: string | null;
  amountPaise: number;
  amountInWords: string;
  paymentMethod: PaymentMethod;
  referenceNumber: string | null;
  /** Missing on receipts issued before this was added. */
  paymentReceivedBy?: string | null;
  slipPhotoId?: Types.ObjectId | null;
  note: string | null;
  /** True when it was written before the app was used and added from the old records. */
  pastRecord?: boolean;
  letterhead: Letterhead;
  replacesReceiptId: Types.ObjectId | null;
  idempotencyKey: string;
  requestHash: string;
  createdBy: Types.ObjectId;
  linkedAt: Date | null;
  linkedBy: Types.ObjectId | null;
  cancelReason: string | null;
  cancelledAt: Date | null;
  cancelledBy: Types.ObjectId | null;
  createdAt: Date;
}

const id = { type: Schema.Types.ObjectId, default: null };
const text = { type: String, default: "" };
const fixed = { required: true, immutable: true } as const;
const fixedOptional = { type: String, default: null, immutable: true } as const;

const letterheadFields = {
  invocation: text,
  name: { type: String, required: true },
  contactNumbers: text,
  purposeLine: text,
  leftEmblemId: id,
  rightEmblemId: id,
  signatureId: id,
};

export const settingsSchema = new Schema<Settings>(
  { _id: { type: String, required: true }, ...letterheadFields },
  { timestamps: true },
);

export const assetSchema = new Schema<Asset>(
  {
    kind: { type: String, enum: IMAGE_KINDS, ...fixed },
    mimeType: { type: String, ...fixed },
    data: { type: Buffer, ...fixed },
  },
  { timestamps: true },
);

export const slipPhotoSchema = new Schema<SlipPhoto>(
  {
    mimeType: { type: String, ...fixed },
    data: { type: Buffer, ...fixed },
    createdBy: { type: Schema.Types.ObjectId, ...fixed },
    expiresAt: { type: Date },
  },
  { timestamps: true },
);

export const counterSchema = new Schema<Counter>({ _id: { type: String, required: true }, seq: { type: Number, required: true } });

export const receiptSchema = new Schema<Receipt>(
  {
    sequence: { type: Number, ...fixed },
    status: { type: String, enum: RECEIPT_STATUSES, required: true },
    date: { type: String, ...fixed },
    userId: id,
    recipientPhone: fixedOptional,
    title: { type: String, enum: [...TITLE_KEYS, null], default: null, immutable: true },
    receivedFrom: { type: String, ...fixed },
    relation: { ...fixedOptional, enum: [...RELATION_KEYS, null] },
    relativeName: fixedOptional,
    place: fixedOptional,
    amountPaise: { type: Number, ...fixed, validate: Number.isSafeInteger },
    amountInWords: { type: String, ...fixed },
    paymentMethod: { type: String, enum: PAYMENT_METHOD_KEYS, ...fixed },
    referenceNumber: fixedOptional,
    paymentReceivedBy: fixedOptional,
    slipPhotoId: { ...id, immutable: true },
    note: fixedOptional,
    pastRecord: { type: Boolean, immutable: true },
    letterhead: { type: new Schema<Letterhead>(letterheadFields, { _id: false }), ...fixed },
    replacesReceiptId: { ...id, immutable: true },
    idempotencyKey: { type: String, ...fixed },
    requestHash: { type: String, ...fixed },
    createdBy: { type: Schema.Types.ObjectId, ...fixed },
    linkedAt: { type: Date, default: null },
    linkedBy: id,
    cancelReason: { type: String, default: null },
    cancelledAt: { type: Date, default: null },
    cancelledBy: id,
  },
  { timestamps: true },
);
