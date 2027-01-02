import sharp from "sharp";
import type { ImageKind } from "@receipt/shared";
import { AppError } from "../../lib/errors";

const EMBLEM_SIZE = 480;

const unreadable = () =>
  new AppError(400, "BAD_IMAGE", "This file could not be read. Select a PNG, JPEG or WebP image.", {
    file: "Select a PNG, JPEG or WebP image",
  });

/**
 * Turns the paper behind a photographed signature transparent and keeps the ink.
 * Each pixel's opacity comes from how much darker it is than the paper.
 */
async function extractInk(input: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(input, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 900, height: 450, fit: "inside", withoutEnlargement: true })
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const light = (i: number) => 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;

  const levels: number[] = [];
  let hasTransparency = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 250) hasTransparency = true;
    levels.push(light(i));
  }
  if (!hasTransparency) {
    levels.sort((a, b) => a - b);
    // Most of the picture is paper. The very darkest pixels are ink.
    const paper = levels[Math.floor(levels.length * 0.5)]!;
    const ink = levels[Math.floor(levels.length * 0.005)]!;
    if (paper - ink < 40) {
      throw new AppError(400, "BAD_IMAGE", "No signature could be found. Use dark ink on plain white paper.", {
        file: "Use dark ink on plain white paper",
      });
    }
    // Ignore the lightest part of the range, which is paper grain and shadow.
    const start = paper - (paper - ink) * 0.2;
    const full = paper - (paper - ink) * 0.7;
    for (let i = 0; i < data.length; i += 4) {
      const opacity = (start - light(i)) / (start - full);
      data[i + 3] = Math.round(Math.min(1, Math.max(0, opacity)) * 255);
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 10 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Re-encodes every upload, which also removes metadata and anything hidden in the file. */
export async function prepareImage(kind: ImageKind, input: unknown): Promise<{ data: Buffer; mimeType: string }> {
  if (!Buffer.isBuffer(input) || input.length === 0) throw unreadable();
  try {
    const { format } = await sharp(input).metadata();
    if (!["png", "jpeg", "webp"].includes(format ?? "")) throw unreadable();
    if (kind === "signature") return { data: await extractInk(input), mimeType: "image/png" };
    const data = await sharp(input, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(EMBLEM_SIZE, EMBLEM_SIZE, { fit: "cover" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 88 })
      .toBuffer();
    return { data, mimeType: "image/jpeg" };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw unreadable();
  }
}
