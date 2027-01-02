import { NO_CITY, PAYMENT_METHODS, formatReceiptDate, formatReceiptNumber, formatRupees, todayInIndia, type ReceiptStatus } from "@receipt/shared";
import type { Receipt } from "../db/receiptModels";
import { fontCss } from "./fonts";
import { html } from "./receipt";

const STATUS = { ISSUED: "Issued / जारी", CANCELLED: "Cancelled / रद्द" } as const;

export interface CityReport {
  organisationName: string;
  city?: string | undefined;
  receivedBy?: string | undefined;
  status?: ReceiptStatus | undefined;
  search?: string | undefined;
  receipts: Receipt[];
  issuedPaise: number;
}

/** The table for a city or a receiver as an A4 page, with the headings repeated on every sheet. */
export function renderCityReport({ organisationName, city, receivedBy, status, search, receipts, issuedPaise }: CityReport): string {
  const body = html`<header><h1>${organisationName}</h1>
${city ? html`<h2>City / शहर: ${city === NO_CITY ? "No city / शहर नहीं" : city}</h2>` : null}${receivedBy ? html`<h2>Payment received by / भुगतान प्राप्तकर्ता: ${receivedBy}</h2>` : null}
<p>${receipts.length} ${receipts.length === 1 ? "receipt" : "receipts"}${status ? ` · ${STATUS[status]}` : ""}${search ? ` · Search: ${search}` : ""} · ${formatReceiptDate(todayInIndia())}</p></header>
<table><thead><tr><th>Number<br>संख्या</th><th>Date<br>दिनांक</th><th>Received from<br>किनसे प्राप्त</th><th>Payment<br>भुगतान</th><th>Status<br>स्थिति</th><th class="r">Amount<br>राशि</th></tr></thead>
<tbody>${receipts.map(
    (receipt) => html`<tr class="${receipt.status}"><td>${formatReceiptNumber(receipt.sequence)}</td><td>${formatReceiptDate(receipt.date)}</td><td class="name">${receipt.receivedFrom}</td><td>${PAYMENT_METHODS[receipt.paymentMethod].english}</td><td>${receipt.status === "CANCELLED" ? "Cancelled" : "Issued"}</td><td class="r">₹${formatRupees(receipt.amountPaise)}</td></tr>`,
  )}<tr class="total"><td colspan="5">Total, without cancelled / कुल (रद्द छोड़कर)</td><td class="r">₹${formatRupees(issuedPaise)}</td></tr></tbody></table>`.value;
  return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>Receipts</title><style>${fontCss(body)}
@page{size:A4;margin:14mm 12mm 16mm;@bottom-center{content:counter(page) " / " counter(pages);font:9pt "Receipt",sans-serif;color:#555}}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:10pt/1.5 "Receipt",sans-serif;color:#1c1917}
header{text-align:center;margin-bottom:5mm}h1{margin:0;font-size:17pt;line-height:1.5;color:#7c1d18}h2{margin:0;font-size:12.5pt;line-height:1.6}p{margin:0;color:#555}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #c9b8a8;padding:1.6mm 2mm;text-align:left;vertical-align:top;white-space:nowrap}
th{background:#7c1d18;color:#fff;font-weight:600;line-height:1.45}tr{break-inside:avoid}
.name{width:100%;white-space:normal;overflow-wrap:anywhere}.r{text-align:right;font-variant-numeric:tabular-nums}
.CANCELLED{color:#777}.CANCELLED .r{text-decoration:line-through}.total td{font-weight:700;background:#f8efe3;white-space:normal}.total .r{white-space:nowrap}
</style></head><body>${body}</body></html>`;
}
