// Tries the built app the way production runs it: sign in, set up, issue a receipt and download both files.
// It issues a real receipt, so the automatic checks run it against a throwaway database only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const { SMOKE_URL: base, APP_ORIGIN: origin, ADMIN_USERNAME: username, ADMIN_PASSWORD: password } = process.env;
const cookies = new Map();
let token = "";
async function call(method, path, body, type = "application/json") {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { origin, "x-csrf-token": token, cookie: [...cookies].map((c) => c.join("=")).join("; "), ...(body && { "content-type": type }) },
    body: body && type === "application/json" ? JSON.stringify(body) : body,
  });
  for (const line of res.headers.getSetCookie()) {
    const [, name, value] = /^([^=]+)=([^;]*)/.exec(line);
    assert.match(line, /Secure/, "cookies must be secure");
    cookies.set(name, value);
  }
  assert.ok(res.ok, `${method} ${path}: ${res.status} ${res.ok ? "" : await res.clone().text()}`);
  return res;
}

for (let i = 0; ; i++) {
  if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break;
  assert.ok(i < 60, "the app did not start");
  await new Promise((r) => setTimeout(r, 1000));
}
const page = await fetch(`${base}/receipts`);
assert.match(await page.text(), /id="root"/);
assert.match(page.headers.get("content-security-policy"), /default-src 'self'/);

token = (await (await call("GET", "/auth/csrf")).json()).token;
await call("POST", "/auth/login", { username, password });
assert.ok((await (await call("GET", "/settings")).json()).missing.length, "this database is already in use, so nothing was issued");
await call("PUT", "/settings", { invocation: "", name: "नमूना समाज", contactNumbers: "", purposeLine: "प्रयोजनार्थ सधन्यवाद प्राप्त हुए।" });
await call("PUT", "/settings/images/signature", readFileSync(new URL("../../client/public/icon-192.png", import.meta.url)), "image/png");
const receipt = await (
  await call("POST", "/receipts", { date: "2026-01-01", title: "SHRIMAN", receivedFrom: "राम शर्मा", amountPaise: 17100000, paymentMethod: "CASH", paymentReceivedBy: "कौशिकभाई", idempotencyKey: randomUUID() })
).json();
assert.equal(receipt.number, "#0166");
for (const [format, start] of [["png", "\x89PNG"], ["pdf", "%PDF"]]) {
  const file = Buffer.from(await (await call("GET", `/receipts/${receipt.id}/${format}`)).arrayBuffer());
  assert.equal(file.subarray(0, 4).toString("latin1"), start);
  assert.ok(file.length > 20_000, `${format} is too small`);
}
console.log("Smoke test passed: signed in, issued #0166, and downloaded its PNG and PDF.");
