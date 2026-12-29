import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { database } from "../src/db/models";
import { sha256 } from "../src/lib/crypto";
import { PASSWORD, app, browser, member, organisation, signIn } from "./helpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeEach(async () => {
  org = await organisation();
});

function cookie(setCookie: unknown, name: string): string {
  const all = (setCookie ?? []) as string[];
  return all.find((c) => c.startsWith(`${name}=`)) ?? "";
}
const valueOf = (header: string) => header.split(";")[0]!.split("=")[1]!;

describe("refresh tokens", () => {
  async function session() {
    const client = await browser();
    const res = await client
      .post("/auth/login", { username: org.adminUsername, password: PASSWORD })
      .expect(200);
    return { client, refresh: valueOf(cookie(res.headers["set-cookie"], "refresh")) };
  }
  /** Sends one specific refresh token, the way a thief holding a copy would. */
  async function replay(refresh: string) {
    const csrf = await request(app).get("/api/auth/csrf");
    return request(app)
      .post("/api/auth/refresh")
      .set("Cookie", [`csrf=${valueOf(cookie(csrf.headers["set-cookie"], "csrf"))}`, `refresh=${refresh}`])
      .set("x-csrf-token", csrf.body.token);
  }

  it("rotates on each use and stores only a hash", async () => {
    const { client, refresh } = await session();
    const res = await client.post("/auth/refresh").expect(204);
    const next = valueOf(cookie(res.headers["set-cookie"], "refresh"));
    expect(next).not.toBe(refresh);
    expect(await database().RefreshToken.countDocuments({ tokenHash: refresh })).toBe(0);
    expect(await database().RefreshToken.countDocuments({ tokenHash: sha256(refresh) })).toBe(1);
    await client.get("/auth/me").expect(200);
  });

  it("allows two tabs to refresh at the same moment", async () => {
    const { refresh } = await session();
    const results = await Promise.all([replay(refresh), replay(refresh)]);
    expect(results.map((r) => r.status)).toEqual([204, 204]);
  });

  it("revokes the whole session when an old token is reused later", async () => {
    const { client, refresh } = await session();
    await client.post("/auth/refresh").expect(204);
    await database().RefreshToken.updateOne(
      { tokenHash: sha256(refresh) },
      { usedAt: new Date(Date.now() - 60_000) },
    );
    expect((await replay(refresh)).status).toBe(401);
    await client.post("/auth/refresh").expect(401);
  });

  it("stops working after signing out", async () => {
    const { client, refresh } = await session();
    await client.post("/auth/logout").expect(204);
    await client.get("/auth/me").expect(401);
    expect((await replay(refresh)).status).toBe(401);
  });
});

describe("roles", () => {
  it("blocks users from every admin route", async () => {
    const user = await member(org.admin);
    await user.client.get("/users").expect(403);
    await user.client.get(`/users/${user.id}`).expect(403);
    await user.client.post("/users", { name: "New Person", phone: "9876543210" }).expect(403);
    for (const action of ["activation-link", "deactivate", "reactivate"]) {
      await user.client.post(`/users/${org.adminId}/${action}`).expect(403);
    }
  });

  it("requires a session", async () => {
    const guest = await browser();
    for (const path of ["/auth/me", "/users", "/receipts", "/settings", "/members"]) await guest.get(path).expect(401);
  });

  it("does not accept a role from the request when signing in", async () => {
    const user = await member(org.admin);
    const client = await browser();
    const res = await client
      .post("/auth/login", { username: user.username, password: PASSWORD, role: "ADMIN" })
      .expect(200);
    expect(res.body.user.role).toBe("USER");
  });
});

it("sends secure headers and hides unknown routes", async () => {
  const client = await signIn(org.adminUsername);
  const res = await client.get("/nothing-here").expect(404);
  expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
  expect(res.headers["cache-control"]).toBe("no-store");
  expect(res.headers["x-powered-by"]).toBeUndefined();
});
