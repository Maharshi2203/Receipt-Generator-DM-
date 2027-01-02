import { beforeAll, expect, it } from "vitest";
import { RECEIVERS, type ReceiptDto, type ReceiptListPage } from "@receipt/shared";
import { env } from "../src/config/env";
import { addPastReceipts, parsePastReceipts } from "../src/db/pastReceipts";
import { organisation } from "./helpers";
import { issue, setUpReceipts } from "./receiptHelpers";

const heading = "\uFEFFReceipt,Date,Name,City,Amount,Method,Received by,Note\r\n";
const list = `${heading}1,2026-08-04,श्री मोहन गुप्ता,नगर एक,5555,ONLINE,${RECEIVERS[0]} (pct),\r\n2,2026-08-05,श्रीमति गीता वर्मा,नगर दो,1100,CASH,रवि,मुख्य यजमान\r\n3,2026-08-06,गुप्त दान,,500,ONLINE,,\r\n`;

let org: Awaited<ReturnType<typeof organisation>>;
beforeAll(async () => {
  // Tests normally count from 1. Here it matters that the app starts after the past receipts.
  env.FIRST_RECEIPT_NUMBER = 166;
  org = await organisation();
  await setUpReceipts(org.admin);
});

it("refuses a list with a wrong line", () => {
  for (const line of [
    "1,2026-08-04,श्री मोहन गुप्ता,नगर एक,5555,ONLINE,रवि", // a missing column
    "166,2026-08-04,श्री मोहन गुप्ता,नगर एक,5555,CASH,रवि,", // a number the app gives out itself
    "1,2026-02-30,श्री मोहन गुप्ता,नगर एक,5555,CASH,रवि,",
    "1,2026-08-04,श्री मोहन गुप्ता,नगर एक,0,CASH,रवि,",
    "1,2026-08-04,श्री मोहन गुप्ता,नगर एक,10,OTHER,रवि,",
  ]) expect(() => parsePastReceipts(heading + line)).toThrow("Line 2");
  expect(() => parsePastReceipts(`${list}1,2026-08-04,श्री मोहन गुप्ता,नगर एक,5555,CASH,रवि,`)).toThrow("Line 5");
});

it("adds past receipts once, with their own numbers, and leaves new numbering alone", async () => {
  const before = await issue(org.admin);
  expect(await addPastReceipts(parsePastReceipts(list))).toEqual({ added: 3, already: 0 });
  expect(await addPastReceipts(parsePastReceipts(list))).toEqual({ added: 0, already: 3 });
  const after = await issue(org.admin);
  expect([before.number, after.number]).toEqual(["#0166", "#0167"]);

  const { items, total } = (await org.admin.get("/receipts").expect(200)).body as ReceiptListPage;
  expect(total).toBe(5);
  expect(items.map((item) => item.number)).toEqual(["#0167", "#0166", "#0003", "#0002", "#0001"]);
  const open = async (index: number) => (await org.admin.get(`/receipts/${items[index]!.id}`).expect(200)).body as ReceiptDto;
  expect(await open(4)).toMatchObject({
    date: "2026-08-04", title: "SHRIMAN", receivedFrom: "मोहन गुप्ता", place: "नगर एक", amountPaise: 5555_00, paymentMethod: "ONLINE",
    referenceNumber: null, admin: { paymentReceivedBy: `${RECEIVERS[0]} (pct)`, pastRecord: true },
  });
  expect(await open(2)).toMatchObject({ title: null, receivedFrom: "गुप्त दान", place: null });
  const page = (await org.admin.get(`/receipts/${items[2]!.id}/html`).expect(200)).text;
  expect(page).toContain("ऑनलाइन");
  expect(page).not.toMatch(/श्रीमान्|श्रीमती|>null</);
  expect((await org.admin.get(`/receipts/${items[4]!.id}/html`)).text).not.toContain(RECEIVERS[0]);
  // The remark after the name does not hide the receipt from the filter.
  const found = await org.admin.get(`/receipts?${new URLSearchParams({ receivedBy: RECEIVERS[0], city: "नगर एक" })}`).expect(200);
  expect((found.body as ReceiptListPage).items.map((item) => item.number)).toEqual(["#0001"]);
});

it("adds nothing when a number belongs to another receipt", async () => {
  const { database } = await import("../src/db/models");
  await database().Receipt.collection.updateOne({ sequence: 2 }, { $set: { idempotencyKey: "someone-else" } });
  await database().Receipt.collection.deleteOne({ sequence: 3 });
  await expect(addPastReceipts(parsePastReceipts(list))).rejects.toThrow("#0002");
  expect(await database().Receipt.countDocuments({ sequence: 3 })).toBe(0);
});
