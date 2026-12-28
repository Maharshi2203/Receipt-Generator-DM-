import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_KEYS,
  RELATIONS,
  RELATION_KEYS,
  TITLES,
  TITLE_KEYS,
  formatRupees,
  receiptFormSchema,
  todayInIndia,
  type PaymentMethod,
  type ReceiptContent,
  type ReceiptDto,
  type SettingsDto,
} from "@receipt/shared";
import { api } from "../api/client";
import { useSignedIn } from "../auth/session";
import { ReceiptFrame } from "../components/ReceiptFrame";
import { UserPicker, type PickedUser } from "../components/UserPicker";
import { Button, EmptyState, ErrorState, FormError, Loading, SelectField, TextField, buttonClass } from "../components/ui";
import { useForm } from "../lib/hooks";

export function NewReceiptPage() {
  const { user: me } = useSignedIn();
  const [params] = useSearchParams();
  const replaces = params.get("replaces");
  const settings = useQuery({ queryKey: ["settings", me.id], queryFn: () => api.get<SettingsDto>("/settings") });
  const original = useQuery({
    queryKey: ["receipt", me.id, replaces],
    queryFn: () => api.get<ReceiptDto>(`/receipts/${encodeURIComponent(replaces!)}`),
    enabled: replaces !== null,
  });

  if (settings.isPending || (replaces && original.isPending)) return <Loading label="Opening the form" />;
  if (settings.isError) return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
  if (original.isError) return <ErrorState error={original.error} onRetry={() => void original.refetch()} />;
  if (settings.data.missing.length) {
    return (
      <EmptyState title="Finish your settings first">
        <p className="mb-4">Add the {settings.data.missing.join(" and ")}. Receipts cannot be changed once issued.</p>
        <Link to="/settings" className={buttonClass()}>
          Open settings
        </Link>
      </EmptyState>
    );
  }
  return <ReceiptForm key={replaces} original={original.data} />;
}

