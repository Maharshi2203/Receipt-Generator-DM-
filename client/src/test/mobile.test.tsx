import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { ReceiptFrame } from "../components/ReceiptFrame";
import { mockApi, renderApp, signedIn } from "./render";

const empty = () => ({ body: { items: [], total: 0, page: 1, pageSize: 20 } });

it("opens the phone menu, moves to a page and closes it", async () => {
  mockApi({ "GET /auth/me": () => ({ body: signedIn("ADMIN") }), "GET /receipts": empty, "GET /users": empty });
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

it("shows a small receipt at full size and back", async () => {
  render(<ReceiptFrame html="<p>receipt</p>" title="Receipt #0001" />);
  await userEvent.click(screen.getByRole("button", { name: "View full size" }));
  expect(screen.getByRole("group", { name: "Receipt #0001, full size" })).toBeInTheDocument();
  expect(screen.getByTitle("Receipt #0001")).toHaveStyle({ transform: "scale(1)" });
  await userEvent.click(screen.getByRole("button", { name: "Fit to screen" }));
  expect(screen.queryByRole("group")).not.toBeInTheDocument();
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
