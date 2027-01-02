import express, { Router, type Request } from "express";
import type { QueryFilter } from "mongoose";
import {
  MAX_IMAGE_BYTES,
  NO_CITY,
  cancelReceiptSchema,
  cityReportSchema,
  createReceiptSchema,
  linkReceiptSchema,
  listReceiptsSchema,
  myReceiptsSchema,
  receiptFileName,
  receiptContentSchema,
  type Page,
  type ReceiptListItem,
  type ReceiptListPage,
  type ReceiptStatus,
  type Receiver,
} from "@receipt/shared";
import { database } from "../../db/models";
import type { Receipt } from "../../db/receiptModels";
import { AppError, conflict, notFound } from "../../lib/errors";
import { escapeRegex, idParam, parse } from "../../lib/http";
import { authenticate, currentUser, requireAdmin } from "../../middleware/authenticate";
import { consume } from "../../middleware/rateLimit";
import { MIME_TYPES, renderFile } from "../../render/files";
import { renderCityReport } from "../../render/cityReport";
import { renderReceipt, sendReceiptHtml } from "../../render/receipt";
import { loadLetterhead } from "../settings/service";
import { saveSlipPhoto } from "./slipPhoto";
import { issueReceipt, previewContent, toListItem, toPrintable, toReceiptDto } from "./service";

/** Admins can open any receipt. Users only their own, and anything else looks like it does not exist. */
export async function readableReceipt(req: Request): Promise<Receipt> {
  const db = database();
  const user = currentUser(req);
  const _id = idParam(req.params.id);
  const receipt = await db.Receipt.findOne(user.role === "ADMIN" ? { _id } : { _id, userId: user.id }).lean();
  if (!receipt) throw notFound();
  return receipt;
}

export const receiptRoutes = Router();
receiptRoutes.use(authenticate);

/** The same place can be stored in two spellings that look identical, so places are compared in one form. */
const samePlace = (text: string) => text.trim().normalize("NFC");

interface Filters {
  search?: string | undefined;
  status?: ReceiptStatus | undefined;
  city?: string | undefined;
  receivedBy?: Receiver | undefined;
}

async function listFilter({ search, status, city, receivedBy }: Filters) {
  const filter: QueryFilter<Receipt> = { ...(status && { status }) };
  if (city === NO_CITY) filter.place = null;
  else if (city) {
    const places = await database().Receipt.distinct("place");
    filter.place = { $in: places.filter((place) => place !== null && samePlace(place) === samePlace(city)) };
  }
  // Some old records have a remark in brackets after the name.
  if (receivedBy) filter.paymentReceivedBy = { $regex: `^${escapeRegex(receivedBy)}( \\(|$)` };
  if (search) {
    const number = /^#?0*(\d{1,9})$/.exec(search)?.[1];
    if (search.startsWith("#") && number) {
      filter.sequence = Number(number);
    } else {
      const text = { $regex: escapeRegex(search), $options: "i" };
      filter.$or = [
        { receivedFrom: text },
        { relativeName: text },
        { place: text },
        { referenceNumber: text },
        ...(number ? [{ sequence: Number(number) }] : []),
      ];
    }
  }
  return filter;
}

async function issuedPaise(filter: QueryFilter<Receipt>): Promise<number> {
  const [sum] = await database().Receipt.aggregate<{ paise: number }>([
    { $match: { $and: [filter, { status: "ISSUED" }] } },
    { $group: { _id: null, paise: { $sum: "$amountPaise" } } },
  ]);
  return sum?.paise ?? 0;
}

