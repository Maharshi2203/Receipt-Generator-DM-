import { beforeEach, describe, expect, it } from "vitest";
import type { ReceiptDto } from "@receipt/shared";
import { env } from "../src/config/env";
import { getConnection } from "../src/db/connection";
import { migrate } from "../src/db/migrations";
import { database } from "../src/db/models";
import { member, organisation } from "./helpers";
import { issue, receiptInput, saveSettings, setUpReceipts } from "./receiptHelpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeEach(async () => {
  org = await organisation();
  await setUpReceipts(org.admin);
});

async function freshOrg() {
  const fresh = await organisation();
  await setUpReceipts(fresh.admin);
  return fresh;
}

describe("numbering", () => {
  it("gives simultaneous receipts different numbers with no gaps", async () => {
    const team = await freshOrg();
    const second = await member(team.admin, "ADMIN");
    const results = await Promise.all(
      Array.from({ length: 24 }, (_, i) => issue(i % 2 ? team.admin : second.client)),
    );
    const expected = Array.from({ length: 24 }, (_, i) => `#${String(i + 1).padStart(4, "0")}`);
    expect(results.map((r) => r.number).sort()).toEqual(expected);
  });

  it.each([[7, "#0166"], [300, "#0301"]])("after %i receipts, updating the app makes the next one %s", async (issued, next) => {
    const team = await freshOrg();
    await database().Counter.updateOne({ _id: "receipt" }, { seq: issued });
    await getConnection().db!.collection<{ _id: string }>("migrations").deleteOne({ _id: "004-start-at-166" });
    expect(await migrate()).toEqual(["004-start-at-166"]);
    expect((await issue(team.admin)).number).toBe(next);
    expect(await migrate()).toEqual([]);
  });

  it("never goes below the first number, whatever the counter says", async () => {
    const team = await freshOrg();
    await database().Counter.updateOne({ _id: "receipt" }, { seq: 10 });
    env.FIRST_RECEIPT_NUMBER = 166;
    try {
      const numbers = (await Promise.all([1, 2, 3].map(() => issue(team.admin)))).map((receipt) => receipt.number);
      expect(numbers.sort()).toEqual(["#0166", "#0167", "#0168"]);
    } finally {
      env.FIRST_RECEIPT_NUMBER = 1;
    }
  });

  it("prints the corrected spelling on new receipts and on ones already issued", async () => {
    const team = await freshOrg();
    await saveSettings(team.admin, { purposeLine: "माँ क्षीरजम्बा यज्ञ कार्य" }).expect(200);
    const old = await issue(team.admin);
    const saved = await database().Receipt.findById(old.id).lean();
    await getConnection().db!.collection<{ _id: string }>("migrations").deleteOne({ _id: "005-ksheerjamba" });
    expect(await migrate()).toEqual(["005-ksheerjamba"]);
    const html = async (id: string) => (await team.admin.get(`/receipts/${id}/html`).expect(200)).text;
    expect(await html((await issue(team.admin)).id)).toContain("माँ क्षीरजाम्बा यज्ञ कार्य");
    expect(await html(old.id)).toContain("माँ क्षीरजाम्बा यज्ञ कार्य");
    expect((await database().Settings.findOne().lean())!.purposeLine).toBe("माँ क्षीरजाम्बा यज्ञ कार्य");
    expect(await database().Receipt.findById(old.id).lean()).toEqual(saved);
  });

  it("does not use up a number when a receipt is refused", async () => {
    const team = await freshOrg();
    await issue(team.admin);
    await team.admin.post("/receipts", receiptInput({ amountPaise: 0 })).expect(400);
    await team.admin.post("/receipts", receiptInput({ userId: "f".repeat(24) })).expect(400);
    expect((await issue(team.admin)).number).toBe("#0002");
  });
});

