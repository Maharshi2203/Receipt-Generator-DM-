import type { Title } from "@receipt/shared";
import { database, type Member } from "./models";

type NewMember = Omit<Member, "_id">;

/** The honorific is printed separately on the receipt. "सुश्री" has no match there, so the admin chooses. */
const HONORIFICS: [RegExp, Title | null][] = [
  [/^(?:श्रीमती|श्री\s*मति)\s+/, "SHRIMATI"],
  [/^सुश्री\s+/, null],
  [/^कुमारी\s+/, "KUMARI"],
  [/^(?:श्रीमान्?|श्री)\s+/, "SHRIMAN"],
];

export function splitHonorific(full: string): { title: Title | null; name: string } {
  const [prefix, title] = HONORIFICS.find(([pattern]) => pattern.test(full)) ?? [/^/, null];
  return { title, name: full.replace(prefix, "") };
}

/** Reads "number,name,city" lines, as saved by Excel. The first line holds the headings. */
export function parseMembers(text: string): NewMember[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).slice(1);
  return lines.flatMap((line, index) => {
    if (!line.replaceAll(",", "").trim()) return [];
    const cells = line.split(",").map((cell) => cell.trim().replace(/^"(.*)"$/, "$1").trim().replace(/\s+/g, " "));
    const [, full = "", city = ""] = cells;
    const { title, name } = splitHonorific(full);
    if (cells.length !== 3 || name.length < 2 || name.length > 80 || city.length > 80) {
      throw new Error(`Line ${index + 2} of the member list should be: number,name,city`);
    }
    return [{ name, title, city: city || null }];
  });
}

/** Replaces the whole list. Receipts keep their own copy of a name, so none of them change. */
export async function replaceMembers(members: NewMember[]): Promise<number> {
  if (!members.length) throw new Error("The member list is empty, so nothing was changed.");
  const { Member, transaction } = database();
  await transaction(async (session) => {
    await Member.deleteMany({}, { session });
    await Member.insertMany(members, { session });
  });
  return members.length;
}
