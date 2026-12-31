import type { Response } from "express";
import type { Types } from "mongoose";
import {
  PAYMENT_METHODS,
  RECEIPT_HEIGHT,
  RECEIPT_WIDTH,
  RELATIONS,
  TITLES,
  formatReceiptDate,
  formatRupees,
} from "@receipt/shared";
import type { Letterhead, Receipt } from "../db/receiptModels";
import type { Db } from "../db/models";
import { fontCss } from "./fonts";

export type PrintableReceipt = Pick<
  Receipt,
  | "status"
  | "date"
  | "title"
  | "receivedFrom"
  | "relation"
  | "relativeName"
  | "place"
  | "amountPaise"
  | "amountInWords"
  | "paymentMethod"
  | "referenceNumber"
  | "paymentReceivedBy"
  | "note"
> & { number: string; letterhead: Letterhead };

class Html {
  constructor(readonly value: string) {}
}

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Escapes every inserted value unless it was itself built with this function. */
function html(strings: TemplateStringsArray, ...values: (string | number | Html | Html[] | null)[]): Html {
  const show = (value: (typeof values)[number]): string => {
    if (value === null) return "";
    if (Array.isArray(value)) return value.map((item) => item.value).join("");
    return value instanceof Html ? value.value : escape(String(value));
  };
  return new Html(strings.reduce((out, part, i) => out + show(values[i - 1] ?? null) + part));
}

const segmenter = new Intl.Segmenter("hi", { granularity: "grapheme" });

/** A generous width for one letter, as a share of the font size. */
function letterWidth(letter: string): number {
  if (/^[WMwm@%]/.test(letter)) return 1;
  if (/^[A-Z&]/.test(letter)) return 0.76;
  if (/^[ -~]/.test(letter)) return 0.63;
  return 0.72;
}

/** Shrinks long text so that it stays on its line. Widths are in pixels. */
function fit(text: string, width: number, largest: number): number {
  let total = 0;
  for (const { segment } of segmenter.segment(text)) total += letterWidth(segment);
  return Math.min(largest, Math.floor((width / Math.max(total, 1)) * 10) / 10);
}

function entry(text: string | null, width: number, largest = 21): Html {
  const size = text ? fit(text, width, largest) : largest;
  return html`<span class="entry" style="font-size:${size}px">${text}</span>`;
}

const image = (src: string | undefined, className: string) =>
  src ? html`<img class="${className}" src="${src}" alt="">` : html`<div class="${className}"></div>`;

/**
 * The signature drawn several times, a hair apart, so that thin pen strokes print bold.
 * The picture is written once and shared, because it can be large.
 */
function boldSignature(src: string | undefined): Html {
  if (!src) return html`<div class="signature"></div>`;
  const spots = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]];
  const layers = spots.map(([x, y]) => html`<i style="transform:translate(${x!}px,${y!}px)"></i>`);
  return html`<style>.signature i{background-image:url(${src})}</style><div class="signature">${layers}</div>`;
}

const CSS = `
@page{size:${RECEIPT_WIDTH}px ${RECEIPT_HEIGHT}px;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-text-size-adjust:none;text-size-adjust:none}
html,body{width:${RECEIPT_WIDTH}px;height:${RECEIPT_HEIGHT}px;overflow:hidden}
body{font-family:"Receipt",sans-serif;color:#b5281f;background:#eaf1ed;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{position:relative;width:100%;height:100%;padding:12px}
.outer{height:100%;border:5px solid #b5281f;padding:3px}
.inner{position:relative;height:100%;border:2px solid #b5281f;padding:6px 20px 8px;display:flex;flex-direction:column}
.head{display:grid;grid-template-columns:112px 1fr 112px;column-gap:10px;align-items:center;height:122px}
.emblem{width:112px;height:112px;border-radius:50%;object-fit:cover;clip-path:circle(48.7%)}
.titles{text-align:center;min-width:0}
.invocation{white-space:nowrap;font-weight:600;line-height:20px;min-height:20px}
.name{font-weight:800;line-height:1.45;white-space:nowrap}
.contact{font-size:15px;font-weight:600;line-height:22px;min-height:22px;text-wrap:balance}
.contact span{white-space:nowrap}
.meta{display:flex;justify-content:space-between;align-items:baseline;height:36px;font-size:18px;font-weight:700}
.meta b{color:#1c1c1c;font-size:23px;font-weight:700;margin-left:10px;letter-spacing:.5px}
.meta .date b{color:#22307a;font-size:20px}
.row{display:flex;align-items:flex-end;height:41px;font-size:18px;font-weight:600;white-space:nowrap}
.six .row{height:35px}
.six .line{height:29px}
.line{flex:1;min-width:0;height:34px;margin-left:10px;border-bottom:1.5px solid #b5281f;display:flex;align-items:flex-end;padding:0 8px}
.entry{position:relative;top:.24em;color:#22307a;font-weight:600;line-height:1.5}
.note .entry{top:0;white-space:nowrap}
.row .second{margin-left:14px}
.purpose{font-weight:700;text-align:center;line-height:34px;height:36px;margin-top:6px;white-space:nowrap}
.foot{flex:1;display:grid;grid-template-columns:auto 1fr 190px;column-gap:16px;align-items:center}
.money{display:flex;align-items:center;gap:8px}
.coin{width:58px;height:58px;border-radius:50%;background:#b5281f;color:#fff;font-size:38px;font-weight:700;line-height:64px;text-align:center}
.amount{min-width:200px;height:58px;border:2.5px solid #b5281f;border-radius:18px;padding:0 16px;color:#22307a;font-size:26px;font-weight:700;line-height:59px;white-space:nowrap}
.note{text-align:center;min-width:0}
.sign{text-align:center;font-size:15px;font-weight:800}
.signature{position:relative;isolation:isolate;width:170px;height:58px;margin:0 auto}
.signature i{position:absolute;inset:0;background:center/contain no-repeat;mix-blend-mode:multiply}
.cancelled{position:absolute;left:50%;top:52%;transform:translate(-50%,-50%) rotate(-16deg);border:7px double #c00;color:#c00;font-size:74px;font-weight:800;letter-spacing:6px;line-height:1.25;padding:0 26px;opacity:.72}
`;

