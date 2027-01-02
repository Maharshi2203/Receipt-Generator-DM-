import { describe, expect, it } from "vitest";
import { formatReceiptDate, formatReceiptNumber, todayInIndia } from "../receipt";
import { receiptContentSchema, receiptFormSchema } from "./receipts";

const form = {
  date: "2026-10-21",
  userId: "",
  recipientPhone: "",
  title: "SHRIMAN",
  receivedFrom: " प्रशान्त जी शर्मा ",
  relation: "",
  relativeName: "",
  place: "",
  amount: "1,71,000",
  paymentMethod: "CASH",
  paymentReceivedBy: "कौशिकभाई",
  referenceNumber: "",
  note: "",
  replacesReceiptId: "",
};
const problems = (change: object) =>
  receiptFormSchema.safeParse({ ...form, ...change }).error?.issues.map((issue) => issue.path.join(".")) ?? [];

describe("receipt form", () => {
  it("cleans the input into what the server accepts", () => {
    const content = receiptFormSchema.parse(form);
    expect(content).toMatchObject({ receivedFrom: "प्रशान्त जी शर्मा", amountPaise: 1_71_000_00, userId: null, note: null });
    expect(receiptContentSchema.parse(content)).toEqual(content);
  });

  it("needs a reference number for everything except cash", () => {
    expect(problems({})).toEqual([]);
    expect(problems({ paymentReceivedBy: "" })).toEqual(["paymentReceivedBy"]);
    for (const paymentMethod of ["UPI", "CARD", "BANK_TRANSFER", "CHEQUE"]) {
      expect(problems({ paymentMethod })).toEqual(["referenceNumber"]);
      expect(problems({ paymentMethod, referenceNumber: "123456" })).toEqual([]);
    }
  });

  it("needs a relation and a relative's name together", () => {
    expect(problems({ relation: "SON" })).toEqual(["relativeName"]);
    expect(problems({ relativeName: "रमेश" })).toEqual(["relation"]);
  });

  it("rejects zero, malformed amounts, bad dates and future dates", () => {
    expect(problems({ amount: "0" })).toEqual(["amount"]);
    expect(problems({ amount: "12.345" })).toEqual(["amount"]);
    expect(problems({ date: "2026-02-30" })).toContain("date");
    expect(problems({ date: "2999-01-01" })).toEqual(["date"]);
  });
});

it("uses the calendar date in India", () => {
  expect(todayInIndia(new Date("2026-12-31T18:29:00Z"))).toBe("2026-12-31");
  expect(todayInIndia(new Date("2026-12-31T18:30:00Z"))).toBe("2027-01-01");
});

it("formats numbers and dates as printed", () => {
  expect([1, 131, 12345].map(formatReceiptNumber)).toEqual(["#0001", "#0131", "#12345"]);
  expect(formatReceiptDate("2026-10-21")).toBe("21.10.2026");
});
