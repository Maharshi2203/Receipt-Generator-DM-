import { beforeEach, describe, expect, it } from "vitest";
import type { UserWithLink } from "@receipt/shared";
import { database } from "../src/db/models";
import { activate, member, organisation, randomPhone, randomUsername, signIn } from "./helpers";

let org: Awaited<ReturnType<typeof organisation>>;

beforeEach(async () => {
  org = await organisation();
});

const addUser = async (phone = randomPhone()) =>
  (await org.admin.post("/users", { name: "Asha Patel", username: randomUsername(), phone }).expect(201)).body as UserWithLink;

describe("resetting and removing access", () => {
  it("a new link ends the old password, sessions and earlier links", async () => {
    const user = await member(org.admin);
    const first = (await org.admin.post(`/users/${user.id}/activation-link`).expect(200)).body as UserWithLink;
    await user.client.get("/auth/me").expect(401);
    await user.client.post("/auth/refresh").expect(401);
    await expect(signIn(user.username)).rejects.toThrow("401");
    const second = (await org.admin.post(`/users/${user.id}/activation-link`).expect(200)).body as UserWithLink;
    expect((await activate(first.activation.url)).status).toBe(400);
    expect((await activate(second.activation.url, "brand-new-pass")).status).toBe(204);
    await signIn(user.username, "brand-new-pass");
  });

  it("deactivation works at once and can be undone", async () => {
    const user = await member(org.admin);
    await org.admin.post(`/users/${user.id}/deactivate`).expect(200);
    await user.client.get("/auth/me").expect(401);
    await user.client.post("/auth/refresh").expect(401);
    await expect(signIn(user.username)).rejects.toThrow("401");
    await org.admin.post(`/users/${user.id}/activation-link`).expect(409);
    await org.admin.post(`/users/${user.id}/reactivate`).expect(200);
    await user.client.get("/auth/me").expect(401);
    await signIn(user.username);
  });

  it("deactivation also cancels an unopened link", async () => {
    const { user, activation } = await addUser();
    await org.admin.post(`/users/${user.id}/deactivate`).expect(200);
    await org.admin.post(`/users/${user.id}/reactivate`).expect(200);
    expect((await activate(activation.url)).status).toBe(400);
  });

  it("an admin cannot lock themselves out", async () => {
    await org.admin.post(`/users/${org.adminId}/deactivate`).expect(409);
    await org.admin.post(`/users/${org.adminId}/activation-link`).expect(409);
  });

  it("two admins removing each other always leaves one", async () => {
    for (let round = 0; round < 3; round++) {
      const team = await organisation();
      const second = await member(team.admin, "ADMIN");
      await Promise.all([
        team.admin.post(`/users/${second.id}/deactivate`),
        second.client.post(`/users/${team.adminId}/deactivate`),
      ]);
      const db = database();
      expect(await db.User.countDocuments({ role: "ADMIN", status: "ACTIVE" })).toBe(1);
    }
  });
});

describe("listing users", () => {
  it("searches, filters and pages, and treats search text literally", async () => {
    const team = await organisation();
    for (const name of ["Zara Shah", "amit Joshi", "Bhavna (Bina) Mehta"]) {
      await team.admin.post("/users", { name, username: randomUsername(), phone: randomPhone() }).expect(201);
    }
    const names = async (query: string) =>
      ((await team.admin.get(`/users?${query}`).expect(200)).body.items as { name: string }[]).map((u) => u.name);
    expect(await names("role=USER")).toEqual(["amit Joshi", "Bhavna (Bina) Mehta", "Zara Shah"]);
    expect(await names("search=(bina)")).toEqual(["Bhavna (Bina) Mehta"]);
    expect(await names("search=.*")).toEqual([]);
    expect(await names("status=ACTIVE")).toEqual(["First Admin"]);
    expect(await names("role=USER&pageSize=2&page=2")).toEqual(["Zara Shah"]);
    await team.admin.get("/users?pageSize=5000").expect(400);
  });

  it("never returns password data", async () => {
    const res = await org.admin.get("/users").expect(200);
    expect(JSON.stringify(res.body)).not.toMatch(/password|tokenVersion|argon2/i);
  });
});
