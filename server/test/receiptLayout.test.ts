import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { database } from "../src/db/models";
import { organisation } from "./helpers";
import { issue, receiptInput, saveSettings, setUpReceipts, signaturePhoto, upload } from "./receiptHelpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeEach(async () => {
  org = await organisation();
  await setUpReceipts(org.admin);
});

const htmlOf = async (id: string) => (await org.admin.get(`/receipts/${id}/html`).expect(200)).text;

describe("receipt page", () => {
  it("shows every field, with only the chosen title and relation", async () => {
    const receipt = await issue(org.admin, {
      date: "2026-10-21",
      relation: "SON",
      relativeName: "रमेश शर्मा",
      place: "सागवाड़ा",
      paymentMethod: "CHEQUE",
      referenceNumber: "004512",
      note: "मुख्य यजमान",
    });
    const html = await htmlOf(receipt.id);
    for (const text of [
      receipt.number,
      "21.10.2026",
      "राम शर्मा",
      "रमेश शर्मा",
      "सागवाड़ा",
      "एक लाख इकहत्तर हजार रुपये मात्र",
      "1,71,000/-",
      "चेक",
      "004512",
      "मुख्य यजमान",
      "9000000001",
      "यज्ञ कार्य प्रयोजनार्थ सधन्यवाद प्राप्त हुए।",
      "हस्ताक्षर प्राप्तकर्ता",
      "<div>श्रीमान्</div>",
      "<div>आत्मज श्री</div>",
    ]) {
      expect(html).toContain(text);
    }
    for (const other of ["श्रीमती", "कुमारी", "आत्मजा", "पत्नी"]) expect(html).not.toContain(other);
    expect(html).not.toContain("सहयोग राशि");
    const plain = await htmlOf((await issue(org.admin)).id);
    for (const text of ["<div>श्री</div>", "सहयोग राशि"]) expect(plain).toContain(text);
  });

  it("escapes everything typed by people", async () => {
    const attack = `<img src=x onerror="alert('1')">`;
    await saveSettings(org.admin, { name: `नाम ${attack}`, purposeLine: attack, invocation: attack }).expect(200);
    const fields = { receivedFrom: attack, relation: "SON", relativeName: attack, place: attack, referenceNumber: attack, note: attack };
    const receipt = await issue(org.admin, fields);
    const preview = await org.admin.post("/receipts/preview", receiptInput(fields)).expect(200);
    for (const html of [await htmlOf(receipt.id), preview.text]) {
      expect(html).not.toContain("<img src=x");
      expect(html.match(/&#60;img src=x onerror=&#34;alert\(&#39;1&#39;\)&#34;&#62;/g)?.length).toBe(8);
    }
    await saveSettings(org.admin).expect(200);
  });

  it("loads nothing from outside and may run no script", async () => {
    const receipt = await issue(org.admin);
    const res = await org.admin.get(`/receipts/${receipt.id}/html`).expect(200);
    expect(res.text).not.toMatch(/(?:src|href)="(?!data:)|url\((?!data:)|<script/);
    const policy = res.headers["content-security-policy"];
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("sandbox");
  });

  it("previewing does not issue anything", async () => {
    const before = (await org.admin.get("/receipts")).body.total;
    const res = await org.admin.post("/receipts/preview", receiptInput()).expect(200);
    expect(res.text).toContain("#----");
    expect((await org.admin.get("/receipts")).body.total).toBe(before);
  });
});

describe("images", () => {
  it("removes the paper behind a signature and keeps the ink", async () => {
    const db = database();
    const settings = await db.Settings.findById("settings").lean();
    const asset = await db.Asset.findById(settings!.signatureId);
    const { data, info } = await sharp(asset!.data).raw().toBuffer({ resolveWithObject: true });
    expect(info.channels).toBe(4);
    let clear = 0;
    let solid = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] === 0) clear++;
      if (data[i] === 255) solid++;
    }
    expect(clear / (data.length / 4)).toBeGreaterThan(0.7);
    expect(solid).toBeGreaterThan(500);
  });

  it("an old receipt keeps its signature after it is replaced or removed", async () => {
    const receipt = await issue(org.admin);
    const before = await htmlOf(receipt.id);
    const other = await sharp(await signaturePhoto()).flop().jpeg().toBuffer();
    await upload(org.admin, "signature", other).expect(200);
    expect(await htmlOf(receipt.id)).toBe(before);
    const removed = await org.admin.agent
      .delete("/api/settings/images/signature")
      .set("x-csrf-token", org.admin.token)
      .expect(200);
    expect(removed.body.missing).toEqual(["signature"]);
    expect(await htmlOf(receipt.id)).toBe(before);
    await org.admin.post("/receipts", receiptInput()).expect(409);
    await upload(org.admin, "signature", await signaturePhoto()).expect(200);
  });

  it("rejects files that are not suitable images", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
    await upload(org.admin, "left-emblem", svg, "image/png").expect(400);
    await upload(org.admin, "left-emblem", Buffer.from("not an image"), "image/png").expect(400);
    await upload(org.admin, "left-emblem", svg, "image/svg+xml").expect(400);
    await upload(org.admin, "banner", await signaturePhoto()).expect(404);
    await upload(org.admin, "left-emblem", Buffer.alloc(9 * 1024 * 1024), "image/png").expect(413);
    const blank = await sharp({ create: { width: 200, height: 80, channels: 3, background: "#fff" } }).png().toBuffer();
    await upload(org.admin, "signature", blank, "image/png").expect(400);
  });
});
