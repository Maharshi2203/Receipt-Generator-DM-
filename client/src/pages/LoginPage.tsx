import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Navigate, NavLink, useSearchParams } from "react-router";
import { loginSchema, signUpSchema, type Session } from "@receipt/shared";
import { api } from "../api/client";
import { homeOf, replaceSession, useSession } from "../auth/session";
import { Button, FormError, TextField } from "../components/ui";
import { useForm } from "../lib/hooks";

function EntryTabs({ title, children }: { title: string; children: ReactNode }) {
  const { data: session } = useSession();
  if (session) return <Navigate to={homeOf(session)} replace />;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-8">
      <h1 className="sr-only">{title}</h1>
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <nav aria-label="Sign in or sign up" className="grid grid-cols-2 border-b border-line">
          {[
            { to: "/login", label: "Sign in" },
            { to: "/signup", label: "Sign up" },
          ].map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `flex min-h-13 items-center justify-center border-b-3 text-lg font-semibold ${isActive ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-5">{children}</div>
      </div>
    </main>
  );
}

const Notice = ({ children }: { children: ReactNode }) => (
  <p role="status" className="rounded-lg bg-emerald-100 px-3 py-2 text-emerald-900">
    {children}
  </p>
);

export function LoginPage() {
  const client = useQueryClient();
  const [params] = useSearchParams();
  const form = useForm(
    loginSchema,
    (values) => api.post<Session>("/auth/login", values),
    (session) => replaceSession(client, session),
  );
  return (
    <EntryTabs title="Sign in">
      <form ref={form.ref} onSubmit={form.onSubmit} noValidate className="space-y-4">
        {params.has("activated") && <Notice>Your password is set. Sign in to continue.</Notice>}
        <TextField
          label="Username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          error={form.errors.username}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={form.errors.password}
        />
        <FormError error={form.error} />
        <Button type="submit" busy={form.busy} className="w-full">
          Sign in
        </Button>
        <p className="text-center text-sm text-muted">Forgot your password? Ask your admin for a new link.</p>
      </form>
    </EntryTabs>
  );
}

export function SignUpPage() {
  const client = useQueryClient();
  const form = useForm(
    signUpSchema,
    (values) => api.post<Session>("/auth/signup", values),
    (session) => replaceSession(client, session),
  );
  return (
    <EntryTabs title="Sign up">
      <form ref={form.ref} onSubmit={form.onSubmit} noValidate className="space-y-4">
        <TextField
          label="Username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          hint="Anything you like, such as your name"
          error={form.errors.username}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          error={form.errors.password}
        />
        <TextField
          label="Phone number"
          name="phone"
          type="tel"
          autoComplete="tel"
          hint="So your admin knows it is you"
          error={form.errors.phone}
        />
        <FormError error={form.error} />
        <Button type="submit" busy={form.busy} className="w-full">
          Sign up
        </Button>
      </form>
    </EntryTabs>
  );
}
