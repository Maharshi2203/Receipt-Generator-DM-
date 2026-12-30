import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import puppeteer from "puppeteer";
import sharp from "sharp";
import { afterAll, beforeAll, expect, it } from "vitest";
import { RECEIPT_HEIGHT, RECEIPT_WIDTH } from "@receipt/shared";
import { closeBrowser, renderFile } from "../src/render/files";
import { member, organisation, type Browser } from "./helpers";
import { issue, setUpReceipts, upload } from "./receiptHelpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeAll(async () => {
  org = await organisation();
  await setUpReceipts(org.admin);
  const emblem = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#2a7f4f" } }).png().toBuffer();
  await upload(org.admin, "left-emblem", emblem, "image/png").expect(200);
  await upload(org.admin, "right-emblem", emblem, "image/png").expect(200);
});
afterAll(closeBrowser);

const file = async (client: Browser, id: string, format: "png" | "pdf") => {
  const res = await client.get(`/receipts/${id}/${format}`).buffer(true).responseType("blob").expect(200);
  return { body: res.body as Buffer, headers: res.headers };
};

/** What the app shows on screen: the receipt page inside a sandboxed frame. */
async function previewImage(html: string): Promise<Buffer> {
  const browser = await puppeteer.launch({ pipe: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: RECEIPT_WIDTH, height: RECEIPT_HEIGHT, deviceScaleFactor: 2 });
    const srcdoc = html.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
    await page.setContent(
      `<!DOCTYPE html><style>*{margin:0}iframe{border:0;display:block}</style><iframe sandbox="" width="${RECEIPT_WIDTH}" height="${RECEIPT_HEIGHT}" srcdoc="${srcdoc}"></iframe>`,
    );
    return Buffer.from(await page.screenshot({ type: "png" }));
  } finally {
    await browser.close();
  }
}

async function openPdf(data: Buffer) {
  const pdf = await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise;
  const page = await pdf.getPage(1);
  const scale = (RECEIPT_WIDTH * 2) / page.getViewport({ scale: 1 }).width;
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(RECEIPT_WIDTH * 2, RECEIPT_HEIGHT * 2);
  await page.render({ canvas: canvas as never, canvasContext: canvas.getContext("2d") as never, viewport }).promise;
  return { pages: pdf.numPages, view: page.view, image: canvas.toBuffer("image/png") };
}

/** The largest difference (0 to 255) between matching small areas, so a missing word cannot hide in an average. */
async function worstDifference(a: Buffer, b: Buffer): Promise<number> {
  const small = (image: Buffer) =>
    sharp(image).flatten({ background: "#fff" }).toColourspace("srgb").resize(99, 70, { fit: "fill", kernel: "cubic" }).raw().toBuffer();
  const [x, y] = await Promise.all([small(a), small(b)]);
  expect(x.length).toBe(y.length);
  return x.reduce((worst, value, i) => Math.max(worst, Math.abs(value - y[i]!)), 0);
}

it("the PNG and PDF match the preview, issued and cancelled", async () => {
  const receipt = await issue(org.admin, {
    relation: "SON",
    relativeName: "रमेश चन्द्र शर्मा",
    place: "सागवाड़ा",
    paymentMethod: "UPI",
    referenceNumber: "412345678901",
    note: "मुख्य यजमान",
  });
  const images: Buffer[] = [];
  for (const cancelled of [false, true]) {
    if (cancelled) await org.admin.post(`/receipts/${receipt.id}/cancel`, { reason: "Wrong amount" }).expect(200);
    const html = (await org.admin.get(`/receipts/${receipt.id}/html`).expect(200)).text;
    const [preview, png, pdf] = await Promise.all([
      previewImage(html),
      file(org.admin, receipt.id, "png"),
      file(org.admin, receipt.id, "pdf"),
    ]);
    const { width, height, format } = await sharp(png.body).metadata();
    expect({ width, height, format }).toEqual({ width: RECEIPT_WIDTH * 2, height: RECEIPT_HEIGHT * 2, format: "png" });
    const suffix = cancelled ? "-cancelled" : "";
    expect(png.headers["content-disposition"]).toBe(`attachment; filename=Receipt-0001${suffix}.png`);
    expect(pdf.headers["content-disposition"]).toBe(`attachment; filename=Receipt-0001${suffix}.pdf`);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.headers["cache-control"]).toBe("no-store");

    const opened = await openPdf(pdf.body);
    expect(opened.pages).toBe(1);
    // A5 landscape is 595 by 420 points.
    expect(Math.round(opened.view[2]!)).toBeCloseTo(595, -1);
    expect(Math.round(opened.view[3]!)).toBeCloseTo(420, -1);
    const differences = [await worstDifference(preview, png.body), await worstDifference(preview, opened.image)];
    expect(differences[0]).toBeLessThan(4);
    expect(differences[1]).toBeLessThan(40);
    images.push(preview);
  }
  // Shows that the comparison notices a real change.
  expect(await worstDifference(images[0]!, images[1]!)).toBeGreaterThan(60);
});

