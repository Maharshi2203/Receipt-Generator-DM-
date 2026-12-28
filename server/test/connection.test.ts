import mongoose from "mongoose";
import request from "supertest";
import { expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { connectPatiently, disconnect, explainConnectionError, getConnection } from "../src/db/connection";

const atlas = "mongodb+srv://someone:secret-word@cluster0.abc.mongodb.net/";

it("explains a refused connection without showing the password", () => {
  const blocked = explainConnectionError(new Error("Could not connect to any servers in your MongoDB Atlas cluster."), atlas);
  expect(blocked).toContain("Add Current IP Address");
  expect(blocked).not.toContain("secret-word");
  expect(explainConnectionError(new Error("bad auth : authentication failed"), atlas)).toContain("username or password");
  expect(explainConnectionError(new Error("querySrv ENOTFOUND _mongodb._tcp.cluster0"), atlas)).toContain("internet connection");
});

it("keeps trying instead of stopping, and says the problem once", async () => {
  await disconnect();
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  const working = env.MONGODB_URI;
  let attempts = 0;
  // The first two tries go to a port where nothing answers.
  const dead = "mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=300";
  const mongoose = await import("mongoose");
  const real = mongoose.default.createConnection.bind(mongoose.default);
  vi.spyOn(mongoose.default, "createConnection").mockImplementation(((_uri: string, options: object) =>
    ++attempts < 3 ? real(dead, { ...options, serverSelectionTimeoutMS: 300 }) : real(working, options)) as never);
  await connectPatiently(working, 10);
  expect(attempts).toBe(3);
  expect(said).toHaveBeenCalledTimes(1);
  expect(await getConnection().db!.command({ ping: 1 })).toMatchObject({ ok: 1 });
  vi.restoreAllMocks();
});

it("says plainly when a running app loses its database, then recovers", async () => {
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const app = createApp();
  // A real connection failure, from a port where nothing answers.
  const failure = await mongoose.createConnection("mongodb://127.0.0.1:1/", { serverSelectionTimeoutMS: 300 }).asPromise().then(() => null, (e: Error) => e);
  const ping = vi.spyOn(getConnection().db!, "command").mockRejectedValue(failure);
  for (let i = 0; i < 2; i++) {
    const res = await request(app).get("/api/health").expect(503);
    expect(res.body.error.code).toBe("DATABASE_UNREACHABLE");
  }
  expect(said).toHaveBeenCalledTimes(1);
  ping.mockRestore();
  await request(app).get("/api/health").expect(200);
  vi.restoreAllMocks();
});
