import { Capacitor } from "@capacitor/core";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi, type MockInstance } from "vitest";
import { hideSplash } from "../lib/splash";

const splash = () => document.getElementById("splash");
let listening: MockInstance<typeof document.addEventListener>;

beforeEach(() => {
  listening = vi.spyOn(document, "addEventListener");
  vi.useFakeTimers();
  vi.spyOn(performance, "now").mockImplementation(() => Date.now());
  vi.setSystemTime(0);
  document.body.innerHTML = '<div id="splash"></div><div id="root"><p>page</p></div>';
});
afterEach(() => {
  for (const [type, listener] of listening.mock.calls) document.removeEventListener(type, listener);
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

it("plays in full every time the page is opened", () => {
  const page = document.body.innerHTML;
  hideSplash(new QueryClient());
  vi.advanceTimersByTime(4900);
  expect(splash()).not.toHaveClass("done");
  vi.advanceTimersByTime(400);
  expect(splash()).toBeNull();

  vi.setSystemTime(0);
  document.body.innerHTML = page;
  hideSplash(new QueryClient());
  vi.advanceTimersByTime(4900);
  expect(splash()).not.toHaveClass("done");
  vi.advanceTimersByTime(400);
  expect(splash()).toBeNull();
});

const comeBackAfter = (time: number) => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(time);
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event("visibilitychange"));
};

it("plays again when the installed app is reopened, but not after a short absence", () => {
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  hideSplash(new QueryClient());
  vi.advanceTimersByTime(5400);
  comeBackAfter(20_000);
  expect(splash()).toBeNull();
  comeBackAfter(60_000);
  expect(splash()).not.toHaveClass("done");
  expect(document.getElementById("root")).toHaveTextContent("page");
  vi.advanceTimersByTime(5400);
  expect(splash()).toBeNull();
});

it("does not play when returning to a browser tab", () => {
  hideSplash(new QueryClient());
  vi.advanceTimersByTime(5400);
  comeBackAfter(600_000);
  expect(splash()).toBeNull();
});

it("waits for the first data", async () => {
  const client = new QueryClient();
  let answer: (value: string) => void = () => {};
  void client.fetchQuery({ queryKey: ["session"], queryFn: () => new Promise<string>((resolve) => (answer = resolve)) });
  hideSplash(client);
  await vi.advanceTimersByTimeAsync(6000);
  expect(splash()).not.toHaveClass("done");
  answer("ready");
  await vi.advanceTimersByTimeAsync(400);
  expect(splash()).toBeNull();
});

it("does not hide the page for ever when the server is slow", async () => {
  const client = new QueryClient();
  void client.fetchQuery({ queryKey: ["session"], queryFn: () => new Promise<string>(() => {}) });
  hideSplash(client);
  await vi.advanceTimersByTimeAsync(8500);
  expect(splash()).toBeNull();
});
