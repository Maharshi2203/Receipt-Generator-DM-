import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Navigate, NavLink, useSearchParams } from "react-router";
import { RELATIONS, RELATION_KEYS, TITLES, TITLE_KEYS, loginSchema, signUpSchema, type Session } from "@receipt/shared";
import { api } from "../api/client";
import { HOME, replaceSession, useSession } from "../auth/session";
import { EntryLayout } from "../components/Shell";
import { Both, Button, FormError, SelectField, TextField } from "../components/ui";
import { useForm } from "../lib/hooks";

function EntryTabs({ title, children }: { title: string; children: ReactNode }) {
  const { data: session } = useSession();
  if (session) return <Navigate to={HOME} replace />;
  return (
    <EntryLayout>
      <h1 className="sr-only">{title}</h1>
      <div className="card p-5 shadow-lg sm:p-8">
        <nav aria-label="Sign in or sign up" className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-paper p-1">
          {[
            { to: "/login", label: "Sign in" },
            { to: "/signup", label: "Sign up" },
          ].map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `flex min-h-11 items-center justify-center rounded-lg font-semibold transition-colors ${isActive ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"}`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        {children}
      </div>
    </EntryLayout>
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
        <details className="text-center text-sm text-muted">
          <summary className="mx-auto flex min-h-11 w-fit cursor-pointer touch-manipulation list-none items-center px-3 font-semibold hover:text-ink [&::-webkit-details-marker]:hidden">
            Forgot password?
          </summary>
          <p>Ask your admin for a new link.</p>
        </details>
      </form>
    </EntryTabs>
  );
}

const OTHER_CITY = "other";

/** Known cities are chosen from a list, so that the admin's city filter finds the person. */
function CityField({ error }: { error: string | undefined }) {
  const [choice, setChoice] = useState("");
  const cities = useQuery({ queryKey: ["cities"], queryFn: () => api.get<string[]>("/auth/cities") });
  const typed = choice === OTHER_CITY || (!cities.isPending && !cities.data?.length);
  return (
    <>
      {(cities.isPending || Boolean(cities.data?.length)) && (
        <SelectField
          label="City"
          hindi="शहर"
          {...(!typed && { name: "city" })}
          value={choice}
          disabled={cities.isPending}
          onChange={(event) => setChoice(event.target.value)}
          error={typed ? undefined : error}
        >
          <option value="">{cities.isPending ? "Loading" : "Select / चुनें"}</option>
          {cities.data?.map((city) => (
            <option key={city}>{city}</option>
          ))}
          <option value={OTHER_CITY}>Other city / अन्य शहर</option>
        </SelectField>
      )}
      {typed && (
        <TextField label="City name" hindi="शहर का नाम" name="city" autoComplete="address-level2" maxLength={80} error={error} />
      )}
    </>
  );
}

const Group = ({ title, hindi, children }: { title: string; hindi: string; children: ReactNode }) => (
  <fieldset className="space-y-4">
    <legend className="mb-3 text-lg font-bold">
      <Both english={title} hindi={hindi} />
    </legend>
    {children}
  </fieldset>
);

export function SignUpPage() {
  const client = useQueryClient();
  const form = useForm(
    signUpSchema,
    (values) => api.post<Session>("/auth/signup", values),
    (session) => replaceSession(client, session),
  );
  const { errors } = form;
  return (
    <EntryTabs title="Sign up">
      <form ref={form.ref} onSubmit={form.onSubmit} noValidate className="space-y-6">
        <Group title="For your receipts" hindi="रसीद के लिए">
          <SelectField label="Title" hindi="संबोधन" name="title" defaultValue="" error={errors.title}>
            <option value="">Select / चुनें</option>
            {TITLE_KEYS.map((key) => (
              <option key={key} value={key}>
                {TITLES[key].english} / {TITLES[key].hindi}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Full name"
            hindi="पूरा नाम"
            name="name"
            autoComplete="name"
            maxLength={80}
            hint="As it should print on your receipt"
            error={errors.name}
          />
          <SelectField label="Relation (optional)" hindi="संबंध" name="relation" defaultValue="" error={errors.relation}>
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
            error={errors.relativeName}
          />
          <CityField error={errors.city} />
          <TextField label="WhatsApp number" hindi="व्हाट्सऐप नंबर" name="phone" type="tel" autoComplete="tel" error={errors.phone} />
        </Group>
        <Group title="To sign in" hindi="साइन इन के लिए">
          <TextField
            label="Username"
            hindi="यूज़रनेम"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            hint="Anything you like"
            error={errors.username}
          />
          <TextField
            label="Password"
            hindi="पासवर्ड"
            name="password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters"
            error={errors.password}
          />
        </Group>
        <FormError error={form.error} />
        <Button type="submit" busy={form.busy} className="w-full">
          Sign up
        </Button>
      </form>
    </EntryTabs>
  );
}
