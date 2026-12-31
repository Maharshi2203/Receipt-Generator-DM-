import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import type { ReceiptDto, ReceiptListItem } from "@receipt/shared";
import { failure, mockApi, renderApp, signedIn, type Handler } from "./render";

const item: ReceiptListItem = {
  id: "c".repeat(24),
  number: "#0007",
  status: "CANCELLED",
  date: "2026-10-21",
  receivedFrom: "सीता देवी",
  amountPaise: 1_71_000_00,
  paymentMethod: "CASH",
  linked: true,
};
const receipt: ReceiptDto = {
  id: item.id,
  number: item.number,
  status: item.status,
  date: item.date,
  title: "SHRIMATI",
  receivedFrom: item.receivedFrom,
  relation: null,
  relativeName: null,
  place: null,
  amountPaise: item.amountPaise,
  amountInWords: "",
  paymentMethod: item.paymentMethod,
  referenceNumber: null,
  paymentReceivedBy: null,
  note: null,
  organisationName: "Test Samaj",
  issuedAt: "2026-10-21T06:00:00.000Z",
  cancelledAt: "2026-10-22T06:00:00.000Z",
};
const mine = (items: ReceiptListItem[], total = items.length): Handler => () => ({ body: { items, total, page: 1, pageSize: 20 } });
const base: Record<string, Handler> = { "GET /auth/me": () => ({ body: signedIn("USER") }), "GET /receipts/mine": mine([item]) };

it("opens on the person's receipts, and one can be viewed and downloaded but not changed or shared", async () => {
  const path = `GET /receipts/${item.id}`;
  const calls = mockApi({
    ...base,
    [path]: () => ({ body: receipt }),
    [`${path}/html`]: () => ({ body: "<p>receipt</p>" }),
    [`${path}/png`]: () => ({ body: "png" }),
    [`${path}/pdf`]: () => ({ body: "pdf" }),
  });
  renderApp("/");
  await userEvent.click(await screen.findByRole("link", { name: /सीता देवी/ }));
  expect(await screen.findByRole("heading", { name: "Receipt #0007" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled());
  expect(screen.getByRole("button", { name: "Download PNG" })).toBeEnabled();
  for (const name of [/share/i, /cancel receipt/i, /link to an account/i]) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
  for (const name of [/reissue/i, /whatsapp/i]) expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("link", { name: "Back" }));
  expect(await screen.findByRole("heading", { name: "My receipts" })).toBeInTheDocument();
  expect(calls).not.toContain("GET /receipts");
});

it("explains an empty list", async () => {
  mockApi({ ...base, "GET /receipts/mine": mine([]) });
  renderApp("/receipts");
  expect(await screen.findByText("No receipts yet")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "New receipt" })).not.toBeInTheDocument();
});

it("moves between pages", async () => {
  const pages: (string | null)[] = [];
  mockApi({
    ...base,
    "GET /receipts/mine": (_body, url) => {
      pages.push(url.searchParams.get("page"));
      return { body: { items: [item], total: 25, page: Number(url.searchParams.get("page")), pageSize: 20 } };
    },
  });
  renderApp("/receipts");
  await userEvent.click(await screen.findByRole("button", { name: /next/i }));
  await waitFor(() => expect(pages).toEqual(["1", "2"]));
});

it("shows an error with a retry", async () => {
  let broken = true;
  mockApi({ ...base, "GET /receipts/mine": (...args) => (broken ? failure(400, "BAD", "Could not load.") : mine([item])(...args)) });
  renderApp("/receipts");
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load.");
  broken = false;
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("सीता देवी")).toBeInTheDocument();
});
