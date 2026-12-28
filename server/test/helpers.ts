import { randomBytes, randomInt } from "node:crypto";
import request, { type Test } from "supertest";
import { CSRF_HEADER, type Role, type UserWithLink } from "@receipt/shared";
import { createApp } from "../src/app";
import { database } from "../src/db/models";
import { hashPassword } from "../src/lib/crypto";

export const app = createApp();
export const PASSWORD = "correct-horse-9";

export const randomPhone = () => `+91${randomInt(6_000_000_000, 9_999_999_999)}`;
export const randomUsername = () => `person ${randomBytes(5).toString("hex")}`;

/** A browser: keeps cookies and sends the CSRF token. */
export async function browser() {
  const agent = request.agent(app);
  const { body } = await agent.get("/api/auth/csrf");
  const token = body.token as string;
  return {
    agent,
    token,
    get: (path: string): Test => agent.get(`/api${path}`),
    post: (path: string, data: object = {}): Test => agent.post(`/api${path}`).set(CSRF_HEADER, token).send(data),
  };
}
export type Browser = Awaited<ReturnType<typeof browser>>;

export const linkParts = (url: string) => ({
  token: new URLSearchParams(new URL(url).hash.slice(1)).get("token")!,
});

export async function activate(url: string, password = PASSWORD) {
  return (await browser()).post("/auth/activation/complete", { ...linkParts(url), password });
}

export async function signIn(username: string, password = PASSWORD): Promise<Browser> {
  const client = await browser();
  const res = await client.post("/auth/login", { username, password });
  if (res.status !== 200) throw new Error(`Sign-in failed: ${res.status} ${JSON.stringify(res.body)}`);
  return client;
}

/** Empties the database and starts again with one signed-in admin. */
export async function organisation() {
  const db = database();
  // The driver's own collections, because the receipt model refuses to delete.
  for (const model of [db.User, db.ActivationToken, db.RefreshToken, db.Settings, db.Asset, db.Receipt]) {
    await model.collection.deleteMany({});
  }
  await db.Counter.updateOne({ _id: "receipt" }, { seq: 0 });
  const adminUsername = randomUsername();
  const admin = await db.User.create({
    name: "First Admin",
    username: adminUsername,
    phone: randomPhone(),
    role: "ADMIN",
    status: "ACTIVE",
    passwordHash: await hashPassword(PASSWORD),
  });
  return { adminId: String(admin._id), adminUsername, adminPhone: admin.phone, admin: await signIn(adminUsername) };
}

/** Adds someone through the API and follows their link. */
export async function member(admin: Browser, role: Role = "USER") {
  const phone = randomPhone();
  const username = randomUsername();
  const res = await admin.post("/users", { name: `Member ${phone.slice(-4)}`, username, phone, role }).expect(201);
  const created = res.body as UserWithLink;
  await activate(created.activation.url);
  return { id: created.user.id, username, phone, client: await signIn(username) };
}
