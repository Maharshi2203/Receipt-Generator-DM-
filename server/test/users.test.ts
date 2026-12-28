import { beforeEach, describe, expect, it } from "vitest";
import type { UserWithLink } from "@receipt/shared";
import { database } from "../src/db/models";
import { sha256 } from "../src/lib/crypto";
import { activate, browser, linkParts, organisation, randomPhone, randomUsername, signIn } from "./helpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeEach(async () => {
  org = await organisation();
});

const addUser = async (phone = randomPhone()) =>
  (await org.admin.post("/users", { name: "Asha Patel", username: randomUsername(), phone }).expect(201)).body as UserWithLink;

describe("adding users", () => {
  it("creates a pending user with a 72-hour link stored only as a hash", async () => {
    const { user, activation } = await addUser();
    expect(user).toMatchObject({ status: "PENDING", role: "USER" });
    const hours = (Date.parse(activation.expiresAt) - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(71.9);
    expect(hours).toBeLessThanOrEqual(72);
    const { token } = linkParts(activation.url);
    const db = database();
    const stored = await db.ActivationToken.findOne({ userId: user.id }).lean();
    expect(stored?.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  it("keeps phones unique however they are typed, even at the same moment", async () => {
    const digits = randomPhone().slice(3);
    const forms = [digits, `0${digits}`, `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`];
    const results = await Promise.all(forms.map((phone) => org.admin.post("/users", { name: "Same Phone", username: randomUsername(), phone })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  });

  it("keeps usernames unique, ignoring capitals and spaces", async () => {
    const username = randomUsername();
    await org.admin.post("/users", { name: "First One", username, phone: randomPhone() }).expect(201);
    const again = { name: "Second One", username: ` ${username.toUpperCase()} `, phone: randomPhone() };
    const res = await org.admin.post("/users", again).expect(409);
    expect(Object.keys(res.body.error.fields)).toEqual(["username"]);
  });

  it("explains invalid input field by field", async () => {
    const res = await org.admin.post("/users", { name: "", username: "", phone: "123" }).expect(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(["name", "phone", "username"]);
  });
});

describe("activation", () => {
  it("lets the user set a password once and then sign in", async () => {
    const { user, activation } = await addUser();
    const link = linkParts(activation.url);
    const info = await (await browser()).post("/auth/activation/check", link).expect(200);
    expect(info.body).toEqual({ name: "Asha Patel", username: user.username });
    expect((await activate(activation.url)).status).toBe(204);
    await signIn(user.username);
    expect((await activate(activation.url, "another-password")).status).toBe(400);
    await (await browser()).post("/auth/activation/check", link).expect(400);
  });

  it("accepts only one of two simultaneous uses", async () => {
    const { activation } = await addUser();
    const results = await Promise.all([activate(activation.url), activate(activation.url, "other-password-1")]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 400]);
  });

  it("rejects expired links and weak passwords", async () => {
    const { user, activation } = await addUser();
    expect((await activate(activation.url, "short")).status).toBe(400);
    const db = database();
    await db.ActivationToken.updateOne({ userId: user.id }, { expiresAt: new Date(Date.now() - 1000) });
    expect((await activate(activation.url)).status).toBe(400);
  });
});
