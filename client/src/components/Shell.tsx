import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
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
  USER: [
    { to: "/receipts", label: "My receipts" },
    { to: "/account", label: "Account" },
  ],
};

export function Shell({ session, children }: { session: Session; children: ReactNode }) {
  const signOut = useMutation({ mutationFn: useSignOut() });
  const drawer = useRef<HTMLDialogElement>(null);
  const { user } = session;
  const title = session.organisationName || "Receipts";
  return (
    <>
      <header className="sticky top-0 z-10 border-b-4 border-double border-brand bg-white pt-[env(safe-area-inset-top)]">
        <div className="page-x mx-auto flex max-w-5xl items-center gap-2 py-2 md:justify-between md:gap-3 md:pt-3 md:pb-0">
          <button
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            onClick={() => drawer.current?.showModal()}
            className="-ml-2 grid size-11 shrink-0 touch-manipulation place-items-center rounded-lg text-brand transition-colors hover:bg-paper active:bg-brand-soft md:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <p className="line-clamp-2 min-w-0 leading-snug font-bold text-brand md:text-lg">{title}</p>
          <Button
            variant="secondary"
            className="shrink-0 max-md:hidden"
            busy={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
          </Button>
        </div>
        <nav aria-label="Main" className="mx-auto flex max-w-5xl px-1 max-md:hidden">
          {links[user.role].map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `flex min-h-11 items-center border-b-2 px-3 font-medium transition-colors ${isActive ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <Drawer ref={drawer} session={session} title={title} signingOut={signOut.isPending} onSignOut={() => signOut.mutate()} />
      <main className="page-x mx-auto max-w-5xl pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:pt-6 print:max-w-none print:p-0">
        <FormError error={signOut.error} />
        {children}
      </main>
    </>
  );
}

/** The phone menu. A modal dialog already keeps focus inside, closes on Escape and blocks the page behind it. */
function Drawer({
  ref,
  session: { user },
  title,
  signingOut,
  onSignOut,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  session: Session;
  title: string;
  signingOut: boolean;
  onSignOut: () => void;
}) {
  const close = () => ref.current?.close();
  useEffect(() => {
    // Turning a tablet sideways brings the tabs back, and an open menu would then block them.
    const wide = window.matchMedia?.("(min-width: 48rem)");
    const onChange = () => ref.current?.close();
    wide?.addEventListener("change", onChange);
    return () => wide?.removeEventListener("change", onChange);
  }, [ref]);
  return (
    <dialog
      ref={ref}
      aria-label="Menu"
      // Everything inside is covered by the panel, so a click on the dialog itself is on the backdrop.
      onClick={(event) => event.target === event.currentTarget && close()}
      className="drawer m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-white text-ink shadow-xl"
    >
      <div className="flex min-h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
        <div className="flex items-start justify-between gap-2 border-b-4 border-double border-brand py-3 pr-2 pl-4">
          <p className="min-w-0 pt-2 leading-snug font-bold break-words text-brand">{title}</p>
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="grid size-11 shrink-0 touch-manipulation place-items-center rounded-lg text-2xl hover:bg-paper active:bg-brand-soft"
          >
            ×
          </button>
        </div>
        <nav aria-label="Menu" className="flex-1 space-y-1 p-2">
          {links[user.role].map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={close}
              className={({ isActive }) =>
                `flex min-h-12 touch-manipulation items-center rounded-lg px-3 text-lg font-medium transition-colors ${isActive ? "bg-brand-soft text-brand" : "hover:bg-paper active:bg-paper"}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-3 border-t border-line p-4">
          <div>
            <p className="font-semibold break-words">{user.name}</p>
            <p className="text-sm break-words text-muted">
              {user.username} · {user.role === "ADMIN" ? "Admin" : "User"}
            </p>
          </div>
          <Button
            variant="secondary"
            className="w-full"
            busy={signingOut}
            onClick={() => {
              close();
              onSignOut();
            }}
          >
            Sign out
          </Button>
        </div>
      </div>
    </dialog>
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