function ReceiptForm({ original }: { original: ReceiptDto | undefined }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  // One key for this visit, so a repeated tap or a retry can never issue a second receipt.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [hasAccount, setHasAccount] = useState(!original || Boolean(original.admin?.linkedUser));
  const [person, setPerson] = useState<PickedUser | null>(original?.admin?.linkedUser ?? null);
  const [name, setName] = useState(original?.receivedFrom ?? "");
  const [method, setMethod] = useState<PaymentMethod>(original?.paymentMethod ?? "CASH");
  const [needsPerson, setNeedsPerson] = useState(false);
  const [preview, setPreview] = useState<{ content: ReceiptContent; html: string }>();

  const form = useForm(
    receiptFormSchema,
    async (content) => ({ content, html: await api.html("/receipts/preview", content) }),
    (result) => {
      setPreview(result);
      window.scrollTo(0, 0);
    },
  );
  const issue = useMutation({
    mutationFn: (content: ReceiptContent) => api.post<ReceiptDto>("/receipts", { ...content, idempotencyKey }),
    onSuccess: (receipt) => {
      void client.invalidateQueries({ queryKey: ["receipts"] });
      void client.invalidateQueries({ queryKey: ["receipt"] });
      void navigate(`/receipts/${receipt.id}`, { replace: true });
    },
  });
  const { errors } = form;

  return (
    <>
      {preview && (
        <section aria-label="Check the receipt" className="space-y-4">
          <h1 className="text-2xl font-bold">Check before issuing</h1>
          <p className="text-muted">
            The number is added when you issue it. After that it cannot be edited, only cancelled.
          </p>
          <ReceiptFrame html={preview.html} title="Receipt preview" />
          <dl className="rounded-xl border border-line bg-white shadow-xs px-4 py-3">
            <dt className="text-muted">Amount</dt>
            <dd className="text-xl font-bold">₹{formatRupees(preview.content.amountPaise)}</dd>
          </dl>
          <FormError error={issue.error} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={issue.isPending} onClick={() => setPreview(undefined)}>
              Go back
            </Button>
            <Button busy={issue.isPending} onClick={() => issue.mutate(preview.content)}>
              Issue receipt
            </Button>
          </div>
        </section>
      )}
      <form
        ref={form.ref}
        hidden={Boolean(preview)}
        onSubmit={(event) => {
          const missing = hasAccount && !person;
          setNeedsPerson(missing);
          if (missing) {
            event.preventDefault();
            event.currentTarget.querySelector<HTMLElement>("input[type=search]")?.focus();
          }
          else form.onSubmit(event);
        }}
        noValidate
        className="space-y-6"
      >
        <div>
          <h1 className="text-2xl font-bold">{original ? `Reissue ${original.number}` : "New receipt"}</h1>
          {original && <p className="text-muted">Correct what was wrong. The new receipt gets its own number.</p>}
        </div>
        {original && <input type="hidden" name="replacesReceiptId" value={original.id} />}

        <Section title="Who paid">
          <div role="radiogroup" aria-label="Recipient" className="grid gap-2 sm:grid-cols-2">
            {[
              { value: true, label: "Has an account", hint: "They can see and download it" },
              { value: false, label: "One-time recipient", hint: "You can link an account later" },
            ].map((option) => (
              <label
                key={option.label}
                className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${hasAccount === option.value ? "border-brand bg-brand-soft" : "border-line"}`}
              >
                <input
                  type="radio"
                  name="recipient"
                  checked={hasAccount === option.value}
                  onChange={() => {
                    setHasAccount(option.value);
                    setNeedsPerson(false);
                  }}
                  className="mt-0.5 size-5 shrink-0 accent-brand"
                />
                <span>
                  <span className="block font-medium">{option.label}</span>
                  <span className="text-sm text-muted">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
          {hasAccount ? (
            <>
              <UserPicker
                value={person}
                error={errors.userId ?? (needsPerson ? "Choose the person" : undefined)}
                onChange={(user) => {
                  setPerson(user);
                  setNeedsPerson(false);
                  if (user && (!name || name === person?.name)) setName(user.name);
                }}
              />
              <input type="hidden" name="userId" value={person?.id ?? ""} />
            </>
          ) : (
            <TextField
              label="WhatsApp number (optional)"
              name="recipientPhone"
              type="tel"
              autoComplete="off"
              defaultValue={original?.admin?.recipientPhone ?? ""}
              error={errors.recipientPhone}
            />
          )}
        </Section>

        <Section title="On the receipt">
          <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
            <SelectField label="Title" name="title" defaultValue={original?.title ?? "SHRIMAN"} error={errors.title}>
              {TITLE_KEYS.map((key) => (
                <option key={key} value={key}>
                  {TITLES[key].hindi}, {TITLES[key].english}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Received from"
              name="receivedFrom"
              autoComplete="off"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              hint="Printed exactly as typed. Hindi, Gujarati and English all work."
              error={errors.receivedFrom}
            />
            <SelectField
              label="Relation (optional)"
              name="relation"
              defaultValue={original?.relation ?? ""}
              error={errors.relation}
            >
              <option value="">None</option>
              {RELATION_KEYS.map((key) => (
                <option key={key} value={key}>
                  {RELATIONS[key].hindi}, {RELATIONS[key].english}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Relative's name (optional)"
              name="relativeName"
              autoComplete="off"
              maxLength={80}
              defaultValue={original?.relativeName ?? ""}
              error={errors.relativeName}
            />
          </div>
          <TextField
            label="Place (optional)"
            name="place"
            autoComplete="off"
            maxLength={80}
            defaultValue={original?.place ?? ""}
            error={errors.place}
          />
        </Section>

        <Section title="Payment">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Amount in rupees"
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              defaultValue={original ? formatRupees(original.amountPaise) : ""}
              hint="The amount in words is written for you"
              error={errors.amount ?? errors.amountPaise}
            />
            <TextField
              label="Date"
              name="date"
              type="date"
              max={todayInIndia()}
              defaultValue={original?.date ?? todayInIndia()}
              error={errors.date}
            />
            <SelectField
              label="Payment method"
              name="paymentMethod"
              value={method}
              onChange={(event) => setMethod(event.target.value as PaymentMethod)}
              error={errors.paymentMethod}
            >
              {PAYMENT_METHOD_KEYS.map((key) => (
                <option key={key} value={key}>
                  {PAYMENT_METHODS[key].english}
                </option>
              ))}
            </SelectField>
            <TextField
              label={
                method === "CASH" ? "Reference number (optional)" : method === "CHEQUE" ? "Cheque number" : "Reference number"
              }
              name="referenceNumber"
              autoComplete="off"
              maxLength={40}
              defaultValue={original?.referenceNumber ?? ""}
              error={errors.referenceNumber}
            />
          </div>
          <TextField
            label="Note (optional)"
            name="note"
            autoComplete="off"
            maxLength={40}
            defaultValue={original?.note ?? ""}
            hint="Printed beside the amount, such as मुख्य यजमान"
            error={errors.note}
          />
        </Section>

        <FormError error={form.error} />
        <Button type="submit" busy={form.busy} className="w-full sm:w-auto">
          Preview receipt
        </Button>
      </form>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4 rounded-xl border border-line bg-white shadow-xs p-4">
      <legend className="px-1 text-lg font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}
