import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { MAX_IMAGE_BYTES, settingsSchema, type ImageKind, type SettingsDto } from "@receipt/shared";
import { api } from "../api/client";
import { SESSION_KEY, useSignedIn } from "../auth/session";
import { BackLink } from "../components/BackLink";
import { Icon } from "../components/Icon";
import { ReceiptFrame } from "../components/ReceiptFrame";
import { Alert, Button, ErrorState, Loading, FormError, PageHeader, TextField, buttonClass } from "../components/ui";
import { useForm } from "../lib/hooks";

export function SettingsPage() {
  const { user: me } = useSignedIn();
  const client = useQueryClient();
  const key = ["settings", me.id];
  const settings = useQuery({ queryKey: key, queryFn: () => api.get<SettingsDto>("/settings") });
  const preview = useQuery({ queryKey: [...key, "preview"], queryFn: () => api.html("/settings/preview") });
  const saved = (next: SettingsDto) => {
    client.setQueryData(key, next);
    void client.invalidateQueries({ queryKey: [...key, "preview"] });
    // The organisation name is also the page title.
    void client.invalidateQueries({ queryKey: SESSION_KEY });
  };

  if (settings.isPending) return <Loading label="Loading settings" />;
  if (settings.isError) return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
  const { missing, images } = settings.data;
  return (
    <>
      <BackLink />
      <PageHeader title="Settings" intro="Used on new receipts only." />
      {missing.length > 0 && (
        <p className="mb-5 rounded-lg bg-amber-100 px-3 py-2.5 text-amber-900">
          Add the {missing.join(" and ")} before issuing receipts.
        </p>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <section aria-labelledby="sample" className="card min-w-0 p-5 xl:sticky xl:top-8 xl:order-2">
          <h2 id="sample" className="mb-3 text-lg font-semibold">
            Sample receipt
          </h2>
        {preview.isPending ? (
          <Loading label="Drawing a sample" />
        ) : preview.isError ? (
          <ErrorState error={preview.error} onRetry={() => void preview.refetch()} />
        ) : (
          <ReceiptFrame html={preview.data} title="Sample receipt" />
        )}
      </section>
        <div className="min-w-0 space-y-5">
      <DetailsForm settings={settings.data} onSaved={saved} />
      <section className="card p-5">
        <h2 className="text-lg font-semibold">Images</h2>
        <p className="mb-2 text-muted">PNG, JPEG or WebP, up to 8 MB.</p>
        <div className="divide-y divide-line">
          <ImageRow kind="left-emblem" label="Left emblem" hint="Square works best. It is shown as a circle." present={images["left-emblem"]} onSaved={saved} />
          <ImageRow kind="right-emblem" label="Right emblem" hint="Square works best. It is shown as a circle." present={images["right-emblem"]} onSaved={saved} />
          <ImageRow kind="signature" label="Signature" hint="Dark ink on plain white paper. The paper is removed for you." present={images.signature} onSaved={saved} />
        </div>
      </section>
        </div>
      </div>
    </>
  );
}

function DetailsForm({ settings, onSaved }: { settings: SettingsDto; onSaved: (next: SettingsDto) => void }) {
  const [done, setDone] = useState(false);
  const form = useForm(
    settingsSchema,
    (values) => api.put<SettingsDto>("/settings", values),
    (next) => {
      onSaved(next);
      setDone(true);
    },
  );
  return (
    <form
      ref={form.ref}
      onSubmit={form.onSubmit}
      onChange={() => setDone(false)}
      noValidate
      className="card space-y-4 p-5"
    >
      <h2 className="text-lg font-semibold">Details</h2>
      <TextField
        label="Top line (optional)"
        name="invocation"
        maxLength={80}
        defaultValue={settings.invocation}
        error={form.errors.invocation}
      />
      <TextField label="Organisation name" name="name" maxLength={80} defaultValue={settings.name} error={form.errors.name} />
      <TextField
        label="Contact numbers (optional)"
        name="contactNumbers"
        maxLength={120}
        defaultValue={settings.contactNumbers}
        hint="Separate them with commas"
        error={form.errors.contactNumbers}
      />
      <TextField
        label="Purpose line"
        name="purposeLine"
        maxLength={140}
        defaultValue={settings.purposeLine}
        hint="For example: … प्रयोजनार्थ सधन्यवाद प्राप्त हुए।"
        error={form.errors.purposeLine}
      />
      <FormError error={form.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" busy={form.busy}>
          Save details
        </Button>
        <span role="status" className="flex items-center gap-1.5 font-medium text-emerald-800">
          {done && (
            <>
              <Icon name="check" />
              Saved
            </>
          )}
        </span>
      </div>
    </form>
  );
}

function ImageRow({
  kind,
  label,
  hint,
  present,
  onSaved,
}: {
  kind: ImageKind;
  label: string;
  hint: string;
  present: boolean;
  onSaved: (next: SettingsDto) => void;
}) {
  const id = useId();
  const change = useMutation({
    mutationFn: (file: File | null) =>
      file ? api.put<SettingsDto>(`/settings/images/${kind}`, file) : api.delete<SettingsDto>(`/settings/images/${kind}`),
    onSuccess: onSaved,
  });
  const [problem, setProblem] = useState("");
  return (
    <div className="space-y-2 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">
            {label} <span className="font-normal text-muted">{present ? "(added)" : "(not added)"}</span>
          </p>
          <p className="text-sm text-muted">{hint}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label
            htmlFor={id}
            className={`${buttonClass("secondary")} cursor-pointer focus-within:outline-3 focus-within:outline-brand`}
          >
            {change.isPending ? "Saving" : present ? "Replace" : "Choose image"}
            <span className="sr-only"> for {label}</span>
            <input
              id={id}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={change.isPending}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                const tooLarge = file.size > MAX_IMAGE_BYTES;
                setProblem(tooLarge ? "This image is larger than 8 MB. Choose a smaller one." : "");
                change.reset();
                if (!tooLarge) change.mutate(file);
              }}
            />
          </label>
          {present && (
            <Button
              variant="danger"
              aria-label={`Remove ${label}`}
              disabled={change.isPending}
              onClick={() => change.mutate(null)}
            >
              Remove
            </Button>
          )}
        </div>
      </div>
      {(problem || change.error) && <Alert>{problem || change.error?.message}</Alert>}
    </div>
  );
}
