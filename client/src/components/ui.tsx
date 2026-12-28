import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

const buttonStyles = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "border border-line bg-white text-ink hover:bg-paper",
  danger: "border border-brand bg-white text-brand hover:bg-brand-soft",
};

export const buttonClass = (variant: keyof typeof buttonStyles = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-center font-semibold shadow-xs transition-[background-color,transform] touch-manipulation active:not-disabled:scale-[0.98] motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-60 sm:px-4 ${buttonStyles[variant]}`;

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

const controlClass = (invalid: boolean) =>
  `min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-base ${invalid ? "border-brand" : "border-line"}`;

interface FieldProps {
  label: string;
  error?: string | undefined;
  hint?: string;
}

function Field({ label, error, hint, children }: FieldProps & { children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">
        {label}
      </label>
      {children(id, note ? `${id}-note` : undefined)}
      {note && (
        <p id={`${id}-note`} className={`mt-1 text-sm ${error ? "font-medium text-brand" : "text-muted"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, error, hint, ...props }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} error={error} {...(hint && { hint })}>
      {(id, describedBy) => (
        <input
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

export function SelectField({ label, error, hint, ...props }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} error={error} {...(hint && { hint })}>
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
    <p role="alert" className="rounded-lg border border-brand/40 bg-brand-soft px-3 py-2 text-brand-dark">
      {children}
    </p>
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

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white px-4 py-12 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mt-2 text-muted">{children}</div>}
    </div>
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
    <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap ${badge?.className ?? ""}`}>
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
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md flex-col overflow-hidden rounded-2xl bg-white text-ink shadow-xl backdrop:bg-black/50 open:flex"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5 pb-3">
        <h2 id={titleId} className="min-w-0 text-xl font-bold break-words">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center touch-manipulation rounded-lg text-2xl hover:bg-paper active:bg-brand-soft"
        >
          ×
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
      <span className="text-muted">
        Page {page} of {pages}
      </span>
      <Button variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </Button>
    </nav>
  );
}
