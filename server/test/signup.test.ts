import { beforeEach, describe, expect, it } from "vitest";
import { getConnection } from "../src/db/connection";
import { migrate } from "../src/db/migrations";
import { database } from "../src/db/models";
import { SIGN_UP_IP_LIMIT } from "../src/modules/auth/routes";
import { PASSWORD, browser, organisation, randomPhone, randomUsername, signIn } from "./helpers";
import { issue, setUpReceipts } from "./receiptHelpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeEach(async () => {
  org = await organisation();
});

const signUp = async (change: object = {}) =>
  (await browser()).post("/auth/signup", {
    username: randomUsername(),
    phone: randomPhone(),
    password: PASSWORD,
    ...change,
  });
const login = async (username: string, password = PASSWORD) =>
  (await browser()).post("/auth/login", { username, password });

describe("signing up", () => {
  it("signs the person in at once, and their password works afterwards", async () => {
    const client = await browser();
    const account = { username: "Asha @ Home!", phone: randomPhone(), password: PASSWORD };
    const res = await client.post("/auth/signup", account).expect(201);
    expect(res.body.user).toMatchObject({ username: "asha @ home!", role: "USER" });
    expect(JSON.stringify(res.body)).not.toContain("argon2");
    await client.get("/auth/me").expect(200);
    await signIn("ASHA @ home!");
    expect((await login("Asha @ Home!", "wrong-password")).status).toBe(401);
  });

  it("gives no access to receipts, users or settings", async () => {
    const client = await browser();
    await client.post("/auth/signup", { username: "new person", phone: randomPhone(), password: PASSWORD }).expect(201);
    await setUpReceipts(org.admin);
    const receipt = await issue(org.admin);
    await client.get(`/receipts/${receipt.id}`).expect(404);
    for (const path of ["/users", "/settings"]) await client.get(path).expect(403);
  });

  it("lets people in who were waiting under the old approval step", async () => {
    await signUp({ username: "waiting" });
    const { db } = getConnection();
    await db!.collection("users").updateOne({ username: "waiting" }, { $set: { status: "REQUESTED" } });
    expect((await login("waiting")).status).toBe(401);
    await db!.collection<{ _id: string }>("migrations").deleteOne({ _id: "003-no-approval" });
    expect(await migrate()).toEqual(["003-no-approval"]);
    await signIn("waiting");
  });

  it("stores the password only as a hash", async () => {
    await signUp({ username: "hashed" });
    const saved = await database().User.findOne({ username: "hashed" }).select("+passwordHash").lean();
    expect(saved?.passwordHash).toMatch(/^\$argon2/);
  });

  it("never creates an admin, whatever is sent", async () => {
    const res = await signUp({ role: "ADMIN" });
    expect(res.body.user.role).toBe("USER");
    expect(await database().User.countDocuments({ role: "ADMIN" })).toBe(1);
  });

  it("keeps out someone an admin has deactivated", async () => {
    const res = await signUp({ username: "removed" });
    await org.admin.post(`/users/${res.body.user.id}/deactivate`).expect(200);
    expect((await login("removed")).status).toBe(401);
    expect((await signUp({ username: "removed" })).status).toBe(409);
  });

  it("refuses a taken username or phone without changing the existing account", async () => {
    const name = await signUp({ username: org.adminUsername.toUpperCase(), password: "another-pass-1" });
    expect([name.status, Object.keys(name.body.error.fields)]).toEqual([409, ["username"]]);
    const phone = await signUp({ phone: org.adminPhone, password: "another-pass-1" });
    expect([phone.status, Object.keys(phone.body.error.fields)]).toEqual([409, ["phone"]]);
    await signIn(org.adminUsername);
  });

  it("limits requests from one address", async () => {
    for (let i = 0; i < SIGN_UP_IP_LIMIT; i++) expect((await signUp()).status).toBe(201);
    expect((await signUp()).status).toBe(429);
  });
});
