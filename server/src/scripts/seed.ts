import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { nameSchema, newPasswordSchema, phoneSchema, settingsSchema, usernameSchema, type ImageKind } from "@receipt/shared";
import "../config/env";
import { connect, disconnect } from "../db/connection";
import { parseMembers, replaceMembers } from "../db/members";
import { migrate } from "../db/migrations";
import { database } from "../db/models";
import { hashPassword } from "../lib/crypto";
import { prepareImage } from "../modules/settings/images";

const parsed = z
  .object({
    ADMIN_NAME: nameSchema,
    ADMIN_USERNAME: usernameSchema,
    ADMIN_PHONE: phoneSchema,
    ADMIN_PASSWORD: newPasswordSchema,
    ADMIN_RESET: z.enum(["true", "false"]).default("false"),
  })
  .safeParse(process.env);

/** Someone who has already signed up with this username or phone becomes the admin, with the password from .env. */
async function seedAdmin(input: NonNullable<typeof parsed.data>) {
  const { User } = database();
  const username = input.ADMIN_USERNAME;
  const phone = input.ADMIN_PHONE;
  const matches = await User.find({ $or: [{ username }, { phone }] }).lean();
  if (matches.length > 1) {
    console.error("ADMIN_USERNAME and ADMIN_PHONE belong to two different accounts. Change one of them in .env.");
    process.exitCode = 1;
    return;
  }
  const existing = matches[0];
  if (existing?.role === "ADMIN" && input.ADMIN_RESET !== "true") {
    console.log(`This admin already exists, with the username "${existing.username}". Set ADMIN_RESET=true to replace the password.`);
    return;
  }
  const passwordHash = await hashPassword(input.ADMIN_PASSWORD);
  await User.updateOne(
    existing ? { _id: existing._id } : { username },
    {
      $set: { name: input.ADMIN_NAME, username, phone, role: "ADMIN", status: "ACTIVE", passwordHash },
      $inc: { tokenVersion: 1 },
    },
    { upsert: !existing },
  );
  console.log(`Admin ready. Sign in with the username "${username}" and ADMIN_PASSWORD.`);
}

/** Fills in Settings from the /reference folder the first time, if that folder is there. */
async function seedLetterhead() {
  const { Asset, Settings } = database();
  const folder = resolve(import.meta.dirname, "../../../reference");
  const details = resolve(folder, "letterhead.json");
  if (!existsSync(details) || (await Settings.exists({ _id: "settings" }))) return;
  const add = async (kind: ImageKind, file: string) => {
    const path = resolve(folder, file);
    return existsSync(path) ? (await Asset.create({ kind, ...(await prepareImage(kind, readFileSync(path))) }))._id : null;
  };
  await Settings.create({
    _id: "settings",
    ...settingsSchema.parse(JSON.parse(readFileSync(details, "utf8"))),
    leftEmblemId: await add("left-emblem", "emblem-left.png"),
    rightEmblemId: await add("right-emblem", "emblem-right.png"),
    signatureId: await add("signature", "signature.jpg"),
  });
  console.log("Receipt settings, emblems and signature added.");
}

/** Adds the member list the first time, if it is there. "npm run members" replaces it later. */
async function seedMembers() {
  const file = resolve(import.meta.dirname, "../../../reference/members.csv");
  if (!existsSync(file) || (await database().Member.exists({}))) return;
  console.log(`${await replaceMembers(parseMembers(readFileSync(file, "utf8")))} members added.`);
}

if (parsed.success) {
  await connect();
  try {
    await migrate();
    await seedAdmin(parsed.data);
    await seedLetterhead();
    await seedMembers();
  } finally {
    await disconnect();
  }
} else {
  console.error("Set these in .env first:");
  for (const issue of parsed.error.issues) console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  process.exitCode = 1;
}
