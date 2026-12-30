import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, expect, it } from "vitest";
import { env } from "../src/config/env";
import { restoreBackup, writeBackup } from "../src/db/backup";
import { connect, disconnect, getConnection } from "../src/db/connection";
import { replaceMembers } from "../src/db/members";
import { database } from "../src/db/models";
import { member, organisation, signIn } from "./helpers";
import { issue, setUpReceipts } from "./receiptHelpers";

const folder = mkdtempSync(join(tmpdir(), "receipt-backup-"));
const file = join(folder, "backup.jsonl.gz");
const names = ["users", "activationTokens", "members", "settings", "assets", "counters", "receipts"];
const original = env.DB_NAME;
let org: Awaited<ReturnType<typeof organisation>>;
let html: string;
let receiptId: string;

const useDatabase = async (name: string) => {
  await disconnect();
  env.DB_NAME = name;
  await connect();
};
const contents = async () =>
  Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, await getConnection().db!.collection(name).find().sort({ _id: 1 }).toArray()])),
  );
const indexes = async (name: string) => (await getConnection().db!.collection(name).indexes()).map((i) => [i.name, i.unique]);

beforeAll(async () => {
  org = await organisation();
  await setUpReceipts(org.admin);
  await replaceMembers([{ name: "अमर वर्मा", title: "SHRIMAN", city: "नगर एक" }]);
  const person = await member(org.admin);
  await database().Counter.updateOne({ _id: "receipt" }, { seq: 200 });
  receiptId = (await issue(org.admin, { userId: person.id })).id;
  await issue(org.admin);
  await org.admin.post(`/receipts/${receiptId}/cancel`, { reason: "Wrong name" }).expect(200);
  html = (await org.admin.get(`/receipts/${receiptId}/html`)).text;
});
afterAll(async () => {
  await useDatabase(original);
  rmSync(folder, { recursive: true, force: true });
});

it("restores every record, index and image, and numbering carries on", async () => {
  const counts = await writeBackup(file);
  expect(counts).toMatchObject({ receipts: 2, users: 2 });
  expect(readdirSync(folder)).toEqual(["backup.jsonl.gz"]);
  // Sessions would let anyone holding the file act as someone who was signed in.
  expect(gunzipSync(readFileSync(file)).toString()).not.toContain("refreshTokens");
  const before = await contents();
  const receiptIndexes = await indexes("receipts");

  await useDatabase(`${original}_copy`.slice(0, 38));
  expect(await restoreBackup(file)).toEqual(counts);
  expect(await contents()).toEqual(before);
  expect(await indexes("receipts")).toEqual(receiptIndexes);

  const admin = await signIn(org.adminUsername);
  expect((await admin.get(`/receipts/${receiptId}/html`)).text).toBe(html);
  expect((await issue(admin)).number).toBe("#0203");
});

it("never writes into a database that is in use", async () => {
  await useDatabase(original);
  const before = await contents();
  await expect(restoreBackup(file)).rejects.toThrow("is not empty");
  expect(await contents()).toEqual(before);
});

it("refuses a damaged, unfinished or unrelated file without writing anything", async () => {
  await useDatabase(`${original}_bad`.slice(0, 38));
  const lines = gunzipSync(readFileSync(file)).toString().trimEnd().split("\n");
  const cases = {
    cut: readFileSync(file).subarray(0, 900),
    unfinished: gzipSync(lines.slice(0, -1).join("\n")),
    missing: gzipSync(lines.toSpliced(1, 1).join("\n")),
    unrelated: gzipSync('{"hello":1}\n'),
  };
  for (const [name, data] of Object.entries(cases)) {
    const path = join(folder, name);
    writeFileSync(path, data);
    await expect(restoreBackup(path), name).rejects.toThrow();
  }
  expect(await getConnection().db!.listCollections().toArray()).toEqual([]);
});
