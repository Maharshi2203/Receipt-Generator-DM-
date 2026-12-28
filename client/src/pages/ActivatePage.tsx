import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { z } from "zod";
import { newPasswordSchema, type ActivationInfo } from "@receipt/shared";
import { ApiError, api } from "../api/client";
import { EntryPage } from "../components/Shell";
import { Alert, Button, ErrorState, FormError, Loading, TextField } from "../components/ui";
import { useForm } from "../lib/hooks";

const passwordForm = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords do not match" });

export function ActivatePage() {
  const { hash } = useLocation();
  const params = new URLSearchParams(hash.slice(1));
  const link = { token: params.get("token") ?? "" };
  const check = useQuery({
    queryKey: ["activation", link],
    queryFn: () => api.post<ActivationInfo>("/auth/activation/check", link),
    staleTime: Infinity,
    gcTime: 0,
  });

  if (check.isPending) return <Loading label="Checking your link" />;
  if (check.error) {
    const { error } = check;
    if (error instanceof ApiError && error.status === 400) {
      return (
        <EntryPage title="This link does not work">
          <Alert>This link has expired or has already been used. Ask your admin for a new one.</Alert>
        </EntryPage>
      );
    }
    return <ErrorState error={error} onRetry={() => void check.refetch()} />;
  }
  return <PasswordForm link={link} info={check.data} />;
}

function PasswordForm({ link, info }: { link: { token: string }; info: ActivationInfo }) {
  const navigate = useNavigate();
  const form = useForm(
    passwordForm,
    ({ password }) => api.post("/auth/activation/complete", { ...link, password }),
    () => void navigate("/login?activated", { replace: true }),
  );
  return (
    <EntryPage title={`Welcome, ${info.name}`} intro={`Your username is “${info.username}”. Now set a password.`}>
      <form ref={form.ref} onSubmit={form.onSubmit} noValidate className="space-y-4">
        <TextField
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          error={form.errors.password}
        />
        <TextField
          label="Type it again"
          name="confirm"
          type="password"
          autoComplete="new-password"
          error={form.errors.confirm}
        />
        <FormError error={form.error} />
        <Button type="submit" busy={form.busy} className="w-full">
          Save password
        </Button>
      </form>
    </EntryPage>
  );
}
