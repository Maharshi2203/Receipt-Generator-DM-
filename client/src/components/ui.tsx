import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { Icon, type IconName } from "./Icon";

const buttonStyles = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "border border-line bg-white text-ink hover:border-muted/40 hover:bg-paper",
  danger: "border border-brand/40 bg-white text-brand hover:bg-brand-soft",
};

export const buttonClass = (variant: keyof typeof buttonStyles = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-center font-semibold shadow-xs transition-[background-color,border-color,transform] touch-manipulation active:not-disabled:scale-[0.98] motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-60 sm:px-4 ${buttonStyles[variant]}`;

export function Button({
  variant,
  busy = false,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonStyles; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={busy || props.disabled}
      aria-busy={busy}
      className={`${buttonClass(variant)} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
    />
  );
}

export const controlClass = (invalid: boolean) =>
  `min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-base shadow-xs transition-colors ${invalid ? "border-brand" : "border-[#8b9691] hover:border-muted"}`;

/** Hindi after the English, with a slash between. Marked so screen readers use the right voice. */
export function Hindi({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`font-normal ${className}`}>
      / <span lang="hi">{children}</span>
    </span>
  );
}

/** A button's text in both languages. */
export function Both({ english, hindi }: { english: string; hindi: string }) {
  return (
    <span>
      {english} <Hindi>{hindi}</Hindi>
    </span>
  );
}

interface FieldProps {
  label: string;
  hindi?: string | undefined;
  error?: string | undefined;
  hint?: string;
}

export function Field({ label, hindi, error, hint, children }: FieldProps & { children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  const describedBy = [hindi && `${id}-hindi`, note && `${id}-note`].filter(Boolean).join(" ");
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline gap-x-1.5 text-[0.9375rem]">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {hindi && (
          <span id={`${id}-hindi`} className="text-muted">
            / <span lang="hi">{hindi}</span>
          </span>
        )}
      </div>
      {children(id, describedBy || undefined)}
      {note && (
        <p id={`${id}-note`} className={`mt-1 text-sm ${error ? "font-medium text-brand" : "text-muted"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, hindi, error, hint, ...props }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  const secret = props.type === "password";
  const search = props.type === "search";
  return (
    <Field label={label} hindi={hindi} error={error} {...(hint && { hint })}>
      {(id, describedBy) => (
        <div className="relative">
          {search && <Icon name="search" className="pointer-events-none absolute top-3 left-3 size-5 text-muted" />}
          <input
            {...props}
            type={secret && shown ? "text" : props.type}
            id={id}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={`${controlClass(Boolean(error))} ${secret ? "pr-18" : search ? "pl-10" : ""}`}
          />
          {secret && (
            <button
              type="button"
              aria-pressed={shown}
              onClick={() => setShown(!shown)}
              className="absolute inset-y-0 right-0 min-w-15 touch-manipulation rounded-lg px-3 text-sm font-semibold text-brand hover:underline"
            >
              {shown ? "Hide" : "Show"}
              <span className="sr-only"> password</span>
            </button>
          )}
        </div>
      )}
    </Field>
  );
}

export function SelectField({ label, hindi, error, hint, ...props }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} hindi={hindi} error={error} {...(hint && { hint })}>
      {(id, describedBy) => (
        <select
          {...props}
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={controlClass(Boolean(error))}
        />
      )}
    </Field>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex gap-2.5 rounded-lg border border-brand/30 bg-brand-soft px-3 py-2.5 text-left text-brand-dark">
      <Icon name="alert" className="mt-0.5 size-5" />
      <p className="min-w-0 break-words">{children}</p>
    </div>
  );
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");

/** Shows an error once: field errors appear beside their fields instead. */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  const fields = (error as { fields?: Record<string, string> }).fields;
  return fields && Object.keys(fields).length > 0 ? null : <Alert>{messageOf(error)}</Alert>;
}

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-muted">
      <Spinner />
      {label}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-12 text-center">
      <Alert>{messageOf(error)}</Alert>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export function EmptyState({ title, icon = "receipt", children }: { title: string; icon?: IconName; children?: ReactNode }) {
  return (
    <div className="card px-4 py-14 text-center">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-brand-soft text-brand">
        <Icon name={icon} className="size-7" />
      </span>
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mt-2 text-muted">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, intro, badge, children }: { title: string; intro?: ReactNode; badge?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3 *:shrink-0 lg:mb-6">
      <div className="min-w-0 flex-1 shrink!">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{title}</h1>
          {badge}
        </div>
        {intro && <p className="mt-1 text-muted">{intro}</p>}
      </div>
      {children}
    </div>
  );
}

/** The first letter of a name, keeping Hindi and Gujarati vowel signs with their letter. */
export function Avatar({ name, className = "" }: { name: string; className?: string }) {
  const [first] = new Intl.Segmenter().segment(name.trim().toUpperCase());
  return (
    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full font-bold ${className}`}>
      {first?.segment}
    </span>
  );
}

export function Details({ rows, stacked = false }: { rows: [string, ReactNode][]; stacked?: boolean }) {
  return (
    <dl className="divide-y divide-line px-5">
      {rows.map(([label, value]) => (
        <div key={label} className={`py-3 sm:grid sm:grid-cols-3 sm:gap-3 ${stacked ? "xl:block" : ""}`}>
          <dt className="text-sm text-muted sm:text-base">{label}</dt>
          <dd className="font-medium break-words sm:col-span-2">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const badges: Record<string, { label: string; className: string }> = {
  ACTIVE: { label: "Active", className: "bg-emerald-100 text-emerald-900" },
  PENDING: { label: "Waiting for password", className: "bg-amber-100 text-amber-900" },
  INACTIVE: { label: "Deactivated", className: "bg-stone-200 text-stone-800" },
  ISSUED: { label: "Issued", className: "bg-emerald-100 text-emerald-900" },
  CANCELLED: { label: "Cancelled", className: "bg-red-100 text-red-900" },
};

export function StatusBadge({ status }: { status: string }) {
  const badge = badges[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap ${badge?.className ?? ""}`}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {badge?.label ?? status}
    </span>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md flex-col overflow-hidden rounded-2xl bg-white text-ink shadow-xl backdrop:bg-black/60 open:flex"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5 pb-3">
        <h2 id={titleId} className="min-w-0 text-xl font-bold break-words">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center touch-manipulation rounded-lg text-muted hover:bg-paper active:bg-brand-soft"
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">{children}</div>
    </dialog>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </Button>
      <span className="text-center text-muted">
        Page {page} of {pages}
      </span>
      <Button variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </Button>
    </nav>
  );
}
