import puppeteer, { type Browser } from "puppeteer";
import { RECEIPT_HEIGHT, RECEIPT_WIDTH } from "@receipt/shared";
import { env } from "../config/env";
import { AppError } from "../lib/errors";

export type FileFormat = "png" | "pdf";
export const MIME_TYPES: Record<FileFormat, string> = { png: "image/png", pdf: "application/pdf" };

const TIMEOUT = 20_000;
const MAX_WAITING = 40;

let launching: Promise<Browser> | undefined;

/** One browser serves every request. It starts on first use, and again if it ever stops. */
async function getBrowser(): Promise<Browser> {
  const current = await launching?.catch(() => undefined);
  if (current?.connected) return current;
  launching = puppeteer.launch({
    ...(env.CHROME_PATH && { executablePath: env.CHROME_PATH }),
    // With a pipe, the browser also stops if this process is killed.
    pipe: true,
    timeout: TIMEOUT,
    // A second barrier behind the request filter below: no outside address can be found.
    args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-extensions", ...(env.CHROME_SANDBOX === "false" ? ["--no-sandbox"] : [])],
  });
  return launching;
}

export async function closeBrowser(): Promise<void> {
  const current = await launching?.catch(() => undefined);
  launching = undefined;
  await current?.close();
}

let waiting = 0;
let last: Promise<unknown> = Promise.resolve();

/** Draws one file at a time. Chrome stalls when it captures several pages at once, and one takes under a second. */
async function takeTurn<T>(work: () => Promise<T>): Promise<T> {
  if (waiting >= MAX_WAITING) throw new AppError(503, "BUSY", "The server is busy. Please try again in a moment.");
  waiting++;
  const turn = last.then(work).finally(() => waiting--);
  last = turn.catch(() => {});
  return turn;
}

/** Draws a page from `renderReceipt` as a file. The page runs no script and can load only what is inside it. */
export function renderFile(html: string, format: FileFormat): Promise<Buffer> {
  return takeTurn(async () => {
    const context = await (await getBrowser()).createBrowserContext();
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(TIMEOUT);
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        void (request.url().startsWith("data:") ? request.continue() : request.abort()).catch(() => {});
      });
      await page.setViewport({ width: RECEIPT_WIDTH, height: RECEIPT_HEIGHT, deviceScaleFactor: 2 });
      await page.setContent(html, { waitUntil: "load" });
      await page.evaluate("document.fonts.ready.then(() => true)");
      const bytes =
        format === "png"
          ? await page.screenshot({ type: "png" })
          : await page.pdf({ preferCSSPageSize: true, printBackground: true, timeout: TIMEOUT });
      return Buffer.from(bytes);
    } finally {
      await context.close().catch(() => {});
    }
  });
}
