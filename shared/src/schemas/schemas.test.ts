import { describe, expect, it } from "vitest";
import { maskPhone, newPasswordSchema, normalisePhone, usernameSchema } from "./common";

describe("normalisePhone", () => {
  it.each([
    ["9876543210", "+919876543210"],
    ["098765 43210", "+919876543210"],
    ["+91 98765-43210", "+919876543210"],
    ["919876543210", "+919876543210"],
    ["+44 20 7946 0958", "+442079460958"],
  ])("accepts %s", (input, expected) => expect(normalisePhone(input)).toBe(expected));

  it.each(["", "12345", "1234567890", "+91 12345 67890", "98765432101", "abc9876543210"])("rejects %j", (input) =>
    expect(normalisePhone(input)).toBeNull(),
  );
});

describe("usernames", () => {
  it.each([
    ["Asha", "asha"],
    ["  Asha   Patel ", "asha patel"],
    ["आशा_99!", "आशा_99!"],
    ["asha@example.com", "asha@example.com"],
  ])("accepts %j", (input, expected) => expect(usernameSchema.parse(input)).toBe(expected));

  it.each(["", "  a  ", "x".repeat(51)])("rejects %j", (input) =>
    expect(usernameSchema.safeParse(input).success).toBe(false),
  );
});

it("rejects short and repetitive passwords", () => {
  expect(newPasswordSchema.safeParse("short1").success).toBe(false);
  expect(newPasswordSchema.safeParse("aaaaaaaaaaaa").success).toBe(false);
  expect(newPasswordSchema.safeParse("correct-horse-9").success).toBe(true);
});

it("masks phones", () => expect(maskPhone("+919876543210")).toBe("+91******3210"));
