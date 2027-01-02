import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RECEIVERS, todayInIndia, type MemberDto, type ReceiptDto, type SettingsDto } from "@receipt/shared";
import { failure, mockApi, signedIn, renderApp, type Handler } from "./render";

const settings: SettingsDto = {
  invocation: "॥ श्री ॥",
  name: "Test Samaj",
  contactNumbers: "",
  purposeLine: "प्राप्त हुए।",
  images: { "left-emblem": false, "right-emblem": false, signature: true },
  missing: [],
};
const receipt: ReceiptDto = {
  id: "c".repeat(24),
  number: "#0007",
  status: "ISSUED",
  date: "2026-10-21",
  title: "SHRIMATI",
  receivedFrom: "सीता देवी",
  relation: null,
  relativeName: null,
  place: "सागवाड़ा",
  amountPaise: 1_71_000_50,
  amountInWords: "",
  paymentMethod: "UPI",
  referenceNumber: "TXN77",
  note: null,
  organisationName: "Test Samaj",
  issuedAt: "2026-10-21T06:00:00.000Z",
  cancelledAt: null,
  admin: {
    linkedUser: null,
    recipientPhone: null,
    paymentReceivedBy: `${RECEIVERS[1]} (pct)`,
    slipPhotoId: null,
    issuedBy: "Asha Patel",
    pastRecord: false,
    cancelReason: null,
    cancelledBy: null,
    replaces: null,
    replacedBy: null,
  },
};
const chooseReceiver = () => userEvent.selectOptions(screen.getByLabelText("Payment received by"), RECEIVERS[2]);
const html = (text: string): ReturnType<Handler> => ({ body: `<p>${text}</p>` });
const base: Record<string, Handler> = {
  "GET /auth/me": () => ({ body: signedIn("ADMIN") }),
  "GET /settings": () => ({ body: settings }),
  "GET /members": () => ({ body: [] }),
  "GET /settings/preview": () => html("sample"),
  "POST /receipts/preview": () => html("preview"),
  [`GET /receipts/${receipt.id}`]: () => ({ body: receipt }),
  [`GET /receipts/${receipt.id}/html`]: () => html("receipt"),
  [`GET /receipts/${receipt.id}/png`]: () => ({ body: "png" }),
  [`GET /receipts/${receipt.id}/pdf`]: () => ({ body: "pdf" }),
};

