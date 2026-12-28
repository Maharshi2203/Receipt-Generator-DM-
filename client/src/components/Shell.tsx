import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { NavLink } from "react-router";
import type { Session } from "@receipt/shared";
import { useSignOut } from "../auth/session";
import { Icon, type IconName } from "./Icon";
import { Avatar, FormError, Spinner } from "./ui";

const account = { to: "/account", label: "Account", icon: "account" } as const;
const links: Record<Session["user"]["role"], { to: string; label: string; icon: IconName }[]> = {
  ADMIN: [
    { to: "/receipts", label: "Receipts", icon: "receipt" },
    { to: "/users", label: "Users", icon: "users" },
    { to: "/settings", label: "Settings", icon: "settings" },
    account,
  ],
  USER: [{ to: "/receipts", label: "My receipts", icon: "receipt" }, account],
};

const Logo = ({ className }: { className: string }) => (
  <img src="/logo.webp" alt="" width="144" height="144" className={`shrink-0 rounded-full ring-2 ring-gold ${className}`} />
);

interface MenuProps {
  session: Session;
  title: string;
  signingOut: boolean;
  onSignOut: () => void;
}

/** A fixed side menu on computers. Phones and tablets get a top bar that opens the same menu. */
export function Shell({ session, children }: { session: Session; children: ReactNode }) {
  const signOut = useMutation({ mutationFn: useSignOut() });
  const drawer = useRef<HTMLDialogElement>(null);
  const title = session.organisationName || "Receipts";
  const menu = { session, title, signingOut: signOut.isPending, onSignOut: () => signOut.mutate() };
  return (
    <>
      <aside className="on-dark fixed inset-y-0 left-0 z-10 w-64 overflow-y-auto bg-maroon text-white max-lg:hidden">
        <Menu {...menu} label="Main" />
      </aside>
      <header className="on-dark sticky top-0 z-10 bg-maroon pt-[env(safe-area-inset-top)] text-white shadow-md lg:hidden">
        <div className="page-x flex min-h-15 items-center gap-2 py-1.5">
          <button
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            onClick={() => drawer.current?.showModal()}
            className="-ml-2 grid size-11 shrink-0 touch-manipulation place-items-center rounded-lg transition-colors hover:bg-white/10 active:bg-white/20"
          >
            <Icon name="menu" className="size-6" />
          </button>
          <Logo className="size-9" />
          <p className="ml-1 min-w-0 leading-relaxed font-semibold break-words">{title}</p>
        </div>
      </header>
      <Drawer ref={drawer} {...menu} />
      <div className="lg:pl-64 print:pl-0">
        <main className="page-x mx-auto max-w-6xl pt-6 pb-[max(2rem,env(safe-area-inset-bottom))] lg:px-8 lg:pt-8 print:max-w-none print:p-0">
          <FormError error={signOut.error} />
          {children}
        </main>
      </div>
    </>
  );
}

function Menu({ session: { user }, title, signingOut, onSignOut, label, onClose }: MenuProps & { label: string; onClose?: () => void }) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-start gap-3 px-4 pt-5 pb-4">
        <Logo className="size-12" />
        <p className="min-w-0 flex-1 self-center leading-relaxed font-semibold break-words">{title}</p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="-mr-2 grid size-11 shrink-0 touch-manipulation place-items-center rounded-lg hover:bg-white/10 active:bg-white/20"
          >
            <Icon name="close" />
          </button>
        )}
      </div>
      <nav aria-label={label} className="flex-1 space-y-1 border-t border-white/15 px-3 py-4">
        {links[user.role].map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            onClick={onClose}
            className={({ isActive }) =>
              `flex min-h-11 touch-manipulation items-center gap-3 rounded-lg px-3 font-medium transition-colors ${isActive ? "bg-white text-maroon" : "text-white/85 hover:bg-white/10 hover:text-white active:bg-white/20"}`
            }
          >
            <Icon name={link.icon} />
            {link.label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/15 p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar name={user.name} className="bg-gold text-maroon" />
          <div className="min-w-0">
            <p className="font-semibold break-words">{user.name}</p>
            <p className="text-sm break-words text-white/75">
              {user.username} · {user.role === "ADMIN" ? "Admin" : "User"}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={signingOut}
          aria-busy={signingOut}
          onClick={() => {
            onClose?.();
            onSignOut();
          }}
          className="mt-1 flex min-h-11 w-full touch-manipulation items-center gap-3 rounded-lg px-3 font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white active:bg-white/20 disabled:opacity-60"
        >
          {signingOut ? <Spinner /> : <Icon name="signOut" />}
          Sign out
        </button>
      </div>
    </div>
  );
}

/** A modal dialog already keeps focus inside, closes on Escape and blocks the page behind it. */
function Drawer({ ref, ...menu }: MenuProps & { ref: RefObject<HTMLDialogElement | null> }) {
  const close = () => ref.current?.close();
  useEffect(() => {
    // Turning a tablet sideways brings the side menu back, and an open drawer would then block it.
    const wide = window.matchMedia?.("(min-width: 64rem)");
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
      className="drawer on-dark m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-maroon text-white shadow-xl"
    >
      <div className="min-h-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] *:min-h-dvh">
        <Menu {...menu} label="Menu" onClose={close} />
      </div>
    </dialog>
  );
}

/** The frame around every page for people who are not signed in. */
export function EntryLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col items-center justify-center bg-maroon px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-20 text-center text-white lg:py-10">
        <img src="/splash.webp" alt="" width="512" height="512" className="h-auto w-28 rounded-full shadow-xl ring-4 ring-gold lg:w-72" />
        <p className="mt-4 text-2xl font-bold lg:mt-8 lg:text-4xl">Receipts</p>
        <p className="mt-1 text-white/80 lg:mt-2 lg:text-lg">Issue, view and share receipts</p>
      </div>
      <main className="px-4 pb-10 max-lg:-mt-12 lg:flex lg:flex-col lg:justify-center lg:px-8 lg:py-10">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

/** One message or form for people who are not signed in. */
export function EntryPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <EntryLayout>
      <div className="card p-5 shadow-lg sm:p-8">
        <h1 className="text-2xl font-bold">{title}</h1>
        {intro && <p className="mt-1 text-muted">{intro}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </EntryLayout>
  );
}