/** The first receipts were issued with this word misspelt. Their saved record is unchanged, but they print correctly. */
const correctSpelling = (text: string) => text.replace(/क्षीरज[\u200c\u200d]*म्बा/g, "क्षीरजाम्बा");

function page(receipt: PrintableReceipt, images: Record<"left" | "right" | "signature", string | undefined>): Html {
  const { letterhead } = receipt;
  const numbers = letterhead.contactNumbers.split(",").map((n) => n.trim()).filter(Boolean);
  const reference = receipt.referenceNumber;
  const purpose = correctSpelling(letterhead.purposeLine);
  return html`<div class="page"><div class="outer"><div class="inner${receipt.paymentReceivedBy ? " six" : ""}">
<div class="head">
  ${image(images.left, "emblem")}
  <div class="titles">
    <div class="invocation" style="font-size:${fit(letterhead.invocation, 470, 14)}px">${letterhead.invocation}</div>
    <div class="name" style="font-size:${fit(letterhead.name, 470, 31)}px">${letterhead.name}</div>
    <div class="contact">${numbers.length ? html`सम्पर्क सूत्र – ${numbers.map((n, i) => html`<span>${n}${i < numbers.length - 1 ? "," : ""}</span> `)}` : null}</div>
  </div>
  ${image(images.right, "emblem")}
</div>
<div class="meta"><div>क्रमांक<b>${receipt.number}</b></div><div class="date">दिनांक<b>${formatReceiptDate(receipt.date)}</b></div></div>
<div class="row"><div>${TITLES[receipt.title].hindi}</div><div class="line">${entry(receipt.receivedFrom, 600)}</div></div>
<div class="row"><div>${receipt.relation ? `${RELATIONS[receipt.relation].hindi} ` : ""}श्री</div><div class="line">${entry(receipt.relativeName, 570)}</div></div>
<div class="row"><div>निवासी</div><div class="line">${entry(receipt.place, 620)}</div></div>
<div class="row"><div>अक्षरे रूपया</div><div class="line">${entry(receipt.amountInWords, 590, 20)}</div></div>
<div class="row"><div>भुगतान विधि</div><div class="line">${entry(PAYMENT_METHODS[receipt.paymentMethod].hindi, 150)}</div><div class="second">संदर्भ सं.</div><div class="line" style="flex:1.6">${entry(reference, 270)}</div></div>
${receipt.paymentReceivedBy ? html`<div class="row"><div>भुगतान प्राप्तकर्ता</div><div class="line">${entry(receipt.paymentReceivedBy, 540)}</div></div>` : null}
<div class="purpose" style="font-size:${fit(purpose, 700, 19)}px">${purpose}</div>
<div class="foot">
  <div class="money"><div class="coin">₹</div><div class="amount">${formatRupees(receipt.amountPaise)}${receipt.amountPaise % 100 ? "" : "/-"}</div></div>
  <div class="note">${entry(receipt.note, 170, 22)}</div>
  <div class="sign">${boldSignature(images.signature)}हस्ताक्षर प्राप्तकर्ता</div>
</div>
${receipt.status === "CANCELLED" ? html`<div class="cancelled">CANCELLED</div>` : null}
</div></div></div>`;
}

/** Builds the one receipt page. The preview, PNG and PDF all start from this. */
export async function renderReceipt(db: Db, receipt: PrintableReceipt): Promise<string> {
  const { leftEmblemId, rightEmblemId, signatureId } = receipt.letterhead;
  const wanted = [leftEmblemId, rightEmblemId, signatureId].filter((id) => id !== null);
  const assets = await db.Asset.find({ _id: { $in: wanted } }).lean({ defaults: false });
  const source = (id: Types.ObjectId | null) => {
    if (!id) return undefined;
    const asset = assets.find((item) => String(item._id) === String(id));
    if (!asset) throw new Error(`Receipt image ${id} is missing`);
    // Lean results hold the driver's Binary type rather than a Buffer.
    const { data } = asset as unknown as { data: Buffer | { buffer: Uint8Array } };
    const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer);
    return `data:${asset.mimeType};base64,${bytes.toString("base64")}`;
  };
  const body = page(receipt, { left: source(leftEmblemId), right: source(rightEmblemId), signature: source(signatureId) });
  const text = JSON.stringify([receipt, receipt.letterhead]);
  return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>${escape(receipt.number)}</title><style>${fontCss(text)}${CSS}</style></head><body>${body.value}</body></html>`;
}

/** Even if opened directly, the page can run no script and load nothing from elsewhere. */
export function sendReceiptHtml(res: Response, content: string): void {
  res
    .set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox")
    .type("html")
    .send(content);
}