describe("new receipt", () => {
  it("previews first, then issues once with paise and one key", async () => {
    const sent: Record<string, unknown>[] = [];
    let fail = true;
    const calls = mockApi({
      ...base,
      "POST /receipts": (body) => {
        sent.push(body as Record<string, unknown>);
        if (fail) return failure(409, "CONFLICT", "Please try again.");
        return { status: 201, body: receipt };
      },
    });
    renderApp("/receipts/new");
    expect(await screen.findByLabelText(/One-time recipient/)).toBeChecked();
    await userEvent.type(screen.getByLabelText("Received from"), "राम शर्मा");
    await userEvent.type(screen.getByLabelText("Amount in rupees"), "1,71,000.50");
    await userEvent.click(screen.getByRole("button", { name: /^Preview receipt/ }));
    expect(screen.getByText("Select who received the payment")).toBeInTheDocument();
    expect(calls).not.toContain("POST /receipts/preview");
    await chooseReceiver();
    await userEvent.click(screen.getByRole("button", { name: /^Preview receipt/ }));
    const frame = await screen.findByTitle("Receipt preview");
    expect(frame).toHaveAttribute("sandbox", "");
    expect(calls).not.toContain("POST /receipts");
    await userEvent.click(screen.getByRole("button", { name: /^Issue receipt/ }));
    expect(await screen.findByText("Please try again.")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: /^Issue receipt/ }));
    expect(await screen.findByRole("heading", { name: "Receipt #0007" })).toBeInTheDocument();
    expect(sent[0]).toMatchObject({ receivedFrom: "राम शर्मा", amountPaise: 1_71_000_50, date: todayInIndia(), userId: null, paymentReceivedBy: RECEIVERS[2], note: "सहयोग राशि" });
    expect(sent[1]).toEqual(sent[0]);
  });

  describe("with a member list", () => {
    const members: MemberDto[] = [
      { id: "1", name: "अमर वर्मा", title: "SHRIMAN", city: "नगर एक" },
      { id: "2", name: "गीता वर्मा", title: "SHRIMATI", city: "नगर एक" },
      { id: "3", name: "मोहन गुप्ता", title: "SHRIMAN", city: "नगर दो" },
      { id: "4", name: "रीना गुप्ता", title: null, city: null },
    ];
    const names = () => screen.queryAllByRole("option").filter((o) => o.closest("[role=listbox]")).map((o) => o.textContent);
    const place = () => new FormData(document.querySelector("form")!).get("place");
    const open = async (extra: Record<string, Handler> = {}) => {
      mockApi({ ...base, "GET /members": () => ({ body: members }), ...extra });
      renderApp("/receipts/new");
      return userEvent.selectOptions(await screen.findByLabelText("City"), "नगर एक");
    };

    it("shows only the chosen city's members and fills in the receipt", async () => {
      let sent: unknown;
      await open({ "POST /receipts/preview": (body) => ((sent = body), html("preview")) });
      expect(names()).toEqual(["अमर वर्मा", "गीता वर्मा"]);
      await userEvent.click(screen.getByRole("option", { name: "गीता वर्मा" }));
      expect(names()).toEqual([]);
      await userEvent.type(screen.getByLabelText("Amount in rupees"), "100");
      await chooseReceiver();
      await userEvent.click(screen.getByRole("button", { name: /^Preview receipt/ }));
      await screen.findByTitle("Receipt preview");
      expect(sent).toMatchObject({ receivedFrom: "गीता वर्मा", title: "SHRIMATI", place: "नगर एक", userId: null });
    });

    it("clears the member when the city changes, and leaves an unknown title to the admin", async () => {
      await open();
      await userEvent.click(screen.getByRole("option", { name: "अमर वर्मा" }));
      await userEvent.selectOptions(screen.getByLabelText("City"), "नगर दो");
      expect(screen.getByLabelText("Received from")).toHaveValue("");
      expect(place()).toBe("नगर दो");
      expect(names()).toEqual(["मोहन गुप्ता"]);
      await userEvent.selectOptions(screen.getByLabelText("City"), "-");
      expect(names()).toEqual(["रीना गुप्ता"]);
      await userEvent.click(screen.getByRole("option", { name: "रीना गुप्ता" }));
      expect(screen.getByLabelText("Title")).toHaveValue("");
      expect(place()).toBe("");
      await userEvent.click(screen.getByRole("button", { name: /^Preview receipt/ }));
      expect(screen.getByText("Select a title")).toBeInTheDocument();
    });

    it("searches by typing, works from the keyboard and still accepts any other name", async () => {
      await open();
      const name = screen.getByLabelText("Received from");
      await userEvent.type(name, "गी");
      expect(names()).toEqual(["गीता वर्मा"]);
      await userEvent.keyboard("{ArrowDown}{Enter}");
      expect(name).toHaveValue("गीता वर्मा");
      await userEvent.clear(name);
      await userEvent.type(name, "नया नाम");
      expect(names()).toEqual([]);
      expect(name).toHaveValue("नया नाम");
      await userEvent.selectOptions(screen.getByLabelText("City"), "");
      await userEvent.clear(name);
      expect(names()).toEqual([]);
      await userEvent.type(name, "गुप्ता");
      expect(names()).toEqual(["मोहन गुप्तानगर दो", "रीना गुप्ता"]);
      await userEvent.click(screen.getByRole("option", { name: /मोहन गुप्ता/ }));
      expect(screen.getByLabelText("City")).toHaveValue("नगर दो");
      expect(place()).toBe("नगर दो");
    });

    it("works without the list when it cannot be loaded", async () => {
      mockApi({ ...base, "GET /members": () => failure(400, "BAD", "No") });
      renderApp("/receipts/new");
      expect(await screen.findByLabelText("Received from")).toBeInTheDocument();
      expect(screen.getByLabelText("City")).toBeDisabled();
      expect(screen.getByText("No member list yet")).toBeInTheDocument();
    });
  });

  it("requires a person when the receipt is for an account", async () => {
    const calls = mockApi(base);
    renderApp("/receipts/new");
    await userEvent.click(await screen.findByLabelText(/Has an account/));
    await userEvent.type(screen.getByLabelText("Received from"), "राम शर्मा");
    await userEvent.type(screen.getByLabelText("Amount in rupees"), "100");
    await userEvent.click(screen.getByRole("button", { name: /^Preview receipt/ }));
    expect(screen.getByText("Select the person")).toBeInTheDocument();
    expect(screen.getByLabelText("Find the person")).toHaveFocus();
    await userEvent.click(screen.getByLabelText(/One-time recipient/));
    await userEvent.clear(screen.getByLabelText("Amount in rupees"));
    await userEvent.click(screen.getByRole("button", { name: /^Preview receipt/ }));
    expect(screen.getByLabelText("Amount in rupees")).toHaveFocus();
    expect(calls).not.toContain("POST /receipts/preview");
  });

  it("links by account and offers the account name", async () => {
    let sent: unknown;
    const ravi = { id: "d".repeat(24), name: "Ravi", phone: "+919812345678", role: "USER", status: "ACTIVE", createdAt: "" };
    mockApi({
      ...base,
      "GET /users": () => ({ body: { items: [ravi], total: 1, page: 1, pageSize: 6 } }),
      "POST /receipts/preview": (body) => {
        sent = body;
        return html("preview");
      },
    });
    renderApp("/receipts/new");
    await userEvent.click(await screen.findByLabelText(/Has an account/));
    await userEvent.type(screen.getByLabelText("Find the person"), "rav");
    await userEvent.click(await screen.findByRole("button", { name: /Ravi/ }));
    expect(screen.getByLabelText("Received from")).toHaveValue("Ravi");
    await userEvent.type(screen.getByLabelText("Amount in rupees"), "100");
    await chooseReceiver();
    await userEvent.click(screen.getByRole("button", { name: /^Preview receipt/ }));
    await screen.findByTitle("Receipt preview");
    expect(sent).toMatchObject({ userId: ravi.id, receivedFrom: "Ravi" });
  });

  it("fills in what the person gave at sign-up, and clears it for someone else", async () => {
    const common = { role: "USER", status: "ACTIVE", createdAt: "" };
    const asha = { ...common, id: "d".repeat(24), name: "आशा पटेल", phone: "+919812345678", title: "SHRIMATI", relation: "WIFE", relativeName: "रमेश पटेल", city: "Surat" };
    const ravi = { ...common, id: "e".repeat(24), name: "Ravi", phone: "+919812345679", title: null, relation: null, relativeName: null, city: null };
    mockApi({ ...base, "GET /users": () => ({ body: { items: [asha, ravi], total: 2, page: 1, pageSize: 6 } }) });
    renderApp("/receipts/new");
    const values = () => Object.fromEntries(new FormData(document.querySelector("form")!));
    await userEvent.click(await screen.findByLabelText(/Has an account/));
    await userEvent.type(screen.getByLabelText("Find the person"), "a");
    await userEvent.click(await screen.findByRole("button", { name: /आशा पटेल/ }));
    expect(values()).toMatchObject({ receivedFrom: "आशा पटेल", title: "SHRIMATI", relation: "WIFE", relativeName: "रमेश पटेल", place: "Surat" });
    expect(screen.getByLabelText("City")).toHaveValue("Surat");
    await userEvent.click(screen.getByRole("button", { name: "Change" }));
    await userEvent.type(screen.getByLabelText("Find the person"), "r");
    await userEvent.click(await screen.findByRole("button", { name: /Ravi/ }));
    expect(values()).toMatchObject({ receivedFrom: "Ravi", title: "", relation: "", relativeName: "", place: "" });
  });

  it("asks for settings before the first receipt", async () => {
    mockApi({ ...base, "GET /settings": () => ({ body: { ...settings, missing: ["signature"] } }) });
    renderApp("/receipts/new");
    expect(await screen.findByText("Finish your settings first")).toBeInTheDocument();
  });

  it("fills in the old details when reissuing", async () => {
    mockApi({ ...base, [`GET /receipts/${receipt.id}`]: () => ({ body: { ...receipt, status: "CANCELLED" } }) });
    renderApp(`/receipts/new?replaces=${receipt.id}`);
    expect(await screen.findByRole("heading", { name: "Reissue #0007" })).toBeInTheDocument();
    expect(screen.getByLabelText("Received from")).toHaveValue("सीता देवी");
    expect(screen.getByLabelText("Amount in rupees")).toHaveValue("1,71,000.50");
    expect(screen.getByLabelText("Reference number")).toHaveValue("TXN77");
    expect(screen.getByLabelText("Payment received by")).toHaveValue(RECEIVERS[1]);
    expect(new FormData(document.querySelector("form")!).get("place")).toBe("सागवाड़ा");
  });
});

