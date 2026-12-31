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
  /** Containers usually do not allow Chrome's own sandbox. */
  CHROME_SANDBOX: z.enum(["true", "false"]).default("true"),
  /** No receipt gets a lower number than this. */
  FIRST_RECEIPT_NUMBER: z.coerce.number().int().positive().default(166),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** A header the host itself sets to the visitor's address. Use it only where visitors cannot send their own. */
  CLIENT_IP_HEADER: z.string().optional(),
});

function load() {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const vercelUrl = vercelHost && `https://${vercelHost}`;
  const result = schema.safeParse({
    ...process.env,
    // Render and Vercel give the app its address, so it need not be typed in until there is a custom domain.
    APP_ORIGIN: process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || vercelUrl,
    // Vercel replaces any address a visitor claims to have, so its one proxy can be trusted.
    TRUST_PROXY: process.env.TRUST_PROXY || (process.env.VERCEL ? "1" : undefined),
  });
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