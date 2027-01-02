import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { failure, mockApi, signedIn, renderApp } from "./render";

const noReceipts = { "GET /receipts/mine": () => ({ body: { items: [], total: 0, page: 1, pageSize: 20 } }) };

async function fillLogin(username: string, password: string) {
  await userEvent.type(await screen.findByLabelText("Username"), username);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("sign-in page", () => {
  it("asks only for a username and password, and links to sign-up", async () => {
    mockApi({});
    const { container } = renderApp("/login");
    await screen.findByLabelText("Username");
    expect(container.querySelectorAll("input, select")).toHaveLength(2);
    await userEvent.click(screen.getByRole("link", { name: "Sign up" }));
    expect(await screen.findByLabelText(/^WhatsApp number/)).toBeInTheDocument();
  });

  it("checks the form before contacting the server", async () => {
    const calls = mockApi({});
    renderApp("/login");
    await fillLogin("a", "secret");
    expect(screen.getByText("Enter at least 2 characters")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toHaveFocus();
    expect(calls).not.toContain("POST /auth/login");
  });

  it("signs in with any kind of username and opens the right page", async () => {
    let sent: unknown;
    mockApi({
      ...noReceipts,
      "POST /auth/login": (body) => {
        sent = body;
        return { body: signedIn("USER") };
      },
    });
    renderApp("/login");
    await fillLogin("Asha Patel", "correct-horse-9");
    expect(await screen.findByRole("heading", { name: "My receipts" })).toBeInTheDocument();
    expect(sent).toEqual({ username: "asha patel", password: "correct-horse-9" });
  });

  it("shows the server's reason when sign-in fails", async () => {
    mockApi({ "POST /auth/login": () => failure(401, "BAD_CREDENTIALS", "Username or password is incorrect.") });
    renderApp("/login");
    await fillLogin("asha", "wrong-password");
    expect(await screen.findByRole("alert")).toHaveTextContent("Username or password is incorrect.");
  });
});

it("signs up with the details a receipt needs and goes straight in", async () => {
  let sent: unknown;
  mockApi({
    ...noReceipts,
    "GET /auth/cities": () => ({ body: ["Bhiluda", "Sagwara"] }),
    "POST /auth/signup": (body) => {
      sent = body;
      return { status: 201, body: signedIn("USER") };
    },
  });
  renderApp("/signup");
  await screen.findByRole("option", { name: "Sagwara" });
  await userEvent.click(screen.getByRole("button", { name: "Sign up" }));
  expect(screen.getByText("Select a title")).toBeInTheDocument();
  expect(screen.getByText("Select your city")).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText(/^Title/), "SHRIMATI");
  await userEvent.type(screen.getByLabelText(/^Full name/), "आशा पटेल");
  await userEvent.selectOptions(screen.getByLabelText(/^City/), "other");
  await userEvent.type(screen.getByLabelText(/^City name/), "Surat");
  await userEvent.type(screen.getByLabelText(/^WhatsApp number/), "9876543210");
  await userEvent.type(screen.getByLabelText(/^Username/), "Asha Patel");
  await userEvent.type(screen.getByLabelText(/^Password/), "correct-horse-9");
  await userEvent.click(screen.getByRole("button", { name: "Sign up" }));
  expect(await screen.findByRole("heading", { name: "My receipts" })).toBeInTheDocument();
  expect(sent).toEqual({
    title: "SHRIMATI",
    name: "आशा पटेल",
    relation: null,
    relativeName: null,
    city: "Surat",
    phone: "+919876543210",
    username: "asha patel",
    password: "correct-horse-9",
  });
});

describe("activation page", () => {
  const token = "t".repeat(43);

  it("sets a password and returns to sign-in", async () => {
    let sent: unknown;
    mockApi({
      "POST /auth/activation/check": () => ({
        body: { name: "Asha", username: "asha" },
      }),
      "POST /auth/activation/complete": (body) => {
        sent = body;
        return { status: 204 };
      },
    });
    renderApp(`/activate#token=${token}`);
    await userEvent.type(await screen.findByLabelText("New password"), "correct-horse-9");
    await userEvent.type(screen.getByLabelText("Type it again"), "different");
    await userEvent.click(screen.getByRole("button", { name: "Save password" }));
    expect(screen.getByText("The passwords do not match")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Type it again"));
    await userEvent.type(screen.getByLabelText("Type it again"), "correct-horse-9");
    await userEvent.click(screen.getByRole("button", { name: "Save password" }));
    expect(await screen.findByText(/Your password is set/)).toBeInTheDocument();
    expect(sent).toEqual({ token, password: "correct-horse-9" });
  });

  it("explains a used or expired link", async () => {
    mockApi({ "POST /auth/activation/check": () => failure(400, "INVALID_LINK", "Used") });
    renderApp(`/activate#token=${token}`);
    expect(await screen.findByRole("heading", { name: "This link does not work" })).toBeInTheDocument();
  });
});
