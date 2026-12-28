import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import { Navigate } from "react-router";
import type { Role, Session } from "@receipt/shared";
import { ApiError, api } from "../api/client";
import { ErrorState, Loading } from "../components/ui";

export const SESSION_KEY = ["session"];

export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => {
      try {
        return await api.get<Session>("/auth/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

/** Drops everything the previous account loaded before showing the next one. */
export function replaceSession(client: QueryClient, session: Session | null): void {
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] });
  client.setQueryData(SESSION_KEY, session);
}

export function useSignOut() {
  const client = useQueryClient();
  return async () => {
    await api.post("/auth/logout");
    replaceSession(client, null);
  };
}

export const homeOf = (session: Session) => (session.user.role === "ADMIN" ? "/receipts" : "/account");

const SignedIn = createContext<Session | null>(null);

/** Only decides what to show. The server enforces access on every request. */
export function Require({ roles, children }: { roles: Role[]; children: (session: Session) => ReactNode }) {
  const { data: session, isPending, error, refetch } = useSession();
  if (isPending) return <Loading label="Opening your account" />;
  if (session === undefined) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (session === null) return <Navigate to="/login" replace />;
  if (!roles.includes(session.user.role)) return <Navigate to={homeOf(session)} replace />;
  return <SignedIn value={session}>{children(session)}</SignedIn>;
}

/** Comes from `Require`, so a page never sees its session disappear before it is replaced by the sign-in page. */
export function useSignedIn(): Session {
  const session = useContext(SignedIn);
  if (!session) throw new Error("This page must be inside Require");
  return session;
}
