import type { SettingsDto } from "@receipt/shared";
import type { Letterhead } from "../../db/receiptModels";
import type { Db } from "../../db/models";

export const DEFAULT_INVOCATION = "॥ श्री गणेशाय नमः ॥";

/** The saved letterhead, or an empty one to start from. */
export async function loadLetterhead(db: Db): Promise<Letterhead> {
  const saved = await db.Settings.findById("settings").lean();
  return {
    invocation: saved?.invocation ?? DEFAULT_INVOCATION,
    name: saved?.name ?? "",
    contactNumbers: saved?.contactNumbers ?? "",
    purposeLine: saved?.purposeLine ?? "",
    leftEmblemId: saved?.leftEmblemId ?? null,
    rightEmblemId: saved?.rightEmblemId ?? null,
    signatureId: saved?.signatureId ?? null,
  };
}

/** Issued receipts cannot be edited, so nothing essential may be missing when one is made. */
export function missingFrom(letterhead: Letterhead): string[] {
  return [
    ...(letterhead.name ? [] : ["organisation name"]),
    ...(letterhead.purposeLine ? [] : ["purpose line"]),
    ...(letterhead.signatureId ? [] : ["signature"]),
  ];
}

export const toSettingsDto = (letterhead: Letterhead): SettingsDto => ({
  invocation: letterhead.invocation,
  name: letterhead.name,
  contactNumbers: letterhead.contactNumbers,
  purposeLine: letterhead.purposeLine,
  images: {
    "left-emblem": Boolean(letterhead.leftEmblemId),
    "right-emblem": Boolean(letterhead.rightEmblemId),
    signature: Boolean(letterhead.signatureId),
  },
  missing: missingFrom(letterhead),
});
