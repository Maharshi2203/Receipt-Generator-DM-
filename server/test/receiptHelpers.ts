import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { CSRF_HEADER, RECEIVERS, todayInIndia, type ReceiptDto } from "@receipt/shared";
import type { Browser } from "./helpers";

/** Dark ink on off-white paper, like a photographed signature. */
export const signaturePhoto = () =>
  sharp({ create: { width: 400, height: 160, channels: 3, background: "#f2eef4" } })
    .composite([
      { input: Buffer.from('<svg width="400" height="160"><path d="M40 120 C120 10 180 150 360 40" stroke="#2a1f5a" stroke-width="7" fill="none"/></svg>') },
    ])
    .jpeg()
    .toBuffer();

export const upload = (client: Browser, kind: string, data: Buffer, type = "image/jpeg") =>
  client.agent.put(`/api/settings/images/${kind}`).set(CSRF_HEADER, client.token).set("content-type", type).send(data);

export const settings = {
  invocation: "॥ श्री गणेशाय नमः ॥",
  name: "समस्त नमूना समाज",
  contactNumbers: "9000000001, 9000000002",
  purposeLine: "यज्ञ कार्य प्रयोजनार्थ सधन्यवाद प्राप्त हुए।",
};
export const saveSettings = (client: Browser, change: object = {}) =>
  client.agent.put("/api/settings").set(CSRF_HEADER, client.token).send({ ...settings, ...change });

export async function setUpReceipts(client: Browser) {
  await saveSettings(client).expect(200);
  await upload(client, "signature", await signaturePhoto()).expect(200);
}

export const receiptInput = (change: object = {}) => ({
  date: todayInIndia(),
  title: "SHRIMAN",
  receivedFrom: "राम शर्मा",
  amountPaise: 1_71_000_00,
  paymentMethod: "CASH",
  paymentReceivedBy: RECEIVERS[0],
  idempotencyKey: randomUUID(),
  ...change,
});

export async function issue(client: Browser, change: object = {}): Promise<ReceiptDto> {
  return (await client.post("/receipts", receiptInput(change)).expect(201)).body as ReceiptDto;
}