describe("issuing", () => {
  it("stores integer paise and writes the amount in words itself", async () => {
    const receipt = await issue(org.admin, { amountPaise: 1_71_000_50, amountInWords: "एक रुपया मात्र" });
    expect(receipt.amountPaise).toBe(1_71_000_50);
    expect(receipt.amountInWords).toBe("एक लाख इकहत्तर हजार रुपये पचास पैसे मात्र");
    await org.admin.post("/receipts", receiptInput({ amountPaise: 10.5 })).expect(400);
  });

  it("shows who received the payment to admins only, never on the receipt or to its owner", async () => {
    const owner = await member(org.admin);
    const receipt = await issue(org.admin, { userId: owner.id, paymentReceivedBy: " मोहन लाल " });
    expect(receipt.admin?.paymentReceivedBy).toBe("मोहन लाल");
    const found = (await org.admin.get(`/receipts?search=${encodeURIComponent("मोहन")}`).expect(200)).body;
    expect(found.items).toMatchObject([{ id: receipt.id, paymentReceivedBy: "मोहन लाल" }]);
    for (const path of ["/receipts/mine", `/receipts/${receipt.id}`, `/receipts/${receipt.id}/html`]) {
      const { text } = await owner.client.get(path).expect(200);
      expect(text).not.toMatch(/मोहन|paymentReceivedBy/);
    }
    expect((await org.admin.get(`/receipts/${receipt.id}/html`)).text).not.toMatch(/मोहन|भुगतान प्राप्तकर्ता/);
    expect((await issue(org.admin)).admin?.paymentReceivedBy).toBeNull();
    await org.admin.post("/receipts", receiptInput({ paymentReceivedBy: "x".repeat(81) })).expect(400);
  });

  it("a repeated tap returns the same receipt", async () => {
    const input = receiptInput();
    const results = await Promise.all([1, 2, 3].map(() => org.admin.post("/receipts", input)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(results.map((r) => (r.body as ReceiptDto).id)).size).toBe(1);
    const changed = await org.admin.post("/receipts", { ...input, amountPaise: 500 }).expect(409);
    expect(changed.body.error.message).toContain("already issued");
  });

  it("needs a purpose line and signature first", async () => {
    const team = await organisation();
    const res = await team.admin.post("/receipts", receiptInput()).expect(409);
    expect(res.body.error).toMatchObject({ code: "SETTINGS_INCOMPLETE" });
    await setUpReceipts(team.admin);
    expect((await issue(team.admin)).number).toBe("#0001");
  });

  it("keeps the organisation details from the day it was issued", async () => {
    const team = await freshOrg();
    const receipt = await issue(team.admin);
    await saveSettings(team.admin, { name: "नया नाम", purposeLine: "नया प्रयोजन" }).expect(200);
    const html = (await team.admin.get(`/receipts/${receipt.id}/html`).expect(200)).text;
    expect(html).toContain("समस्त नमूना समाज");
    expect(html).not.toContain("नया नाम");
    expect((await issue(team.admin)).organisationName).toBe("नया नाम");
  });
});

describe("cancelling and reissuing", () => {
  it("stamps the receipt, keeps it, and allows one replacement", async () => {
    const original = await issue(org.admin);
    await org.admin.post("/receipts", receiptInput({ replacesReceiptId: original.id })).expect(409);
    await org.admin.post(`/receipts/${original.id}/cancel`, { reason: "" }).expect(400);
    expect((await org.admin.get(`/receipts/${original.id}/html`)).text).not.toContain(">CANCELLED<");
    const cancelled = await org.admin.post(`/receipts/${original.id}/cancel`, { reason: "Wrong amount" }).expect(200);
    expect(cancelled.body).toMatchObject({ status: "CANCELLED", number: original.number, amountPaise: original.amountPaise });
    expect((await org.admin.get(`/receipts/${original.id}/html`)).text).toContain(">CANCELLED<");
    await org.admin.post(`/receipts/${original.id}/cancel`, { reason: "Again" }).expect(409);

    const attempts = await Promise.all(
      [1, 2].map(() => org.admin.post("/receipts", receiptInput({ replacesReceiptId: original.id }))),
    );
    expect(attempts.map((r) => r.status).sort()).toEqual([201, 409]);
    const detail = await org.admin.get(`/receipts/${original.id}`).expect(200);
    const replacement = attempts.find((r) => r.status === 201)!.body as ReceiptDto;
    expect(detail.body.admin.replacedBy).toEqual({ id: replacement.id, number: replacement.number });
  });

  it("offers no way to edit or delete an issued receipt", async () => {
    const receipt = await issue(org.admin);
    for (const method of ["put", "patch", "delete"] as const) {
      const res = await org.admin.agent[method](`/api/receipts/${receipt.id}`).set("x-csrf-token", org.admin.token).send({ amountPaise: 1 });
      expect(res.status).toBe(404);
    }
    const db = database();
    await db.Receipt.updateOne({ _id: receipt.id }, { $set: { amountPaise: 1, receivedFrom: "x" } });
    expect((await org.admin.get(`/receipts/${receipt.id}`)).body).toMatchObject({
      amountPaise: receipt.amountPaise,
      receivedFrom: receipt.receivedFrom,
    });
  });
});
