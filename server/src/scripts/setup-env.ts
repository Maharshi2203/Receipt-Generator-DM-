import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const target = resolve(root, ".env");

if (existsSync(target)) {
  console.log(".env already exists, so nothing was changed.");
} else {
  const secret = () => randomBytes(32).toString("base64url");
  const values: Record<string, string> = {
    JWT_SECRET: secret(),
    CSRF_SECRET: secret(),
    ADMIN_PASSWORD: randomBytes(12).toString("base64url"),
  };
  const text = readFileSync(resolve(root, ".env.example"), "utf8").replace(
    /^([A-Z_]+)=.*$/gm,
    (line, key: string) => (values[key] ? `${key}=${values[key]}` : line),
  );
  writeFileSync(target, text, { mode: 0o600 });
  console.log("Created .env with new random secrets. Set ADMIN_PHONE in that file next.");
}
