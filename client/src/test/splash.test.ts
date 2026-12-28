import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hideSplash } from "../lib/splash";

const splash = () => document.getElementById("splash");

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
  vi.spyOn(performance, "now").mockImplementation(() => Date.now());
  vi.setSystemTime(0);
  document.body.innerHTML = '<div id="splash"></div><div id="root"><p>page</p></div>';
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

it("plays in full the first time and briefly after a refresh", () => {
  const page = document.body.innerHTML;
  hideSplash(new QueryClient());
  vi.advanceTimersByTime(4900);
  expect(splash()).not.toHaveClass("done");
  vi.advanceTimersByTime(400);
  expect(splash()).toBeNull();

  vi.setSystemTime(0);
  document.body.innerHTML = page;
  hideSplash(new QueryClient());
  vi.advanceTimersByTime(900);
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