it("only an admin and the owner can download", async () => {
  const [asha, ravi] = [await member(org.admin), await member(org.admin)];
  const receipt = await issue(org.admin, { userId: asha.id });
  for (const format of ["png", "pdf"] as const) {
    expect((await file(asha.client, receipt.id, format)).body.length).toBeGreaterThan(10_000);
    const other = await ravi.client.get(`/receipts/${receipt.id}/${format}`).expect(404);
    const unknown = await ravi.client.get(`/receipts/${"f".repeat(24)}/${format}`).expect(404);
    expect(other.body).toEqual(unknown.body);
  }
});

it("draws several receipts at once without mixing them up", async () => {
  const receipts = await Promise.all([1, 2, 3, 4].map((n) => issue(org.admin, { amountPaise: n * 11_111_00 })));
  const pixels = async (id: string) => sharp((await file(org.admin, id, "png")).body).removeAlpha().raw().toBuffer();
  const together = await Promise.all(receipts.map(({ id }) => pixels(id)));
  for (const [i, { id }] of receipts.entries()) {
    const alone = await pixels(id);
    const largest = (other: Buffer) => alone.reduce((most, value, k) => Math.max(most, Math.abs(value - other[k]!)), 0);
    // Chrome may round an edge differently by one step. Another receipt's amount differs by far more.
    expect(together.map((image) => largest(image) <= 2)).toEqual(receipts.map((_, n) => n === i));
  }
});

it("the renderer runs no script and never contacts another address", async () => {
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(req.url ?? "");
    res.end("ok");
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const png = await renderFile(
      `<!DOCTYPE html><link rel="stylesheet" href="${url}/css"><style>@import "${url}/import";body{margin:0;background:#fff url(${url}/bg)}</style><img src="${url}/img"><iframe src="${url}/frame"></iframe><script>document.body.style.background="#f00";fetch("${url}/fetch")</script>`,
      "png",
    );
    const corner = await sharp(png).extract({ left: 1500, top: 1000, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    expect([...corner]).toEqual([255, 255, 255]);
    expect(hits).toEqual([]);
  } finally {
    server.close();
  }
});

it("starts the browser again if it has stopped", async () => {
  await closeBrowser();
  expect((await renderFile("<!DOCTYPE html><p>again</p>", "pdf")).subarray(0, 5).toString()).toBe("%PDF-");
});

it("prints the signature even when its picture is large", async () => {
  const noise = { type: "gaussian", mean: 128, sigma: 60 } as const;
  const large = await sharp({ create: { width: 900, height: 450, channels: 3, background: "#fff", noise } }).png().toBuffer();
  await upload(org.admin, "signature", large, "image/png").expect(200);
  const receipt = await issue(org.admin);
  const [png, pdf] = await Promise.all([file(org.admin, receipt.id, "png"), file(org.admin, receipt.id, "pdf")]);
  // The middle of the signature, well inside its box.
  const area = { left: 1310, top: 910, width: 120, height: 60 };
  for (const image of [png.body, (await openPdf(pdf.body)).image]) {
    const { channels } = await sharp(await sharp(image).extract(area).png().toBuffer()).stats();
    expect(channels[0]!.mean).toBeLessThan(120);
  }
});
