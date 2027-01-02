/** Choices printed on the receipt, with the label used there and the label used in the app. */
export const TITLES = {
  SHRIMAN: { hindi: "श्रीमान्", english: "Shriman (Mr)" },
  SHRIMATI: { hindi: "श्रीमती", english: "Shrimati (Mrs)" },
  KUMARI: { hindi: "कुमारी", english: "Kumari (Miss)" },
} as const;
export type Title = keyof typeof TITLES;
export const TITLE_KEYS = Object.keys(TITLES) as [Title, ...Title[]];

export const RELATIONS = {
  SON: { hindi: "आत्मज", english: "Son of" },
  DAUGHTER: { hindi: "आत्मजा", english: "Daughter of" },
  WIFE: { hindi: "पत्नी", english: "Wife of" },
} as const;
export type Relation = keyof typeof RELATIONS;
export const RELATION_KEYS = Object.keys(RELATIONS) as [Relation, ...Relation[]];

export const PAYMENT_METHODS = {
  CASH: { hindi: "नकद", english: "Cash" },
  UPI: { hindi: "यूपीआई", english: "UPI" },
  CARD: { hindi: "कार्ड", english: "Card" },
  BANK_TRANSFER: { hindi: "बैंक ट्रांसफर", english: "Bank transfer" },
  CHEQUE: { hindi: "चेक", english: "Cheque" },
  /** Only on receipts from before the app, whose records do not say which kind of online payment it was. */
  ONLINE: { hindi: "ऑनलाइन", english: "Online" },
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;
export const PAYMENT_METHOD_KEYS = Object.keys(PAYMENT_METHODS) as [PaymentMethod, ...PaymentMethod[]];

export const RECEIPT_STATUSES = ["ISSUED", "CANCELLED"] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

export const IMAGE_KINDS = ["left-emblem", "right-emblem", "signature"] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];
/** Printed beside the amount on every receipt that has no note of its own. */
export const DEFAULT_NOTE = "सहयोग राशि";

/** The people who collect payments. Some old records have a remark in brackets after the name. */
export const RECEIVERS = ["कौशिकभाई", "प्रशांतभाई", "दीपकभाई"] as const;
export type Receiver = (typeof RECEIVERS)[number];
export const findReceiver = (text: string | null | undefined) =>
  RECEIVERS.find((name) => text === name || text?.startsWith(`${name} (`));

/** Stands for receipts without a place in the city filter. */
export const NO_CITY = "-";

/** Vercel refuses anything above 4.5 MB. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/** The receipt page: A5 landscape at 96 pixels per inch. */
export const RECEIPT_WIDTH = 794;
export const RECEIPT_HEIGHT = 559;

export const formatReceiptNumber = (sequence: number) => `#${String(sequence).padStart(4, "0")}`;

/** Receipt-0001.pdf, or Receipt-0001-cancelled.pdf so the two are never confused. */
export const receiptFileName = (receipt: { number: string; status: ReceiptStatus }, format: string) =>
  `Receipt-${receipt.number.replace(/\D/g, "")}${receipt.status === "CANCELLED" ? "-cancelled" : ""}.${format}`;

/** Today's calendar date in India as YYYY-MM-DD, wherever the code runs. */
export const todayInIndia = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** 2026-10-21 to 21.10.2026, as written on the printed receipt. */
export const formatReceiptDate = (date: string) => date.split("-").reverse().join(".");
