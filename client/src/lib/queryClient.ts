import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";

/** Retries only connection and server failures. Repeating a refused request cannot help. */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        retry: (count, error) => count < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500),
      },
    },
  });
