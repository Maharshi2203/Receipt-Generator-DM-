import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReceiptDto } from "@receipt/shared";
import { failure, mockApi, renderApp, signedIn, type Handler } from "./render";

const receipt: ReceiptDto = {
  id: "c".repeat(24),
  number: "#0007",
  status: "ISSUED",
  date: "2026-10-21",
  title: "SHRIMATI",
  receivedFrom: "सीता देवी",
  relation: null,
  relativeName: null,
  place: null,
  amountPaise: 1_71_000_00,
  amountInWords: "",
  paymentMethod: "CASH",
  referenceNumber: null,
  note: null,
  organisationName: "Test Samaj",
  issuedAt: "2026-10-21T06:00:00.000Z",
  cancelledAt: null,
  admin: {
    linkedUser: null,
    recipientPhone: "+919812345678",
    paymentReceivedBy: null,
    slipPhotoId: null,
    issuedBy: "Asha Patel",
    pastRecord: false,
    cancelReason: null,
    cancelledBy: null,
    replaces: null,
    replacedBy: null,
  },
};
const path = `GET /receipts/${receipt.id}`;
const routes: Record<string, Handler> = {
  "GET /auth/me": () => ({ body: signedIn("ADMIN") }),
  [path]: () => ({ body: receipt }),
  [`${path}/html`]: () => ({ body: "<p>receipt</p>" }),
  [`${path}/png`]: () => ({ body: "png" }),
  [`${path}/pdf`]: () => ({ body: "pdf" }),
};

let downloads: string[];
const open = vi.fn();

beforeEach(() => {
  downloads = [];
  open.mockReset();
  vi.stubGlobal("open", open);
  URL.createObjectURL = () => "blob:file";
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "canShare");
});

function allowSharing(share: (data: ShareData) => Promise<void>) {
  Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
  Object.defineProperty(navigator, "share", { configurable: true, value: share });
}
async function press(name: string) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}

it("downloads the PNG and the PDF", async () => {
  mockApi(routes);
  renderApp(`/receipts/${receipt.id}`);
  await press("Download PNG");
  await press("Download PDF");
  expect(downloads).toEqual(["Receipt-0007.png", "Receipt-0007.pdf"]);
});

it("shares a file that was loaded before the tap", async () => {
  const shared: ShareData[] = [];
  allowSharing(async (data) => void shared.push(data));
  const calls = mockApi(routes);
  renderApp(`/receipts/${receipt.id}`);
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([`${path}/png`, `${path}/pdf`])));
  const before = calls.length;
  await press("Share image");
  await press("Share PDF");
  expect(shared.map((data) => data.files?.[0]?.name)).toEqual(["Receipt-0007.png", "Receipt-0007.pdf"]);
  expect(calls).toHaveLength(before);
  expect(downloads).toEqual([]);
  expect(open).not.toHaveBeenCalled();
});

it("without file sharing, downloads the file and opens the WhatsApp chat", async () => {
  mockApi(routes);
  renderApp(`/receipts/${receipt.id}`);
  await press("Share PDF");
  expect(downloads).toEqual(["Receipt-0007.pdf"]);
  const url = new URL(open.mock.calls[0]![0] as string);
  expect(url.origin + url.pathname).toBe("https://wa.me/919812345678");
  expect(url.searchParams.get("text")).toBe("Receipt #0007 for ₹1,71,000 from Test Samaj");
  expect(screen.getByText(/attach that file/)).toBeInTheDocument();
});

it("does nothing more when the share sheet is closed, and falls back when sharing fails", async () => {
  let reason = "AbortError";
  allowSharing(() => Promise.reject(new DOMException("No", reason)));
  mockApi(routes);
  renderApp(`/receipts/${receipt.id}`);
  await press("Share image");
  expect(downloads).toEqual([]);
  reason = "NotAllowedError";
  await press("Share image");
  await waitFor(() => expect(downloads).toEqual(["Receipt-0007.png"]));
  expect(screen.getByText(/attach that file/)).toBeInTheDocument();
});

it("offers another try when a file cannot be prepared", async () => {
  let broken = true;
  mockApi({
    ...routes,
    [`${path}/pdf`]: () => (broken ? failure(400, "BAD", "The file could not be made.") : { body: "pdf" }),
  });
  renderApp(`/receipts/${receipt.id}`);
  expect(await screen.findByText("The file could not be made.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
  broken = false;
  await press("Prepare the files again");
  await press("Download PDF");
  expect(downloads).toEqual(["Receipt-0007.pdf"]);
});

it("does not claim a download when neither sharing nor saving worked", async () => {
  allowSharing(() => Promise.reject(new DOMException("No", "NotAllowedError")));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
    throw new Error("No space left");
  });
  mockApi(routes);
  renderApp(`/receipts/${receipt.id}`);
  await press("Share PDF");
  expect(await screen.findByText(/could not be saved/)).toBeInTheDocument();
  expect(screen.queryByText(/attach that file/)).not.toBeInTheDocument();
});
