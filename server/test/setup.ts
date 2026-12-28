import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, inject } from "vitest";

// Set before any app module is imported. These values win over a local .env file.
Object.assign(process.env, {
  NODE_ENV: "test",
  MONGODB_URI: inject("mongoUri"),
  DB_NAME: `test_${randomBytes(8).toString("hex")}`,
  APP_ORIGIN: "http://localhost:5173",
  JWT_SECRET: "test-jwt-secret-test-jwt-secret-1234",
  CSRF_SECRET: "test-csrf-secret-test-csrf-secret-12",
  TRUST_PROXY: "1",
});

const { connect, disconnect, getConnection } = await import("../src/db/connection");
const { migrate } = await import("../src/db/migrations");

beforeAll(async () => {
  await connect();
  await migrate();
});

beforeEach(async () => {
  await getConnection().db!.collection("rateLimits").deleteMany({});
});

afterAll(async () => {
  await disconnect();
});
