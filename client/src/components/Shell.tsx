import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { NavLink } from "react-router";
import type { Session } from "@receipt/shared";
import { useSignOut } from "../auth/session";
import { Button, FormError } from "./ui";

const links = {
  ADMIN: [
    { to: "/receipts", label: "Receipts" },
    { to: "/users", label: "Users" },
    { to: "/settings", label: "Settings" },
    { to: "/account", label: "Account" },
  ],
  USER: [{ to: "/account", label: "Account" }],
};

export function Shell({ session, children }: { session: Session; children: ReactNode }) {
  const signOut = useMutation({ mutationFn: useSignOut() });
  return (
    <>
      <header className="border-b-4 border-double border-brand bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 pt-3">
          <p className="min-w-0 truncate text-lg font-bold text-brand">{session.organisationName || "Receipts"}</p>
          <Button variant="secondary" className="shrink-0" busy={signOut.isPending} onClick={() => signOut.mutate()}>
            Sign out
          </Button>
        </div>
        <nav aria-label="Main" className="mx-auto flex max-w-4xl overflow-x-auto px-1">
          {links[session.user.role].map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `flex min-h-11 items-center border-b-2 px-3 font-medium ${isActive ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">
        <FormError error={signOut.error} />
        {children}
      </main>
    </>
  );
}

/** Centred page for people who are not signed in. */
export function EntryPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-8">
      <div className="rounded-2xl border-4 border-double border-brand bg-white p-5 sm:p-8">
        <h1 className="text-2xl font-bold text-brand">{title}</h1>
        {intro && <p className="mt-1 text-muted">{intro}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
