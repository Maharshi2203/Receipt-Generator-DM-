import { Router, type Request } from "express";
import type { QueryFilter } from "mongoose";
import {
  cancelReceiptSchema,
  createReceiptSchema,
  linkReceiptSchema,
  listReceiptsSchema,
  myReceiptsSchema,
  receiptFileName,
  receiptContentSchema,
  type Page,
  type ReceiptListItem,
} from "@receipt/shared";
import { database } from "../../db/models";
import type { Receipt } from "../../db/receiptModels";
import { AppError, conflict, notFound } from "../../lib/errors";
import { escapeRegex, idParam, parse } from "../../lib/http";
import { authenticate, currentUser, requireAdmin } from "../../middleware/authenticate";
import { consume } from "../../middleware/rateLimit";
import { MIME_TYPES, renderFile } from "../../render/files";
import { renderReceipt, sendReceiptHtml } from "../../render/receipt";
import { issueReceipt, previewContent, toAdminListItem, toListItem, toPrintable, toReceiptDto } from "./service";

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

receiptRoutes.get("/", requireAdmin, async (req, res) => {
  const db = database();
  const { search, status, paymentMethod, linked, from, to, page, pageSize } = parse(listReceiptsSchema, req.query);
  const filter: QueryFilter<Receipt> = {
    ...(status && { status }),
    ...(paymentMethod && { paymentMethod }),
    ...(linked && { userId: linked === "yes" ? { $ne: null } : null }),
    ...((from || to) && { date: { ...(from && { $gte: from }), ...(to && { $lte: to }) } }),
  };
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
        { paymentReceivedBy: text },
        ...(number ? [{ sequence: Number(number) }] : []),
      ];
    }
  }
  const [receipts, total] = await Promise.all([
    db.Receipt.find(filter)
      .sort({ sequence: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    db.Receipt.countDocuments(filter),
  ]);
  const body: Page<ReceiptListItem> = { items: receipts.map(toAdminListItem), total, page, pageSize };
  res.json(body);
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
