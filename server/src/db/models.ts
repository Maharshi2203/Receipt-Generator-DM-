import { Schema, type ClientSession, type Connection, type Model, type Types } from "mongoose";
import {
  RELATION_KEYS,
  ROLES,
  TITLE_KEYS,
  USER_STATUSES,
  type ReceiptProfile,
  type Role,
  type Title,
  type UserStatus,
} from "@receipt/shared";
import { getConnection } from "./connection";
import {
  assetSchema,
  counterSchema,
  receiptSchema,
  settingsSchema,
  slipPhotoSchema,
  type Asset,
  type Counter,
  type Receipt,
  type Settings,
  type SlipPhoto,
} from "./receiptModels";

export interface User extends ReceiptProfile {
  _id: Types.ObjectId;
  name: string;
  username: string;
  phone: string;
  role: Role;
  status: UserStatus;
  passwordHash: string | null;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Someone on the organisation's member list. It only fills in the receipt form, and gives no access. */
export interface Member {
  _id: Types.ObjectId;
  name: string;
  title: Title | null;
  city: string | null;
}

export interface ActivationToken {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdBy: Types.ObjectId;
}

export interface RefreshToken {
  _id: Types.ObjectId;
  tokenHash: string;
  familyId: string;
  userId: Types.ObjectId;
  tokenVersion: number;
  usedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}

const userSchema = new Schema<User>(
  {
    name: { type: String, required: true },
    username: { type: String, required: true },
    phone: { type: String, required: true },
    role: { type: String, enum: ROLES, required: true },
    status: { type: String, enum: USER_STATUSES, required: true },
    passwordHash: { type: String, default: null, select: false },
    tokenVersion: { type: Number, default: 0 },
    title: { type: String, enum: [...TITLE_KEYS, null], default: null },
    relation: { type: String, enum: [...RELATION_KEYS, null], default: null },
    relativeName: { type: String, default: null },
    city: { type: String, default: null },
  },
  { timestamps: true },
);

const memberSchema = new Schema<Member>({
  name: { type: String, required: true },
  title: { type: String, enum: [...TITLE_KEYS, null], default: null },
  city: { type: String, default: null },
});

const activationTokenSchema = new Schema<ActivationToken>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);

const refreshTokenSchema = new Schema<RefreshToken>(
  {
    tokenHash: { type: String, required: true },
    familyId: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    tokenVersion: { type: Number, required: true },
    usedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

export interface Db {
  User: Model<User>;
  ActivationToken: Model<ActivationToken>;
  RefreshToken: Model<RefreshToken>;
  Member: Model<Member>;
  Settings: Model<Settings>;
  Asset: Model<Asset>;
  SlipPhoto: Model<SlipPhoto>;
  Counter: Model<Counter>;
  Receipt: Model<Receipt>;
  transaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T>;
}

const cache = new WeakMap<Connection, Db>();

export function database(): Db {
  const connection = getConnection();
  let db = cache.get(connection);
  if (!db) {
    db = {
      User: connection.model<User>("User", userSchema, "users"),
      ActivationToken: connection.model<ActivationToken>("ActivationToken", activationTokenSchema, "activationTokens"),
      RefreshToken: connection.model<RefreshToken>("RefreshToken", refreshTokenSchema, "refreshTokens"),
      Member: connection.model<Member>("Member", memberSchema, "members"),
      Settings: connection.model<Settings>("Settings", settingsSchema, "settings"),
      Asset: connection.model<Asset>("Asset", assetSchema, "assets"),
      SlipPhoto: connection.model<SlipPhoto>("SlipPhoto", slipPhotoSchema, "slipPhotos"),
      Counter: connection.model<Counter>("Counter", counterSchema, "counters"),
      Receipt: connection.model<Receipt>("Receipt", receiptSchema, "receipts"),
      transaction: (work) => connection.transaction(work) as ReturnType<typeof work>,
    };
    cache.set(connection, db);
  }
  return db;
}
