// Usage: npm run check:live https://your-address
// Looks at a running site from outside. It signs in to nothing and changes nothing.
const base = process.argv[2]?.replace(/\/$/, "");
if (!base?.startsWith("https://")) {
  console.error("Usage: npm run check:live https://your-address");
  process.exit(1);
}
let failed = 0;
async function check(name: string, test: () => Promise<boolean>) {
  const passed = await test().catch(() => false);
  if (!passed) failed++;
  console.log(`${passed ? "ok  " : "FAIL"} ${name}`);
}
const get = (path: string, init?: RequestInit) => fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(60_000), ...init });

await check("the app and database answer", async () => ((await (await get("/api/health")).json()) as { status: string }).status === "ok");
await check("the app opens", async () => (await (await get("/login")).text()).includes('id="root"'));
await check("http moves to https", async () => {
  const res = await fetch(base.replace("https:", "http:"), { redirect: "manual", signal: AbortSignal.timeout(60_000) });
  return res.status >= 300 && res.status < 400 && (res.headers.get("location") ?? "").startsWith("https://");
});
await check("secure headers are sent", async () => {
  const { headers } = await get("/login");
  return Boolean(headers.get("strict-transport-security")) && (headers.get("content-security-policy") ?? "").includes("default-src 'self'");
});
await check("cookies are secure", async () => {
  const cookie = (await get("/api/auth/csrf")).headers.get("set-cookie") ?? "";
  return /secure/i.test(cookie) && /httponly/i.test(cookie) && /samesite=strict/i.test(cookie);
});
for (const path of ["/api/receipts", "/api/users", "/api/settings"]) {
  await check(`${path} needs sign-in`, async () => (await get(path)).status === 401);
}
await check("changes without a token are refused", async () => (await get("/api/auth/login", { method: "POST" })).status === 403);
await check("the app can be installed", async () => (await get("/manifest.webmanifest")).ok && (await get("/sw.js")).ok);
console.log(failed ? `${failed} checks failed.` : "All checks passed.");
process.exitCode = failed ? 1 : 0;

export {};
