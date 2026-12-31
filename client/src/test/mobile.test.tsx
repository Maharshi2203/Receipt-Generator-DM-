import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { ReceiptFrame } from "../components/ReceiptFrame";
import { undoTextScale } from "../lib/textScale";
import { mockApi, renderApp, signedIn } from "./render";

const empty = () => ({ body: { items: [], total: 0, page: 1, pageSize: 20 } });

it("opens the phone menu, moves to a page and closes it", async () => {
  mockApi({ "GET /auth/me": () => ({ body: signedIn("ADMIN") }), "GET /receipts": empty, "GET /receipts/cities": () => ({ body: [] }), "GET /users": empty });
  renderApp("/receipts");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await userEvent.click(await screen.findByRole("button", { name: "Open menu" }));
  const menu = screen.getByRole("dialog", { name: "Menu" });
  expect(within(menu).getByText(/asha · Admin/)).toBeInTheDocument();
  await userEvent.click(within(menu).getByRole("link", { name: "Users" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Users" })).toBeInTheDocument();
});

it("closes the menu from the backdrop but not from inside it, and signs out from it", async () => {
  const calls = mockApi({
    "GET /auth/me": () => ({ body: signedIn("USER") }),
    "GET /receipts/mine": empty,
    "POST /auth/logout": () => ({ status: 204 }),
  });
  renderApp("/receipts");
  const open = await screen.findByRole("button", { name: "Open menu" });
  await userEvent.click(open);
  const menu = screen.getByRole("dialog", { name: "Menu" });
  expect(within(menu).queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
  await userEvent.click(within(menu).getByText("Asha Patel"));
  expect(menu).toBeVisible();
  await userEvent.click(menu);
  expect(menu).not.toBeVisible();
  await userEvent.click(open);
  await userEvent.click(within(menu).getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(calls).toContain("POST /auth/logout"));
});

it("previews a receipt as an image inside the app", async () => {
  URL.createObjectURL = vi.fn(() => "blob:receipt");
  URL.revokeObjectURL = vi.fn();
  const { rerender, unmount } = render(<ReceiptFrame html="<p>receipt</p>" title="Receipt #0001" />);
  await userEvent.click(screen.getByRole("button", { name: "Preview" }));
  const preview = screen.getByRole("dialog", { name: "Receipt #0001, preview" });
  // Until the image is ready, the drawing is shown.
  expect(within(preview).getByTitle("Receipt #0001, preview")).toBeInTheDocument();
  rerender(<ReceiptFrame html="<p>receipt</p>" title="Receipt #0001" image={new Blob(["png"])} />);
  expect(within(preview).getByRole("img", { name: "Receipt #0001" })).toHaveAttribute("src", "blob:receipt");
  expect(screen.queryByTitle("Receipt #0001")).not.toBeInTheDocument();
  await userEvent.click(within(preview).getByRole("button", { name: "Zoom in" }));
  expect(within(preview).getByRole("button", { name: "Zoom out" })).toBeInTheDocument();
  await userEvent.click(within(preview).getByRole("button", { name: "Close preview" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:receipt");
});

it("keeps the receipt's text the same size on phones that enlarge text", () => {
  const page = '<style>.a{font-size:26px;line-height:52px;height:52px}</style><p style="font-size:13px">x</p>';
  expect(undoTextScale(page, { font: 1, line: 1 })).toBe(page);
  expect(undoTextScale(page, { font: 1.3, line: 1.3 })).toBe(
    '<style>.a{font-size:20px;line-height:40px;height:52px}</style><p style="font-size:10px">x</p>',
  );
});

it("offers to load again instead of going blank when a page fails", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const Broken = () => {
    throw new Error("broken");
  };
  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>,
  );
  expect(screen.getByRole("button", { name: "Load again" })).toBeInTheDocument();
  vi.restoreAllMocks();
});
