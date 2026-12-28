import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import type { Session } from "@receipt/shared";
import { App } from "../App";
import { onSessionLost } from "../api/client";
import { replaceSession } from "../auth/session";
import { createQueryClient } from "../lib/queryClient";

export type Handler = (body: unknown, url: URL) => { status?: number; body?: unknown };

export const failure = (status: number, code: string, message: string, fields?: Record<string, string>) => ({
  status,
  body: { error: { code, message, fields } },
});

export const signedIn = (role: "ADMIN" | "USER"): Session => ({
  organisationName: "Test Samaj",
  user: { id: "a".repeat(24), name: "Asha Patel", username: "asha", phone: "+919876543210", role },
});

/** Answers API calls from a table keyed by method and path, and records each one. */
export function mockApi(routes: Record<string, Handler>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, "http://localhost");
    const key = `${init.method ?? "GET"} ${url.pathname.replace("/api", "")}`;
    calls.push(key);
    if (key === "GET /auth/csrf") return Response.json({ token: "csrf-token" });
    const handler = routes[key];
    const { status = 200, body } = handler
      ? handler(init.body ? JSON.parse(init.body as string) : undefined, url)
      : failure(401, "UNAUTHENTICATED", "Please sign in.");
    return status === 204 ? new Response(null, { status }) : Response.json(body, { status });
  });
  return calls;
}

export function renderApp(path: string) {
  const client = createQueryClient();
  onSessionLost(() => replaceSession(client, null));
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
