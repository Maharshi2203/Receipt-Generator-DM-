import { describe, expect, it } from "vitest";
import { amountInWords, numberInHindi } from "./amountInWords";
import { MAX_PAISE, formatRupees, parseRupees } from "./money";

describe("amountInWords", () => {
  it.each([
    [0, "शून्य रुपये मात्र"],
    [1, "एक पैसा मात्र"],
    [50, "पचास पैसे मात्र"],
    [100, "एक रुपया मात्र"],
    [101, "एक रुपया एक पैसा मात्र"],
    [100_00, "एक सौ रुपये मात्र"],
    [1_005_00, "एक हजार पाँच रुपये मात्र"],
    [99_999_99, "निन्यानवे हजार नौ सौ निन्यानवे रुपये निन्यानवे पैसे मात्र"],
    [1_00_000_00, "एक लाख रुपये मात्र"],
    [1_71_000_00, "एक लाख इकहत्तर हजार रुपये मात्र"],
    [12_34_567_89, "बारह लाख चौंतीस हजार पाँच सौ सड़सठ रुपये नवासी पैसे मात्र"],
    [1_00_00_000_00, "एक करोड़ रुपये मात्र"],
    [2_05_00_001_00, "दो करोड़ पाँच लाख एक रुपये मात्र"],
    [125_00_00_000_00, "एक सौ पच्चीस करोड़ रुपये मात्र"],
  ])("%i paise", (paise, words) => expect(amountInWords(paise)).toBe(words));

  it("has a different word for every number up to 99", () => {
    expect(new Set(Array.from({ length: 100 }, (_, n) => numberInHindi(n))).size).toBe(100);
  });

  it("rejects fractions and negatives", () => {
    for (const bad of [-1, 1.5, NaN, Infinity]) expect(() => amountInWords(bad)).toThrow(RangeError);
  });
});

describe("rupees", () => {
  it.each([
    ["171000", 1_71_000_00],
    ["1,71,000", 1_71_000_00],
    ["₹ 1,71,000/-", 1_71_000_00],
    ["0.1", 10],
    ["1.05", 105],
    ["19.99", 1999],
    ["1.15", 115],
  ])("reads %s", (text, paise) => expect(parseRupees(text)).toBe(paise));

  it.each(["", "abc", "-5", "1.234", "1e5", "1.", ".5", "१००"])("rejects %j", (text) =>
    expect(parseRupees(text)).toBeNull(),
  );

  it.each([
    [0, "0"],
    [5, "0.05"],
    [999_00, "999"],
    [1_000_00, "1,000"],
    [1_71_000_00, "1,71,000"],
    [1_23_45_678_50, "1,23,45,678.50"],
    [MAX_PAISE, "9,99,99,99,999.99"],
  ])("formats %i", (paise, text) => {
    expect(formatRupees(paise)).toBe(text);
    expect(parseRupees(text)).toBe(paise);
  });
});
