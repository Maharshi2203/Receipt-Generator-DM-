import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

// npm runs workspace scripts from /server, and the container runs from the project root.
for (const file of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../.env")]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1),
  DB_NAME: z.string().regex(/^[a-z0-9_]{3,38}$/).default("receipts"),
  APP_ORIGIN: z.url().transform((value) => new URL(value).origin),
  JWT_SECRET: z.string().min(32),
  CSRF_SECRET: z.string().min(32),
  /** Leave empty to use the Chrome that Puppeteer downloads. */
  CHROME_PATH: z.string().optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

function load() {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const details = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment variables:\n${details}`);
  }
  const env = result.data;
  if (env.NODE_ENV === "production" && !env.APP_ORIGIN.startsWith("https://")) {
    throw new Error("APP_ORIGIN must use https in production");
  }
  return { ...env, COOKIE_SECURE: env.APP_ORIGIN.startsWith("https://") };
}

export const env = load();