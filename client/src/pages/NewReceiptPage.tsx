import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  DEFAULT_NOTE,
  NO_CITY,
  PAYMENT_METHODS,
  PAYMENT_METHOD_KEYS,
  RECEIVERS,
  RELATIONS,
  RELATION_KEYS,
  TITLES,
  TITLE_KEYS,
  findReceiver,
  formatRupees,
  receiptFormSchema,
  todayInIndia,
  type MemberDto,
  type PaymentMethod,
  type ReceiptContent,
  type ReceiptDto,
  type Relation,
  type SettingsDto,
  type Title,
} from "@receipt/shared";
import { api } from "../api/client";
import { useSignedIn } from "../auth/session";
import { BackLink } from "../components/BackLink";
import { Icon } from "../components/Icon";
import { MemberNameField } from "../components/MemberNameField";
import { ReceiptFrame } from "../components/ReceiptFrame";
import { SlipPhotoField } from "../components/SlipPhoto";
import { UserPicker, type PickedUser } from "../components/UserPicker";
import {
  Both,
  Button,
  EmptyState,
  ErrorState,
  FormError,
  Hindi,
  Loading,
  PageHeader,
  SelectField,
  TextField,
  buttonClass,
} from "../components/ui";
import { useForm } from "../lib/hooks";


export function NewReceiptPage() {
  const { user: me } = useSignedIn();
  const [params] = useSearchParams();
  const replaces = params.get("replaces");
  const settings = useQuery({ queryKey: ["settings", me.id], queryFn: () => api.get<SettingsDto>("/settings") });
  const members = useQuery({ queryKey: ["members", me.id], queryFn: () => api.get<MemberDto[]>("/members") });
  const original = useQuery({
    queryKey: ["receipt", me.id, replaces],
    queryFn: () => api.get<ReceiptDto>(`/receipts/${encodeURIComponent(replaces!)}`),
    enabled: replaces !== null,
  });

  if (settings.isPending || members.isPending || (replaces && original.isPending)) return <Loading label="Opening the form" />;
  if (settings.isError) return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
  if (original.isError) return <ErrorState error={original.error} onRetry={() => void original.refetch()} />;
  if (settings.data.missing.length) {
    return (
      <EmptyState title="Finish your settings first" icon="settings">
        <p className="mb-4">Add the {settings.data.missing.join(" and ")}. Receipts cannot be changed once issued.</p>
        <Link to="/settings" className={buttonClass()}>
          Open settings
        </Link>
      </EmptyState>
    );
  }
  return <ReceiptForm key={replaces} original={original.data} members={members.data ?? []} />;
}

