import { beforeEach, describe, expect, it } from "vitest";
import type { ReceiptListItem } from "@receipt/shared";
import { browser, member, organisation } from "./helpers";
import { issue, receiptInput, saveSettings, setUpReceipts } from "./receiptHelpers";

let org: Awaited<ReturnType<typeof organisation>>;
let asha: Awaited<ReturnType<typeof member>>;
let ravi: Awaited<ReturnType<typeof member>>;

beforeEach(async () => {
  org = await organisation();
  await setUpReceipts(org.admin);
  asha = await member(org.admin);
  ravi = await member(org.admin);
});

const READS = ["", "/html"];

describe("who can open a receipt", () => {
  it("the owner can, and another user gets the same 404 as for one that does not exist", async () => {
    const receipt = await issue(org.admin, { userId: asha.id });
    for (const path of READS) {
      await asha.client.get(`/receipts/${receipt.id}${path}`).expect(200);
      const other = await ravi.client.get(`/receipts/${receipt.id}${path}`).expect(404);
      const unknown = await ravi.client.get(`/receipts/${"f".repeat(24)}${path}`).expect(404);
      expect(other.body).toEqual(unknown.body);
      await (await browser()).get(`/receipts/${receipt.id}${path}`).expect(401);
    }
  });

  it("does not show admin details to the owner", async () => {
    const receipt = await issue(org.admin, { userId: asha.id });
    await org.admin.post(`/receipts/${receipt.id}/cancel`, { reason: "Private reason" }).expect(200);
    const seen = await asha.client.get(`/receipts/${receipt.id}`).expect(200);
    expect(seen.body.status).toBe("CANCELLED");
    expect(seen.body.admin).toBeUndefined();
    expect(JSON.stringify(seen.body)).not.toContain("Private reason");
  });

  it("matches by account, never by name", async () => {
    const receipt = await issue(org.admin, { receivedFrom: `Member ${asha.phone.slice(-4)}`, recipientPhone: asha.phone });
    await asha.client.get(`/receipts/${receipt.id}`).expect(404);
  });

});

it("lists only the signed-in person's own receipts", async () => {
  const mine = async (who: typeof asha, query = "") =>
    ((await who.client.get(`/receipts/mine${query}`).expect(200)).body.items as ReceiptListItem[]).map((item) => item.number);
  await issue(org.admin, { userId: asha.id });
  await issue(org.admin, { userId: ravi.id });
  await issue(org.admin, { receivedFrom: `Member ${asha.phone.slice(-4)}`, recipientPhone: asha.phone });
  const cancelled = await issue(org.admin, { userId: asha.id });
  await org.admin.post(`/receipts/${cancelled.id}/cancel`, { reason: "Private reason" }).expect(200);
  expect(await mine(asha)).toEqual(["#0004", "#0001"]);
  expect(await mine(asha, "?pageSize=1&page=2")).toEqual(["#0001"]);
  // Naming another account changes nothing.
  expect(await mine(asha, `?userId=${ravi.id}`)).toEqual(["#0004", "#0001"]);
  expect(await mine(ravi)).toEqual(["#0002"]);
  expect((await asha.client.get("/receipts/mine")).text).not.toContain("Private reason");
  await (await browser()).get("/receipts/mine").expect(401);
});

it("users cannot call admin receipt or settings routes", async () => {
  const receipt = await issue(org.admin, { userId: asha.id });
  await asha.client.get("/receipts").expect(403);
  await asha.client.post("/receipts", receiptInput()).expect(403);
  await asha.client.post("/receipts/preview", receiptInput()).expect(403);
  await asha.client.post(`/receipts/${receipt.id}/cancel`, { reason: "Not allowed" }).expect(403);
  await asha.client.post(`/receipts/${receipt.id}/link`, { userId: asha.id }).expect(403);
  await asha.client.get("/settings").expect(403);
  await asha.client.get("/members").expect(403);
  await asha.client.get("/settings/preview").expect(403);
  await saveSettings(asha.client).expect(403);
});

it("links a one-time receipt to an account once", async () => {
  const receipt = await issue(org.admin, { recipientPhone: "9876543210" });
  await asha.client.get(`/receipts/${receipt.id}`).expect(404);
  await org.admin.post(`/receipts/${receipt.id}/link`, { userId: "f".repeat(24) }).expect(400);
  const linked = await org.admin.post(`/receipts/${receipt.id}/link`, { userId: asha.id }).expect(200);
  expect(linked.body.admin.linkedUser.id).toBe(asha.id);
  await asha.client.get(`/receipts/${receipt.id}`).expect(200);
  await org.admin.post(`/receipts/${receipt.id}/link`, { userId: ravi.id }).expect(409);
  await ravi.client.get(`/receipts/${receipt.id}`).expect(404);
});

it("searches, filters and pages", async () => {
  const team = await organisation();
  await setUpReceipts(team.admin);
  const person = await member(team.admin);
  await issue(team.admin, { receivedFrom: "Zara (Z)", date: "2026-01-10", userId: person.id });
  await issue(team.admin, { receivedFrom: "अमित जोशी", date: "2026-02-10", paymentMethod: "UPI", referenceNumber: "TXN77" });
  const third = await issue(team.admin, { receivedFrom: "Bina", date: "2026-03-10" });
  await team.admin.post(`/receipts/${third.id}/cancel`, { reason: "Test" }).expect(200);
  const numbers = async (query: Record<string, string>) => {
    const res = await team.admin.get(`/receipts?${new URLSearchParams(query)}`).expect(200);
    return (res.body.items as ReceiptListItem[]).map((item) => item.number);
  };
  expect(await numbers({})).toEqual(["#0003", "#0002", "#0001"]);
  expect(await numbers({ search: "(z)" })).toEqual(["#0001"]);
  expect(await numbers({ search: "अमित" })).toEqual(["#0002"]);
  expect(await numbers({ search: "txn77" })).toEqual(["#0002"]);
  expect(await numbers({ search: "#0003" })).toEqual(["#0003"]);
  expect(await numbers({ search: "2" })).toEqual(["#0002"]);
  expect(await numbers({ search: ".*" })).toEqual([]);
  expect(await numbers({ status: "CANCELLED" })).toEqual(["#0003"]);
  expect(await numbers({ paymentMethod: "UPI" })).toEqual(["#0002"]);
  expect(await numbers({ linked: "yes" })).toEqual(["#0001"]);
  expect(await numbers({ linked: "no", from: "2026-02-10", to: "2026-02-28" })).toEqual(["#0002"]);
  expect(await numbers({ pageSize: "2", page: "2" })).toEqual(["#0001"]);
  await team.admin.get("/receipts?from=yesterday").expect(400);
});
