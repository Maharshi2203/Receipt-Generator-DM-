import sharp from "sharp";
import { beforeAll, expect, it } from "vitest";
import { CSRF_HEADER, type ReceiptDto } from "@receipt/shared";
import { database } from "../src/db/models";
import { member, organisation, type Browser } from "./helpers";
import { issue, receiptInput, setUpReceipts } from "./receiptHelpers";

let org: Awaited<ReturnType<typeof organisation>>;
let jpeg: Buffer;

beforeAll(async () => {
  org = await organisation();
  await setUpReceipts(org.admin);
  jpeg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#3377aa" } })
    .withExif({ IFD0: { Make: "SecretPhone" } })
    .jpeg()
    .toBuffer();
});

const send = (client: Browser, data: Buffer, type = "image/jpeg") =>
  client.agent.post("/api/receipts/slip-photos").set(CSRF_HEADER, client.token).set("content-type", type).send(data);

it("keeps a small copy of the slip for admins only, and never prints it", async () => {
  const { id } = (await send(org.admin, jpeg).expect(201)).body as { id: string };
  expect((await database().SlipPhoto.findById(id).lean())!.expiresAt).toBeInstanceOf(Date);
  const person = await member(org.admin);
  const receipt = await issue(org.admin, { slipPhotoId: id, userId: person.id });
  expect(receipt.admin!.slipPhotoId).toBe(id);
  // It now belongs to a receipt, so it is no longer deleted after a day.
  expect((await database().SlipPhoto.findById(id).lean())!.expiresAt).toBeUndefined();

  const photo = await org.admin.get(`/receipts/slip-photos/${id}`).buffer(true).responseType("blob").expect(200);
  const details = await sharp(photo.body as Buffer).metadata();
  expect([details.format, details.width, details.exif]).toEqual(["webp", 1400, undefined]);

  await person.client.get(`/receipts/slip-photos/${id}`).expect(403);
  await send(person.client, jpeg).expect(403);
  const own = (await person.client.get(`/receipts/${receipt.id}`).expect(200)).body as ReceiptDto;
  expect(JSON.stringify(own)).not.toContain(id);
  expect((await person.client.get(`/receipts/${receipt.id}/html`).expect(200)).text).not.toContain(id);
});

it("refuses unreadable photos and photos that are gone, without using a number", async () => {
  await send(org.admin, Buffer.from("not a photo")).expect(400);
  const before = await database().Counter.findById("receipt").lean();
  const res = await org.admin.post("/receipts", receiptInput({ slipPhotoId: "f".repeat(24) })).expect(400);
  expect(res.body.error.fields.slipPhotoId).toBeTruthy();
  expect(await database().Counter.findById("receipt").lean()).toEqual(before);
  expect((await issue(org.admin)).admin!.slipPhotoId).toBeNull();
});