function ReceiptForm({ original, members }: { original: ReceiptDto | undefined; members: MemberDto[] }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  // One key for this visit, so a repeated tap or a retry can never issue a second receipt.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [hasAccount, setHasAccount] = useState(Boolean(original?.admin?.linkedUser));
  const [person, setPerson] = useState<PickedUser | null>(original?.admin?.linkedUser ?? null);
  const [lastPerson, setLastPerson] = useState(person);
  const [name, setName] = useState(original?.receivedFrom ?? "");
  const [title, setTitle] = useState<Title | "">(original ? (original.title ?? "") : "SHRIMAN");
  const [relation, setRelation] = useState<Relation | "">(original?.relation ?? "");
  const [relativeName, setRelativeName] = useState(original?.relativeName ?? "");
  // The receipt's place follows the city. A reissued receipt keeps its old place until a city is chosen.
  const [place, setPlace] = useState(original?.place ?? "");
  const [city, setCity] = useState(() => members.find((item) => item.city && item.city === original?.place)?.city ?? "");
  const [cityChanges, setCityChanges] = useState(0);
  const [member, setMember] = useState<MemberDto | null>(null);
  const [method, setMethod] = useState<PaymentMethod>(original?.paymentMethod ?? "CASH");
  const [slipPhotoId, setSlipPhotoId] = useState(original?.admin?.slipPhotoId ?? null);
  const [savingPhoto, setSavingPhoto] = useState(false);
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

  const cities = [...new Set([...members.flatMap((item) => item.city ?? []), ...(person?.city ? [person.city] : [])])].sort(new Intl.Collator("hi").compare);
  const inCity = city ? members.filter((item) => (item.city ?? NO_CITY) === city) : members;
  const chooseCity = (next: string) => {
    setCity(next);
    setCityChanges(next ? cityChanges + 1 : 0);
    setPlace(next === NO_CITY ? "" : next);
    // Someone from the last city should not stay on the receipt.
    if (next && member && name === member.name && (member.city ?? NO_CITY) !== next) {
      setName("");
      setMember(null);
    }
  };
  /** Fills in what the person gave at sign-up. Accounts without it never keep the last person's details. */
  const choosePerson = (next: PickedUser | null) => {
    setPerson(next);
    setNeedsPerson(false);
    if (!next) return;
    setLastPerson(next);
    const leftOver = lastPerson !== null && name === lastPerson.name;
    if (next.title || leftOver || !name) setName(next.name);
    if (!next.title && !leftOver) return;
    setMember(null);
    setTitle(next.title ?? "");
    setRelation(next.relation ?? "");
    setRelativeName(next.relativeName ?? "");
    setCity(next.city ?? "");
    setPlace(next.city ?? "");
    setCityChanges(0);
  };
  const chooseMember = (next: MemberDto) => {
    setMember(next);
    setName(next.name);
    setTitle(next.title ?? "");
    setPlace(next.city ?? "");
    setCity(next.city ?? NO_CITY);
    // Members on the list do not need an account.
    if (!person) {
      setHasAccount(false);
      setNeedsPerson(false);
    }
  };

  return (
    <div className="max-w-3xl">
      {!preview && <BackLink />}
      <Steps current={preview ? 1 : 0} />
      {preview && (
        <section aria-label="Check the receipt" className="space-y-5">
          <PageHeader
            title="Check before issuing"
            intro={
              <>
                After issuing, it can only be cancelled. <Hindi>जारी होने के बाद केवल रद्द हो सकती है।</Hindi>
              </>
            }
          />
          <ReceiptFrame html={preview.html} title="Receipt preview" />
          <dl className="card flex flex-wrap items-baseline justify-between gap-x-4 px-5 py-4">
            <dt className="text-muted">
              Amount <Hindi>राशि</Hindi>
            </dt>
            <dd className="text-2xl font-bold tabular-nums">₹{formatRupees(preview.content.amountPaise)}</dd>
          </dl>
          <FormError error={issue.error} />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button variant="secondary" disabled={issue.isPending} onClick={() => setPreview(undefined)}>
              <Both english="Go back" hindi="वापस जाएँ" />
            </Button>
            <Button busy={issue.isPending} onClick={() => issue.mutate(preview.content)}>
              <Both english="Issue receipt" hindi="रसीद जारी करें" />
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
        className="space-y-5"
      >
        <PageHeader
          title={original ? `Reissue ${original.number}` : "New receipt"}
        />
        <input type="hidden" name="place" value={place} />
        {original && <input type="hidden" name="replacesReceiptId" value={original.id} />}

        <Section title="Who paid" hindi="किसने भुगतान किया">
          <div role="radiogroup" aria-label="Recipient" className="grid gap-2 sm:grid-cols-2">
            {[
              { value: false, label: "One-time recipient", hindi: "एक बार के लिए" },
              { value: true, label: "Has an account", hindi: "खाता है" },
            ].map((option) => (
              <label
                key={option.label}
                className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${hasAccount === option.value ? "border-brand bg-brand-soft" : "border-line hover:bg-paper"}`}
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
                  <span className="block font-semibold">
                    {option.label} <Hindi className="text-muted">{option.hindi}</Hindi>
                  </span>
                </span>
              </label>
            ))}
          </div>
          {hasAccount ? (
            <>
              <UserPicker
                value={person}
                error={errors.userId ?? (needsPerson ? "Select the person" : undefined)}
                onChange={choosePerson}
              />
              <input type="hidden" name="userId" value={person?.id ?? ""} />
            </>
          ) : (
            <TextField
              label="WhatsApp number (optional)"
              hindi="व्हाट्सऐप नंबर"
              name="recipientPhone"
              type="tel"
              autoComplete="off"
              defaultValue={original?.admin?.recipientPhone ?? ""}
              error={errors.recipientPhone}
            />
          )}
        </Section>

        <Section title="On the receipt" hindi="रसीद पर">
          <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
            <SelectField
              label="City"
              hindi="शहर"
              value={city}
              disabled={!cities.length}
              onChange={(event) => chooseCity(event.target.value)}
              {...(!cities.length && { hint: "No member list yet" })}
            >
              <option value="">All cities / सभी शहर</option>
              {cities.map((item) => (
                <option key={item}>{item}</option>
              ))}
              {members.some((item) => !item.city) && <option value={NO_CITY}>No city / शहर नहीं</option>}
            </SelectField>
            <MemberNameField
              members={inCity}
              suggest={cityChanges}
              showCity={!city}
              value={name}
              onChange={setName}
              onPick={chooseMember}
              error={errors.receivedFrom}
            />
            <div className="sm:col-span-2 sm:max-w-56">
              <SelectField
                label="Title"
                hindi="संबोधन"
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value as Title)}
                error={errors.title}
              >
                {!title && <option value="">Select / चुनें</option>}
                {TITLE_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {TITLES[key].english} / {TITLES[key].hindi}
                  </option>
                ))}
              </SelectField>
            </div>
            <SelectField
              label="Relation (optional)"
              hindi="संबंध"
              name="relation"
              value={relation}
              onChange={(event) => setRelation(event.target.value as Relation | "")}
              error={errors.relation}
            >
              <option value="">None / कोई नहीं</option>
              {RELATION_KEYS.map((key) => (
                <option key={key} value={key}>
                  {RELATIONS[key].english} / {RELATIONS[key].hindi}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Relative's name (optional)"
              hindi="संबंधी का नाम"
              name="relativeName"
              autoComplete="off"
              maxLength={80}
              value={relativeName}
              onChange={(event) => setRelativeName(event.target.value)}
              error={errors.relativeName}
            />
          </div>
        </Section>

        <Section title="Payment" hindi="भुगतान">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Amount in rupees"
              hindi="राशि (रुपये में)"
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              defaultValue={original ? formatRupees(original.amountPaise) : ""}
              error={errors.amount ?? errors.amountPaise}
            />
            <TextField
              label="Date"
              hindi="दिनांक"
              name="date"
              type="date"
              max={todayInIndia()}
              defaultValue={original?.date ?? todayInIndia()}
              error={errors.date}
            />
            <SelectField
              label="Payment method"
              hindi="भुगतान विधि"
              name="paymentMethod"
              value={method}
              onChange={(event) => setMethod(event.target.value as PaymentMethod)}
              error={errors.paymentMethod}
            >
              {PAYMENT_METHOD_KEYS.filter((key) => key !== "ONLINE" || original?.paymentMethod === key).map((key) => (
                <option key={key} value={key}>
                  {PAYMENT_METHODS[key].english} / {PAYMENT_METHODS[key].hindi}
                </option>
              ))}
            </SelectField>
            <TextField
              label={
                method === "CASH" || method === "ONLINE" ? "Reference number (optional)" : method === "CHEQUE" ? "Cheque number" : "Reference number"
              }
              hindi={method === "CASH" ? "संदर्भ संख्या" : method === "CHEQUE" ? "चेक नंबर" : "संदर्भ संख्या"}
              name="referenceNumber"
              autoComplete="off"
              maxLength={40}
              defaultValue={original?.referenceNumber ?? ""}
              error={errors.referenceNumber}
            />
          </div>
          <SlipPhotoField value={slipPhotoId} error={errors.slipPhotoId} onChange={setSlipPhotoId} onBusy={setSavingPhoto} />
          <input type="hidden" name="slipPhotoId" value={slipPhotoId ?? ""} />
          <SelectField
            label="Payment received by"
            hindi="भुगतान प्राप्तकर्ता"
            name="paymentReceivedBy"
            defaultValue={findReceiver(original?.admin?.paymentReceivedBy) ?? ""}
            error={errors.paymentReceivedBy}
          >
            <option value="">Select / चुनें</option>
            {RECEIVERS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </SelectField>
          <TextField
            label="Note (optional)"
              hindi="टिप्पणी"
            name="note"
            autoComplete="off"
            maxLength={40}
            defaultValue={original?.note ?? DEFAULT_NOTE}
            placeholder={DEFAULT_NOTE}
            error={errors.note}
          />
        </Section>

        <FormError error={form.error} />
        <div className="sm:text-right">
          <Button type="submit" busy={form.busy} disabled={savingPhoto} className="w-full sm:w-auto">
            <Both english="Preview receipt" hindi="रसीद देखें" />
          </Button>
        </div>
      </form>
    </div>
  );
}

function Section({ title, hindi, children }: { title: string; hindi: string; children: ReactNode }) {
  return (
    <fieldset className="card min-w-0">
      {/* Floating a legend takes it off the border line, so it can be a normal heading. */}
      <legend className="float-left w-full border-b border-line px-5 py-3.5 text-lg font-semibold">
        {title} <Hindi className="text-base text-muted">{hindi}</Hindi>
      </legend>
      <div className="clear-both space-y-4 p-5">{children}</div>
    </fieldset>
  );
}

function Steps({ current }: { current: number }) {
  return (
    <ol aria-label="Progress" className="mb-5 flex items-center gap-3 text-sm font-semibold">
      {[
        { label: "Fill in", hindi: "भरें" },
        { label: "Check and issue", hindi: "जाँचें और जारी करें" },
      ].map(({ label, hindi }, index) => (
        <li
          key={label}
          aria-current={index === current ? "step" : undefined}
          className={`flex items-center gap-2 ${index === current ? "text-brand" : "text-muted"}`}
        >
          {index > 0 && <span aria-hidden="true" className="mr-1 h-px w-8 bg-muted/40" />}
          <span
            aria-hidden="true"
            className={`grid size-7 shrink-0 place-items-center rounded-full border ${index <= current ? "border-brand bg-brand text-white" : "border-muted/50"}`}
          >
            {index < current ? <Icon name="check" className="size-4" /> : index + 1}
          </span>
          <span>
            {label} <Hindi>{hindi}</Hindi>
          </span>
        </li>
      ))}
    </ol>
  );
}
