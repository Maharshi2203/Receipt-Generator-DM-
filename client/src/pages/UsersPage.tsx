import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createUserSchema, type Page, type UserDto, type UserWithLink } from "@receipt/shared";
import { api, query } from "../api/client";
import { useSignedIn } from "../auth/session";
import { BackLink } from "../components/BackLink";
import { Icon } from "../components/Icon";
import { LinkPanel } from "../components/LinkPanel";
import {
  Avatar,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  FormError,
  Loading,
  PageHeader,
  Pager,
  SelectField,
  StatusBadge,
  TextField,
} from "../components/ui";
import { formatPhone } from "../lib/format";
import { useDebounced, useForm } from "../lib/hooks";

type Action = "activation-link" | "deactivate" | "reactivate";
type Open = { type: "add" } | { type: "confirm"; action: Action; user: UserDto } | { type: "link"; result: UserWithLink };

export function UsersPage() {
  const { user: me } = useSignedIn();
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>();
  const term = useDebounced(search.trim());
  const params = query({ search: term, status, page });
  const users = useQuery({
    queryKey: ["users", me.id, params],
    queryFn: () => api.get<Page<UserDto>>(`/users?${params}`),
    placeholderData: keepPreviousData,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["users"] });
  const close = () => setOpen(undefined);
  const showLink = (result: UserWithLink) => {
    void refresh();
    setOpen({ type: "link", result });
  };

  return (
    <>
      <BackLink />
      <PageHeader title="Users">
        <Button onClick={() => setOpen({ type: "add" })}>
          <Icon name="plus" />
          Add user
        </Button>
      </PageHeader>
      <div className="card mb-5 grid gap-4 p-4 sm:grid-cols-[1fr_14rem]">
        <TextField
          label="Search"
          placeholder="Name, username or phone"
          type="search"
          maxLength={100}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <SelectField
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING">Waiting for password</option>
          <option value="INACTIVE">Deactivated</option>
        </SelectField>
      </div>

      {users.isPending ? (
        <Loading label="Loading users" />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      ) : users.data.items.length === 0 ? (
        <EmptyState title="No one matches" icon="search">Try a different search or status.</EmptyState>
      ) : (
        <>
          <p role="status" className="mb-2 text-sm text-muted">
            {users.data.total} {users.data.total === 1 ? "person" : "people"}
          </p>
          <ul className="card divide-y divide-line">
            {users.data.items.map((user) => (
              <li key={user.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={user.name} className={user.role === "ADMIN" ? "bg-maroon text-white" : "bg-line text-ink"} />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold break-words">{user.name}</span>
                    {user.role === "ADMIN" && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-sm font-medium text-brand">Admin</span>}
                    <StatusBadge status={user.status} />
                  </p>
                  <p className="break-words text-muted">
                    {user.username} · {formatPhone(user.phone)}
                  </p>
                </div>
                </div>
                {user.id === me.id ? (
                  <span className="font-medium text-muted max-sm:ml-13">You</span>
                ) : (
                  <div className="flex shrink-0 flex-wrap gap-2 max-sm:*:flex-1">
                    {user.status === "INACTIVE" ? (
                      <Button
                        variant="secondary"
                        aria-label={`Reactivate ${user.name}`}
                        onClick={() => setOpen({ type: "confirm", action: "reactivate", user })}
                      >
                        Reactivate
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          aria-label={`New link for ${user.name}`}
                          onClick={() => setOpen({ type: "confirm", action: "activation-link", user })}
                        >
                          New link
                        </Button>
                        <Button
                          variant="danger"
                          aria-label={`Deactivate ${user.name}`}
                          onClick={() => setOpen({ type: "confirm", action: "deactivate", user })}
                        >
                          Deactivate
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Pager page={users.data.page} pageSize={users.data.pageSize} total={users.data.total} onChange={setPage} />
        </>
      )}

      {open?.type === "add" && (
        <Dialog title="Add user" onClose={close}>
          <AddUserForm onCreated={showLink} />
        </Dialog>
      )}
      {open?.type === "confirm" && (
        <ConfirmDialog
          action={open.action}
          user={open.user}
          onClose={close}
          onLink={showLink}
          onChanged={() => {
            void refresh();
            close();
          }}
        />
      )}
      {open?.type === "link" && (
        <Dialog title="Activation link" onClose={close}>
          <LinkPanel
            user={open.result.user}
            link={open.result.activation}
            onDone={close}
          />
        </Dialog>
      )}
    </>
  );
}

function AddUserForm({ onCreated }: { onCreated: (result: UserWithLink) => void }) {
  const form = useForm(createUserSchema, (values) => api.post<UserWithLink>("/users", values), onCreated);
  return (
    <form ref={form.ref} onSubmit={form.onSubmit} noValidate className="space-y-4">
      <TextField label="Name" name="name" autoComplete="off" maxLength={100} error={form.errors.name} />
      <TextField
        label="Username"
        name="username"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        hint="Anything you like. They sign in with it."
        error={form.errors.username}
      />
      <TextField
        label="Phone number"
        name="phone"
        type="tel"
        autoComplete="off"
        hint="Their WhatsApp number"
        error={form.errors.phone}
      />
      <SelectField label="Role" name="role" defaultValue="USER" error={form.errors.role}>
        <option value="USER">User: sees only their own receipts</option>
        <option value="ADMIN">Admin: manages users and receipts</option>
      </SelectField>
      <FormError error={form.error} />
      <Button type="submit" busy={form.busy} className="w-full">
        Add and create link
      </Button>
    </form>
  );
}

const confirmText: Record<Action, { title: string; body: (name: string) => string; button: string }> = {
  "activation-link": {
    title: "Create a new link?",
    body: (name) => `${name} will be signed out and any current password will stop working until they use the new link.`,
    button: "Create new link",
  },
  deactivate: {
    title: "Deactivate this person?",
    body: (name) => `${name} will be signed out now and will not be able to sign in. You can reactivate them later.`,
    button: "Deactivate",
  },
  reactivate: {
    title: "Reactivate this person?",
    body: (name) => `${name} can sign in again with their old password. If they never set one, send them a new link.`,
    button: "Reactivate",
  },
};

function ConfirmDialog({
  action,
  user,
  onClose,
  onLink,
  onChanged,
}: {
  action: Action;
  user: UserDto;
  onClose: () => void;
  onLink: (result: UserWithLink) => void;
  onChanged: () => void;
}) {
  const text = confirmText[action];
  const run = useMutation({
    mutationFn: async () => {
      if (action === "activation-link") {
        onLink(await api.post<UserWithLink>(`/users/${user.id}/activation-link`));
      } else {
        await api.post(`/users/${user.id}/${action}`);
        onChanged();
      }
    },
  });
  return (
    <Dialog title={text.title} onClose={onClose}>
      <div className="space-y-4">
        <p>{text.body(user.name)}</p>
        <p className="text-muted">
          {user.username} · {formatPhone(user.phone)}
        </p>
        <FormError error={run.error} />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onClose}>
            Go back
          </Button>
          <Button busy={run.isPending} onClick={() => run.mutate()}>
            {text.button}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
