import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { UserDto } from "@receipt/shared";
import { failure, mockApi, signedIn, renderApp } from "./render";

const user: UserDto = {
  id: "b".repeat(24),
  name: "Ramesh Shah",
  username: "ramesh",
  phone: "+919812345678",
  role: "USER",
  status: "ACTIVE",
  createdAt: "2026-12-01T00:00:00.000Z",
  title: null,
  relation: null,
  relativeName: null,
  city: null,
};
const activation = {
  url: "http://localhost:5173/activate#token=abc",
  expiresAt: "2026-12-31T06:30:00.000Z",
};
const list = (items: UserDto[]) => () => ({ body: { items, total: items.length, page: 1, pageSize: 20 } });
const admin = { "GET /auth/me": () => ({ body: signedIn("ADMIN") }) };

describe("who sees what", () => {
  it("sends guests to the sign-in page", async () => {
    mockApi({});
    renderApp("/users");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });

  it("keeps users out of admin pages without requesting admin data", async () => {
    const calls = mockApi({ "GET /auth/me": () => ({ body: signedIn("USER") }), "GET /receipts/mine": list([]) });
    renderApp("/users");
    expect(await screen.findByRole("heading", { name: "My receipts" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
    expect(calls).not.toContain("GET /users");
  });

  it("renews an expired session once and carries on", async () => {
    let expired = true;
    const calls = mockApi({
      ...admin,
      "GET /users": () => (expired ? failure(401, "UNAUTHENTICATED", "Please sign in.") : list([user])()),
      "POST /auth/refresh": () => {
        expired = false;
        return { status: 204 };
      },
    });
    renderApp("/users");
    expect(await screen.findByText("Ramesh Shah")).toBeInTheDocument();
    expect(calls.filter((call) => call === "POST /auth/refresh")).toHaveLength(1);
  });

  it("returns to sign-in when the session is over", async () => {
    mockApi({ ...admin });
    renderApp("/users");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("users page", () => {
  it("adds a user and offers the link on WhatsApp", async () => {
    mockApi({
      ...admin,
      "GET /users": list([]),
      "POST /users": () => ({ status: 201, body: { user, activation } }),
    });
    renderApp("/users");
    expect(await screen.findByText("No one matches")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add user" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Name"), "Ramesh Shah");
    await userEvent.type(within(dialog).getByLabelText("Username"), "ramesh");
    await userEvent.type(within(dialog).getByLabelText("Phone number"), "9812345678");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add and create link" }));
    const link = await screen.findByRole("link", { name: "Send on WhatsApp" });
    const target = new URL(link.getAttribute("href")!);
    expect(target.origin + target.pathname).toBe("https://wa.me/919812345678");
    expect(target.searchParams.get("text")).toContain(activation.url);
    expect(target.searchParams.get("text")).toContain("username: ramesh");
  });

  it("shows a taken phone beside the field", async () => {
    mockApi({
      ...admin,
      "GET /users": list([]),
      "POST /users": () => failure(409, "CONFLICT", "Taken", { phone: "Already in use" }),
    });
    renderApp("/users");
    await userEvent.click(await screen.findByRole("button", { name: "Add user" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Name"), "Ramesh Shah");
    await userEvent.type(within(dialog).getByLabelText("Username"), "ramesh");
    await userEvent.type(within(dialog).getByLabelText("Phone number"), "9812345678");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add and create link" }));
    expect(await within(dialog).findByText("Already in use")).toBeInTheDocument();
  });

  it("asks before deactivating", async () => {
    const calls = mockApi({
      ...admin,
      "GET /users": list([user]),
      [`POST /users/${user.id}/deactivate`]: () => ({ body: { ...user, status: "INACTIVE" } }),
    });
    renderApp("/users");
    await userEvent.click(await screen.findByRole("button", { name: "Deactivate Ramesh Shah" }));
    expect(calls).not.toContain(`POST /users/${user.id}/deactivate`);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Deactivate" }));
    expect(calls).toContain(`POST /users/${user.id}/deactivate`);
  });

  it("shows an error with a retry", async () => {
    let broken = true;
    mockApi({
      ...admin,
      "GET /users": () => (broken ? failure(400, "BAD", "The list could not be loaded.") : list([user])()),
    });
    renderApp("/users");
    expect(await screen.findByRole("alert")).toHaveTextContent("The list could not be loaded.");
    broken = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ramesh Shah")).toBeInTheDocument();
  });
});
