import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { ACCOUNT_IP_LIMIT } from "../src/modules/auth/routes";
import { PASSWORD, app, browser, organisation } from "./helpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeEach(async () => {
  org = await organisation();
});

function cookie(setCookie: unknown, name: string): string {
  const all = (setCookie ?? []) as string[];
  return all.find((c) => c.startsWith(`${name}=`)) ?? "";
}

describe("sign-in", () => {
  it("returns the session and sets strict httpOnly cookies", async () => {
    const client = await browser();
    const res = await client
      .post("/auth/login", { username: org.adminUsername, password: PASSWORD })
      .expect(200);
    expect(res.body).toMatchObject({ organisationName: "", user: { role: "ADMIN" } });
    expect(JSON.stringify(res.body)).not.toContain("argon2");
    for (const name of ["access", "refresh"]) {
      const header = cookie(res.headers["set-cookie"], name);
      expect(header).toContain("HttpOnly");
      expect(header).toContain("SameSite=Strict");
    }
    await client.get("/auth/me").expect(200);
  });

  it("gives the same answer for a wrong password and an unknown username", async () => {
    const attempts = [
      { username: org.adminUsername, password: "wrong-password" },
      { username: "nobody here", password: PASSWORD },
    ];
    const bodies = [];
    for (const attempt of attempts) {
      bodies.push((await (await browser()).post("/auth/login", attempt).expect(401)).body);
    }
    expect(bodies[1]).toEqual(bodies[0]);
  });

  it("limits repeated failures for one account from one address", async () => {
    const client = await browser();
    const attempt = { username: org.adminUsername, password: "wrong-password" };
    for (let i = 0; i < ACCOUNT_IP_LIMIT; i++) await client.post("/auth/login", attempt).expect(401);
    await client.post("/auth/login", { ...attempt, password: PASSWORD }).expect(429);
    await client
      .post("/auth/login", { ...attempt, password: PASSWORD })
      .set("X-Forwarded-For", "203.0.113.9")
      .expect(200);
  });

  it("rejects operator objects instead of passing them to the database", async () => {
    const client = await browser();
    await client
      .post("/auth/login", { username: { $ne: null }, password: { $ne: null } })
      .expect(400);
  });
});

describe("CSRF", () => {
  const body = () => ({ username: org.adminUsername, password: PASSWORD });

  it("rejects a missing or forged token", async () => {
    await request(app).post("/api/auth/login").send(body()).expect(403);
    const { agent } = await browser();
    await agent.post("/api/auth/login").set("x-csrf-token", "forged").send(body()).expect(403);
  });

  it("rejects another origin even with a valid token", async () => {
    const client = await browser();
    await client.post("/auth/login", body()).set("Origin", "https://evil.example").expect(403);
    await client.post("/auth/login", body()).set("Origin", "http://localhost:5173").expect(200);
  });
});