receiptRoutes.get("/", requireAdmin, async (req, res) => {
  const db = database();
  const { page, pageSize, ...filters } = parse(listReceiptsSchema, req.query);
  const filter = await listFilter(filters);
  const [receipts, total, paise] = await Promise.all([
    db.Receipt.find(filter)
      .sort({ sequence: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    db.Receipt.countDocuments(filter),
    issuedPaise(filter),
  ]);
  const body: ReceiptListPage = { items: receipts.map(toListItem), total, page, pageSize, issuedPaise: paise };
  res.json(body);
});

/** Every city in the member list, and every place already on a receipt. */
receiptRoutes.get("/cities", requireAdmin, async (_req, res) => {
  const db = database();
  const [places, cities] = await Promise.all([db.Receipt.distinct("place"), db.Member.distinct("city")]);
  const names = new Set([...places, ...cities].flatMap((name) => (name?.trim() ? [samePlace(name)] : [])));
  res.json([...names].sort(new Intl.Collator("hi").compare));
});

/** About 3.5 MB as a PDF. Vercel refuses files above 4.5 MB. */
const MOST_ROWS = 1500;

receiptRoutes.get("/city-report/pdf", requireAdmin, async (req, res) => {
  const db = database();
  const filters = parse(cityReportSchema, req.query);
  const filter = await listFilter(filters);
  const [receipts, paise, letterhead] = await Promise.all([
    db.Receipt.find(filter).sort({ sequence: -1 }).limit(MOST_ROWS + 1).lean(),
    issuedPaise(filter),
    loadLetterhead(db),
  ]);
  if (receipts.length > MOST_ROWS) {
    throw new AppError(400, "TOO_MANY", `This table has more than ${MOST_ROWS} receipts. Search or choose a status to make it shorter.`);
  }
  const page = renderCityReport({ ...filters, organisationName: letterhead.name, receipts, issuedPaise: paise });
  res.attachment("receipts.pdf").type(MIME_TYPES.pdf).send(await renderFile(page, "pdf"));
});

/** The signed-in person's own receipts. The account comes from the session, never from the request. */
receiptRoutes.get("/mine", async (req, res) => {
  const db = database();
  const { page, pageSize } = parse(myReceiptsSchema, req.query);
  const filter: QueryFilter<Receipt> = { userId: currentUser(req).id };
  const [receipts, total] = await Promise.all([
    db.Receipt.find(filter)
      .sort({ sequence: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    db.Receipt.countDocuments(filter),
  ]);
  const body: Page<ReceiptListItem> = { items: receipts.map(toListItem), total, page, pageSize };
  res.json(body);
});

receiptRoutes.post(
  "/slip-photos",
  requireAdmin,
  express.raw({ type: ["image/png", "image/jpeg", "image/webp"], limit: MAX_IMAGE_BYTES }),
  async (req, res) => {
    res.status(201).json({ id: await saveSlipPhoto(req.body, currentUser(req).id) });
  },
);

receiptRoutes.get("/slip-photos/:id", requireAdmin, async (req, res) => {
  const photo = await database().SlipPhoto.findById(idParam(req.params.id));
  if (!photo) throw notFound();
  res.type(photo.mimeType).send(photo.data);
});

receiptRoutes.post("/preview", requireAdmin, async (req, res) => {
  const content = parse(receiptContentSchema, req.body);
  sendReceiptHtml(res, await renderReceipt(database(), await previewContent(content)));
});

receiptRoutes.post("/", requireAdmin, async (req, res) => {
  const admin = currentUser(req);
  const { receipt, created } = await issueReceipt(admin, parse(createReceiptSchema, req.body));
  res.status(created ? 201 : 200).json(await toReceiptDto(admin, receipt));
});

receiptRoutes.get("/:id", async (req, res) => {
  res.json(await toReceiptDto(currentUser(req), await readableReceipt(req)));
});

receiptRoutes.get("/:id/html", async (req, res) => {
  const receipt = await readableReceipt(req);
  sendReceiptHtml(res, await renderReceipt(database(), toPrintable(receipt)));
});

for (const format of ["png", "pdf"] as const) {
  receiptRoutes.get(`/:id/${format}`, async (req, res) => {
    const user = currentUser(req);
    const receipt = await readableReceipt(req);
    // Drawing a file is slow, so one account cannot keep the server busy.
    if (user.role !== "ADMIN") await consume([{ key: `files:${user.id}`, max: 120 }]);
    const printable = toPrintable(receipt);
    const file = await renderFile(await renderReceipt(database(), printable), format);
    res.attachment(receiptFileName(printable, format)).type(MIME_TYPES[format]).send(file);
  });
}

receiptRoutes.post("/:id/cancel", requireAdmin, async (req, res) => {
  const db = database();
  const admin = currentUser(req);
  const _id = idParam(req.params.id);
  const { reason } = parse(cancelReceiptSchema, req.body);
  const receipt = await db.Receipt.findOneAndUpdate(
    { _id, status: "ISSUED" },
    { $set: { status: "CANCELLED", cancelReason: reason, cancelledAt: new Date(), cancelledBy: admin.id } },
    { returnDocument: "after" },
  ).lean();
  if (!receipt) {
    if (!(await db.Receipt.exists({ _id }))) throw notFound();
    throw conflict("This receipt is already cancelled.");
  }
  res.json(await toReceiptDto(admin, receipt));
});

receiptRoutes.post("/:id/link", requireAdmin, async (req, res) => {
  const db = database();
  const admin = currentUser(req);
  const _id = idParam(req.params.id);
  const { userId } = parse(linkReceiptSchema, req.body);
  if (!(await db.User.exists({ _id: userId }))) {
    throw new AppError(400, "VALIDATION", "Choose a person from the list.", { userId: "Choose a person" });
  }
  const receipt = await db.Receipt.findOneAndUpdate(
    { _id, userId: null },
    { $set: { userId, linkedAt: new Date(), linkedBy: admin.id } },
    { returnDocument: "after" },
  ).lean();
  if (!receipt) {
    if (!(await db.Receipt.exists({ _id }))) throw notFound();
    throw conflict("This receipt is already linked to an account.");
  }
  res.json(await toReceiptDto(admin, receipt));
});
