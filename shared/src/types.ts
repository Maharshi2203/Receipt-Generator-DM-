import type { Role, UserStatus } from "./constants";
import type { ImageKind, PaymentMethod, ReceiptStatus, Relation, Title } from "./receipt";

export interface Session {
  /** Empty until an admin fills in Settings. */
  organisationName: string;
  user: { id: string; name: string; username: string; phone: string; role: Role };
}

/** What a person gave at sign-up for their receipts. Null on accounts made another way. */
export interface ReceiptProfile {
  title: Title | null;
  relation: Relation | null;
  relativeName: string | null;
  city: string | null;
}

export interface UserDto extends ReceiptProfile {
  id: string;
  name: string;
  username: string;
  phone: string;
  role: Role;
  status: UserStatus;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ActivationLink {
  url: string;
  expiresAt: string;
}

export interface UserWithLink {
  user: UserDto;
  activation: ActivationLink;
}

export interface ActivationInfo {
  name: string;
  username: string;
}

export interface SettingsDto {
  invocation: string;
  name: string;
  contactNumbers: string;
  purposeLine: string;
  images: Record<ImageKind, boolean>;
  /** What must still be added before receipts can be issued. Empty when ready. */
  missing: string[];
}

export interface ReceiptDto {
  id: string;
  number: string;
  status: ReceiptStatus;
  date: string;
  /** Null on some receipts from before the app, such as anonymous gifts. */
  title: Title | null;
  receivedFrom: string;
  relation: Relation | null;
  relativeName: string | null;
  place: string | null;
  amountPaise: number;
  amountInWords: string;
  paymentMethod: PaymentMethod;
  referenceNumber: string | null;
  note: string | null;
  organisationName: string;
  issuedAt: string;
  cancelledAt: string | null;
  /** Details only admins receive. */
  admin?: {
    linkedUser: { id: string; name: string; phone: string } | null;
    recipientPhone: string | null;
    paymentReceivedBy: string | null;
    slipPhotoId: string | null;
    issuedBy: string;
    /** Written before the app was used and added from the old records. */
    pastRecord: boolean;
    cancelReason: string | null;
    cancelledBy: string | null;
    replaces: { id: string; number: string } | null;
    replacedBy: { id: string; number: string } | null;
  };
}

/** Someone on the organisation's member list, which is separate from accounts. */
export interface MemberDto {
  id: string;
  name: string;
  /** Null when the list does not say. */
  title: Title | null;
  city: string | null;
}

export interface ReceiptListItem {
  id: string;
  number: string;
  status: ReceiptStatus;
  date: string;
  receivedFrom: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  linked: boolean;
}

/** The total covers every receipt that matches, on all pages, except cancelled ones. */
export interface ReceiptListPage extends Page<ReceiptListItem> {
  issuedPaise: number;
}

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}