it("cancels only with a reason", async () => {
  const path = `POST /receipts/${receipt.id}/cancel`;
  const calls = mockApi({
    ...base,
    [path]: () => ({
      body: {
        ...receipt,
        status: "CANCELLED",
        cancelledAt: "2026-10-22T06:00:00.000Z",
        admin: { ...receipt.admin, cancelReason: "Wrong name", cancelledBy: "Asha Patel" },
      },
    }),
  });
  renderApp(`/receipts/${receipt.id}`);
  await userEvent.click(await screen.findByRole("button", { name: "Cancel receipt" }));
  const dialog = screen.getByRole("dialog");
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel receipt" }));
  expect(calls).not.toContain(path);
  await userEvent.type(within(dialog).getByLabelText("Reason"), "Wrong name");
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel receipt" }));
  expect(await screen.findByRole("link", { name: "Reissue" })).toHaveAttribute("href", `/receipts/new?replaces=${receipt.id}`);
});

it("explains an image that is too large without uploading it", async () => {
  const calls = mockApi(base);
  renderApp("/settings");
  const file = new File([new Uint8Array(9 * 1024 * 1024)], "big.png", { type: "image/png" });
  await userEvent.upload(await screen.findByLabelText(/for Signature/), file);
  expect(await screen.findByRole("alert")).toHaveTextContent("larger than 4 MB");
  expect(calls).not.toContain("PUT /settings/images/signature");
});

