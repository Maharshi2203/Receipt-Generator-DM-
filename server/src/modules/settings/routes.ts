import express, { Router } from "express";
import { IMAGE_KINDS, MAX_IMAGE_BYTES, amountInWords, settingsSchema, todayInIndia, type ImageKind } from "@receipt/shared";
import type { Letterhead } from "../../db/receiptModels";
import { database, type Db } from "../../db/models";
import { notFound } from "../../lib/errors";
import { parse } from "../../lib/http";
import { authenticate, requireAdmin } from "../../middleware/authenticate";
import { renderReceipt, sendReceiptHtml } from "../../render/receipt";
import { prepareImage } from "./images";
import { loadLetterhead, toSettingsDto } from "./service";

const FIELDS = {
  "left-emblem": "leftEmblemId",
  "right-emblem": "rightEmblemId",
  signature: "signatureId",
} as const satisfies Record<ImageKind, keyof Letterhead>;

function imageKind(value: unknown): ImageKind {
  const kind = IMAGE_KINDS.find((known) => known === value);
  if (!kind) throw notFound();
  return kind;
}

async function save(db: Db, change: Partial<Letterhead>) {
  const { name, invocation } = await loadLetterhead(db);
  const defaults = Object.fromEntries(Object.entries({ name, invocation }).filter(([key]) => !(key in change)));
  await db.Settings.updateOne({ _id: "settings" }, { $set: change, $setOnInsert: defaults }, { upsert: true });
  return toSettingsDto(await loadLetterhead(db));
}

export const settingsRoutes = Router();
settingsRoutes.use(authenticate, requireAdmin);

settingsRoutes.get("/", async (_req, res) => {
  const db = database();
  res.json(toSettingsDto(await loadLetterhead(db)));
});

settingsRoutes.put("/", async (req, res) => {
  const db = database();
  res.json(await save(db, parse(settingsSchema, req.body)));
});

settingsRoutes.put(
  "/images/:kind",
  express.raw({ type: ["image/png", "image/jpeg", "image/webp"], limit: MAX_IMAGE_BYTES }),
  async (req, res) => {
    const db = database();
    const kind = imageKind(req.params.kind);
    const asset = await db.Asset.create({ kind, ...(await prepareImage(kind, req.body)) });
    res.json(await save(db, { [FIELDS[kind]]: asset._id }));
  },
);

settingsRoutes.delete("/images/:kind", async (req, res) => {
  const db = database();
  res.json(await save(db, { [FIELDS[imageKind(req.params.kind)]]: null }));
});

/** A sample receipt with the saved settings, so the admin can check them before issuing. */
settingsRoutes.get("/preview", async (_req, res) => {
  const db = database();
  const amountPaise = 1_100_00;
  const html = await renderReceipt(db, {
    number: "#0000",
    status: "ISSUED",
    date: todayInIndia(),
    title: "SHRIMAN",
    receivedFrom: "नमूना नाम",
    relation: "SON",
    relativeName: "नमूना नाम",
    place: "नमूना स्थान",
    amountPaise,
    amountInWords: amountInWords(amountPaise),
    paymentMethod: "CASH",
    referenceNumber: null,
    paymentReceivedBy: null,
    note: null,
    letterhead: await loadLetterhead(db),
  });
  sendReceiptHtml(res, html);
});
