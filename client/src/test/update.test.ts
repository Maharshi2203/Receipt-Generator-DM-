import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keepUpToDate } from "../lib/update";

const page = (version: string) => `<script type="module" src="/assets/index-${version}.js"></script>`;
const reload = vi.fn();
let live: string;
let listener: () => void;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  reload.mockReset();
  history.replaceState(null, "", "/receipts");
  document.body.innerHTML = page("old") + '<main><input value="saved" /></main>';
  live = "new";
  vi.stubGlobal("fetch", vi.fn(async () => new Response(page(live))));
  const listen = vi.spyOn(document, "addEventListener").mockImplementation((_, added) => (listener = added as () => void));
  keepUpToDate(reload);
  listen.mockRestore();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

async function comeBackAfter(time: number) {
  vi.setSystemTime(Date.now() + time);
  listener();
  await new Promise((resolve) => setTimeout(resolve, 20));
}

it("loads the new version when the person returns", async () => {
  await comeBackAfter(10_000);
  expect(fetch).not.toHaveBeenCalled();
  await comeBackAfter(60_000);
  expect(reload).toHaveBeenCalledOnce();
});

it("leaves the page alone when nothing is new or there is no connection", async () => {
  live = "old";
  await comeBackAfter(60_000);
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
  await comeBackAfter(60_000);
  expect(reload).not.toHaveBeenCalled();
});

it("waits while something is being typed", async () => {
  const input = document.querySelector("input")!;
  input.value = "half typed";
  await comeBackAfter(60_000);
  expect(reload).not.toHaveBeenCalled();
  input.value = "saved";
  await comeBackAfter(1000);
  expect(reload).toHaveBeenCalledOnce();
});