it("returns to sign-in when the session ends while a receipt is open", async () => {
  mockApi({ ...base, [`GET /receipts/${receipt.id}/pdf`]: () => failure(401, "UNAUTHENTICATED", "Please sign in.") });
  renderApp(`/receipts/${receipt.id}`);
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
});

it("shows the admin who received the payment, or that nobody was entered", async () => {
  let paymentReceivedBy: string | null = "मोहन शर्मा";
  mockApi({
    "GET /auth/me": () => ({ body: signedIn("ADMIN") }),
    [`GET /receipts/${receipt.id}`]: () => ({ body: { ...receipt, admin: { ...receipt.admin, paymentReceivedBy } } }),
    [`GET /receipts/${receipt.id}/html`]: () => ({ body: "<p>receipt</p>" }),
    [`GET /receipts/${receipt.id}/png`]: () => ({ body: "png" }),
    [`GET /receipts/${receipt.id}/pdf`]: () => ({ body: "pdf" }),
  });
  const row = async () => (await screen.findByText("Payment received by")).parentElement;
  const { unmount } = renderApp(`/receipts/${receipt.id}`);
  expect(await row()).toHaveTextContent("मोहन शर्मा");
  unmount();
  paymentReceivedBy = null;
  renderApp(`/receipts/${receipt.id}`);
  expect(await row()).toHaveTextContent("Not entered");
});

describe("city filter", () => {
  const item = { id: receipt.id, number: "#0007", status: "ISSUED", date: "2026-10-21", receivedFrom: "सीता देवी", amountPaise: 50_000, paymentMethod: "UPI", linked: false };
  const page = { items: [item], total: 1, page: 1, pageSize: 20, issuedPaise: 50_000 };

  it("offers status, city and receiver, and shows a table with its PDF", async () => {
    const asked: string[] = [];
    const calls = mockApi({
      ...base,
      "GET /receipts": (_body, url) => (asked.push(url.search), { body: page }),
      "GET /receipts/cities": () => ({ body: ["सागवाड़ा", "उदयपुर"] }),
      "GET /receipts/city-report/pdf": (_body, url) => (asked.push(`pdf${url.search}`), { body: "pdf" }),
    });
    const saved: string[] = [];
    URL.createObjectURL = () => "blob:file";
    URL.revokeObjectURL = () => {};
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      saved.push(this.download);
    };
    renderApp("/receipts");
    await userEvent.click(await screen.findByText("Filters"));
    expect(screen.getAllByRole("combobox")).toHaveLength(3);
    expect(screen.queryByRole("table")).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("City"), await screen.findByRole("option", { name: "सागवाड़ा" }));
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("link", { name: "#0007" })).toBeInTheDocument();
    expect(within(table).getByRole("rowheader", { name: /Total/ })).toBeInTheDocument();
    const button = await screen.findByRole("button", { name: "Download PDF" });
    // It is ready before the tap, so the download starts with it.
    expect(calls).toContain("GET /receipts/city-report/pdf");
    await userEvent.click(button);
    await vi.waitFor(() => expect(saved).toEqual(["receipts-सागवाड़ा.pdf"]));
    const city = new URLSearchParams({ city: "सागवाड़ा" }).toString();
    expect(asked.at(-1)).toBe(`pdf?${city}`);
    // A receiver alone gives a table too.
    await userEvent.selectOptions(screen.getByLabelText("City"), "");
    await userEvent.selectOptions(screen.getByLabelText("Payment received by"), RECEIVERS[0]);
    expect(await screen.findByRole("heading", { name: `Received by ${RECEIVERS[0]}` })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Download PDF" }));
    await vi.waitFor(() => expect(saved.at(-1)).toBe(`receipts-${RECEIVERS[0]}.pdf`));
    expect(asked.at(-1)).toBe(`pdf?${new URLSearchParams({ receivedBy: RECEIVERS[0] })}`);
    HTMLAnchorElement.prototype.click = click;
  });
});
