import sharp from "sharp";
import type { Types } from "mongoose";
import { database } from "../../db/models";
import { AppError } from "../../lib/errors";

/** Large enough to read a bank slip, and small enough for thousands of them to fit in the database. */
const LONGEST_SIDE = 1400;
const KEEP_UNUSED_MS = 24 * 60 * 60 * 1000;

const unreadable = () => new AppError(400, "BAD_IMAGE", "The photo could not be read. Please take it again.");

/** Redrawing the photo also removes the place and device details phones store in it. */
async function prepare(input: unknown): Promise<Buffer> {
  if (!Buffer.isBuffer(input) || input.length === 0) throw unreadable();
  try {
    const { format } = await sharp(input).metadata();
    if (!["png", "jpeg", "webp"].includes(format ?? "")) throw unreadable();
    return await sharp(input, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: LONGEST_SIDE, height: LONGEST_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .webp({ quality: 72 })
      .toBuffer();
  } catch {
    throw unreadable();
  }
}

/** Saved before the receipt is issued. A photo that no receipt uses is deleted after a day. */
export async function saveSlipPhoto(input: unknown, createdBy: string): Promise<string> {
  const photo = await database().SlipPhoto.create({
    data: await prepare(input),
    mimeType: "image/webp",
    createdBy,
    expiresAt: new Date(Date.now() + KEEP_UNUSED_MS),
  });
  return String(photo._id);
}

export const photoGone = () =>
  new AppError(400, "VALIDATION", "The slip photo is no longer available. Please take it again.", { slipPhotoId: "Take the photo again" });

export const slipPhotoId = (id: Types.ObjectId | null | undefined) => (id ? String(id) : null);
