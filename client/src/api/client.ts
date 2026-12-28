import { CSRF_HEADER, type ApiErrorBody } from "@receipt/shared";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

let csrfToken: string | undefined;
let refreshing: Promise<boolean> | undefined;
let sessionLost: () => void = () => {};

/** Called when the server says the session is over and it cannot be renewed. */
export function onSessionLost(handler: () => void): void {
  sessionLost = handler;
}

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`/api${path}`, { ...init, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "NETWORK", "Could not reach the server. Check your connection and try again.");
  }
}

async function toError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  if (body?.error) return new ApiError(res.status, body.error.code, body.error.message, body.error.fields);
  return new ApiError(res.status, "UNKNOWN", "Something went wrong. Please try again.");
}

async function csrf(): Promise<string> {
  if (!csrfToken) {
    const res = await send("/auth/csrf", {});
    if (!res.ok) throw await toError(res);
    csrfToken = ((await res.json()) as { token: string }).token;
  }
  return csrfToken;
}

async function attempt(method: string, path: string, body: unknown): Promise<Response> {
  const run = async () => {
    const headers: Record<string, string> = {};
    if (method !== "GET") headers[CSRF_HEADER] = await csrf();
    if (body instanceof Blob) headers["content-type"] = body.type;
    else if (body !== undefined) headers["content-type"] = "application/json";
    const content = body === undefined || body instanceof Blob ? body : JSON.stringify(body);
    return send(path, { method, headers, body: content ?? null });
  };
  const res = await run();
  if (res.status !== 403) return res;
  const error = await toError(res);
  if (error.code !== "CSRF") throw error;
  csrfToken = undefined;
  return run();
}

/** Requests that expire together share one refresh. */
function refresh(): Promise<boolean> {
  refreshing ??= attempt("POST", "/auth/refresh", undefined)
    .then(async (res) => {
      if (res.ok) return true;
      if (res.status === 401) return false;
      throw await toError(res);
    })
    .finally(() => {
      refreshing = undefined;
    });
  return refreshing;
}

async function authorised(method: string, path: string, body?: unknown): Promise<Response> {
  let res = await attempt(method, path, body);
  if (res.status === 401) {
    const error = await toError(res);
    if (error.code !== "UNAUTHENTICATED") throw error;
    if (await refresh()) res = await attempt(method, path, body);
    if (res.status === 401) {
      sessionLost();
      throw error;
    }
  }
  if (!res.ok) throw await toError(res);
  return res;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await authorised(method, path, body);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T = void>(path: string, body?: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
  /** Receipt pages arrive as HTML and are shown in a sandboxed frame. */
  html: async (path: string, body?: unknown) =>
    (await authorised(body === undefined ? "GET" : "POST", path, body)).text(),
  blob: async (path: string) => (await authorised("GET", path)).blob(),
};

export function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") search.set(key, String(value));
  return search.toString();
}
