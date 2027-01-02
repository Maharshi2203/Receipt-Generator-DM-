import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { RECEIVERS, type ReceiptListPage } from "@receipt/shared";
import { closeBrowser } from "../src/render/files";
import { renderCityReport } from "../src/render/cityReport";
import { member, organisation } from "./helpers";
import { issue, setUpReceipts } from "./receiptHelpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeAll(async () => {
  org = await organisation();
  await setUpReceipts(org.admin);
  await issue(org.admin, { receivedFrom: "Asha One", place: "सागवाड़ा", amountPaise: 500_00, paymentReceivedBy: RECEIVERS[2] });
  // The same city, stored with the single-letter form of "ड़".
  await issue(org.admin, { receivedFrom: "Ravi Two", place: "सागवाड़ा".replace("\u0921\u093C", "\u095C"), amountPaise: 1_000_50 });
  const cancelled = await issue(org.admin, { receivedFrom: "Bina Three", place: "सागवाड़ा", amountPaise: 9_000_00 });
  await org.admin.post(`/receipts/${cancelled.id}/cancel`, { reason: "Test" }).expect(200);
  await issue(org.admin, { receivedFrom: "Other City", place: "उदयपुर" });
  await issue(org.admin, { receivedFrom: "No Place" });
});
afterAll(closeBrowser);

const url = (path: string, query: Record<string, string>) => `${path}?${new URLSearchParams(query)}`;

it("lists one city's receipts and totals them without cancelled ones", async () => {
  const list = async (query: Record<string, string>) => {
    const { items, total, issuedPaise } = (await org.admin.get(url("/receipts", query)).expect(200)).body as ReceiptListPage;
    return { names: items.map((item) => item.receivedFrom), total, issuedPaise };
  };
  expect(await list({ city: "सागवाड़ा" })).toEqual({ names: ["Bina Three", "Ravi Two", "Asha One"], total: 3, issuedPaise: 1_500_50 });
  // The total covers every page.
  expect(await list({ city: "सागवाड़ा", pageSize: "1" })).toEqual({ names: ["Bina Three"], total: 3, issuedPaise: 1_500_50 });
  expect(await list({ city: "सागवाड़ा", status: "CANCELLED" })).toEqual({ names: ["Bina Three"], total: 1, issuedPaise: 0 });
  expect(await list({ city: "-" })).toMatchObject({ names: ["No Place"] });
  expect(await list({ city: ".*" })).toEqual({ names: [], total: 0, issuedPaise: 0 });
  expect(await list({ receivedBy: RECEIVERS[2] })).toMatchObject({ names: ["Asha One"], issuedPaise: 500_00 });
  expect((await list({ receivedBy: RECEIVERS[0], city: "सागवाड़ा" })).names).toEqual(["Bina Three", "Ravi Two"]);
  await org.admin.get(url("/receipts", { receivedBy: "someone" })).expect(400);
  const cities = (await org.admin.get("/receipts/cities").expect(200)).body as string[];
  expect(cities).toHaveLength(2);
});

it("makes the same table as an A4 PDF, for admins only", async () => {
  const path = url("/receipts/city-report/pdf", { city: "सागवाड़ा" });
  const res = await org.admin.get(path).buffer(true).responseType("blob").expect(200);
  const pdf = await getDocument({ data: new Uint8Array(res.body as Buffer), verbosity: 0 }).promise;
  const page = await pdf.getPage(1);
  expect(page.view.map(Math.round)).toEqual([0, 0, 595, 842]);
  const text = (await page.getTextContent()).items.map((item) => ("str" in item ? item.str : "")).join(" ");
  for (const shown of ["Asha One", "Ravi Two", "Bina Three", "1,500.50"]) expect(text).toContain(shown);
  for (const hidden of ["Other City", "No Place", RECEIVERS[2]]) expect(text).not.toContain(hidden);
  await org.admin.get("/receipts/city-report/pdf").expect(400);
  const user = await member(org.admin);
  await user.client.get(path).expect(403);
  await user.client.get("/receipts/cities").expect(403);
});

it("escapes everything it prints", () => {
  const evil = "<script>x</script>";
  const page = renderCityReport({ organisationName: evil, city: evil, status: undefined, search: evil, receipts: [], issuedPaise: 0 });
  expect(page).not.toContain("<script>");
});
