import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, afterEach, expect, it } from "vitest";
import { createApp } from "../src/app";
import { env } from "../src/config/env";

const folder = mkdtempSync(join(tmpdir(), "receipt-client-"));
mkdirSync(join(folder, "assets"));
writeFileSync(join(folder, "index.html"), '<div id="root"></div>');
writeFileSync(join(folder, "assets", "app.js"), "1");
const site = request(createApp(folder));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
afterEach(() => {
  env.CLIENT_IP_HEADER = undefined;
});

it("serves the app for page addresses, but not for missing files or API routes", async () => {
  const page = await site.get("/receipts/new").expect(200);
  expect(page.text).toContain('id="root"');
  expect(page.headers["cache-control"]).toBe("no-cache");
  const asset = await site.get("/assets/app.js").expect(200);
  expect(asset.headers["cache-control"]).toContain("immutable");
  await site.get("/assets/old.js").expect(404);
  const api = await site.get("/api/nothing").expect(404);
  expect(api.body.error.code).toBeDefined();
  expect(api.headers["cache-control"]).toBe("no-store");
});

it("counts attempts by the address the host reports, which a visitor cannot choose", async () => {
  env.CLIENT_IP_HEADER = "cf-connecting-ip";
  const { body, headers } = await site.get("/api/auth/csrf");
  const attempt = (address: string, forwarded: string) =>
    site
      .post("/api/auth/login")
      .set("cookie", headers["set-cookie"]![0]!.split(";")[0]!)
      .set("x-csrf-token", body.token)
      .set("cf-connecting-ip", address)
      .set("x-forwarded-for", forwarded)
      .send({ username: "nobody here", password: "wrong-password" });
  const statuses: number[] = [];
  for (let i = 0; i < 12; i++) statuses.push((await attempt("203.0.113.5", `198.51.100.${i}`)).status);
  expect(statuses.at(0)).toBe(401);
  expect(statuses.at(-1)).toBe(429);
  expect((await attempt("203.0.113.6", "198.51.100.0")).status).toBe(401);
});
