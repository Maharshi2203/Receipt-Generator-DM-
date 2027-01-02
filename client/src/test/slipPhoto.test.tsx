import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mockApi, renderApp, signedIn } from "./render";

vi.mock("../lib/photo", async (original) => ({
  ...(await original<typeof import("../lib/photo")>()),
  shrinkPhoto: async () => new Blob(["small"], { type: "image/jpeg" }),
}));

const ID = "d".repeat(24);
let calls: string[];
const sent: Record<string, unknown>[] = [];

beforeEach(() => {
  sent.length = 0;
  URL.createObjectURL = () => "blob:photo";
  URL.revokeObjectURL = () => {};
  const fetchCalls = mockApi({
    "GET /auth/me": () => ({ body: signedIn("ADMIN") }),
    "GET /settings": () => ({ body: { name: "Test", missing: [], images: {} } }),
    "GET /members": () => ({ body: [] }),
    "POST /receipts/preview": (body) => (sent.push(body as Record<string, unknown>), { body: "<p>preview</p>" }),
  });
  calls = fetchCalls;
  const answer = globalThis.fetch;
  // The photo is sent as a file, which the shared fake server would try to read as JSON.
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    if (!input.endsWith("/receipts/slip-photos")) return answer(input, init);
    calls.push("PHOTO");
    return Response.json({ id: ID }, { status: 201 });
  });
});
afterEach(() => {
  delete (HTMLInputElement.prototype as { capture?: string }).capture;
});

const onPhone = () => Object.defineProperty(HTMLInputElement.prototype, "capture", { value: "", configurable: true, writable: true });
const choose = (age: number) =>
  fireEvent.change(screen.getByLabelText("Slip photo from the camera"), {
    target: { files: [new File(["photo"], "slip.jpg", { type: "image/jpeg", lastModified: Date.now() - age })] },
  });

it("opens the camera and sends the photo with the receipt", async () => {
  onPhone();
  renderApp("/receipts/new");
  await userEvent.click(await screen.findByRole("button", { name: /Take photo/ }));
  expect(screen.getByLabelText("Slip photo from the camera").outerHTML).toMatch(/accept="image\/\*".*capture="environment"|capture="environment".*accept="image\/\*"/);
  choose(0);
  expect(await screen.findByRole("img", { name: "Payment slip" })).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Received from"), "राम शर्मा");
  await userEvent.type(screen.getByLabelText("Amount in rupees"), "500");
  await userEvent.selectOptions(screen.getByLabelText("Payment received by"), "कौशिकभाई");
  await userEvent.click(screen.getByRole("button", { name: /^Preview receipt/ }));
  await vi.waitFor(() => expect(sent[0]).toMatchObject({ slipPhotoId: ID }));
});

it("refuses an old photo from the gallery", async () => {
  onPhone();
  renderApp("/receipts/new");
  await userEvent.click(await screen.findByRole("button", { name: /Take photo/ }));
  choose(60 * 60 * 1000);
  expect(await screen.findByRole("alert")).toHaveTextContent("Gallery photos are not accepted");
  expect(calls).not.toContain("PHOTO");
});

it("offers no file picker where there is no phone camera", async () => {
  renderApp("/receipts/new");
  expect(await screen.findByText("Open the app on a phone to take this photo.")).toBeInTheDocument();
  expect(screen.queryByLabelText("Slip photo from the camera")).toBeNull();
});
