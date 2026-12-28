/** 999 crore rupees and 99 paise. Far inside the range where integers are exact. */
export const MAX_PAISE = 999_99_99_999_99;

/** Reads "1,71,000", "171000.5" or "₹ 1,71,000/-" as integer paise. Never uses fractions. */
export function parseRupees(input: string): number | null {
  const text = input.replace(/^\s*₹/, "").replace(/\/-\s*$/, "").replace(/[\s,]/g, "");
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Indian digit grouping: 1,71,000 or 1,71,000.50. Paise appear only when there are some. */
export function formatRupees(paise: number): string {
  const digits = String(Math.floor(paise / 100));
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ",");
  const rupees = head ? `${head},${digits.slice(-3)}` : digits;
  const rest = paise % 100;
  return rest ? `${rupees}.${String(rest).padStart(2, "0")}` : rupees;
}
