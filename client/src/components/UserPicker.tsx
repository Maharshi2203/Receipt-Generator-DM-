import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Page, ReceiptProfile, UserDto } from "@receipt/shared";
import { api, query } from "../api/client";
import { useSignedIn } from "../auth/session";
import { formatPhone } from "../lib/format";
import { useDebounced } from "../lib/hooks";
import { Avatar, Button, FormError, Spinner, TextField } from "./ui";

export type PickedUser = Pick<UserDto, "id" | "name" | "phone"> & Partial<ReceiptProfile>;

/** Phone numbers are shown because two people can share a name. */
export function UserPicker({
  value,
  onChange,
  error,
}: {
  value: PickedUser | null;
  onChange: (user: PickedUser | null) => void;
  error?: string | undefined;
}) {
  const { user: me } = useSignedIn();
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  const params = query({ search: term, pageSize: 6 });
  const results = useQuery({
    queryKey: ["users", me.id, "picker", params],
    queryFn: () => api.get<Page<UserDto>>(`/users?${params}`),
    enabled: !value && term.length > 0,
  });

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-paper px-3 py-2">
        <Avatar name={value.name} className="bg-maroon text-white" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{value.name}</p>
          <p className="text-sm text-muted">{formatPhone(value.phone)}</p>
        </div>
        <Button variant="secondary" onClick={() => onChange(null)}>
          Change
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <TextField
        label="Find the person"
        hindi="व्यक्ति खोजें"
        type="search"
        autoComplete="off"
        placeholder="Name, username or phone"
        maxLength={100}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        error={error}
      />
      <div aria-live="polite">
        {results.isFetching && !results.data && (
          <p className="flex items-center gap-2 text-muted">
            <Spinner /> Searching
          </p>
        )}
        <FormError error={results.error} />
        {term && results.data?.items.length === 0 && <p className="text-muted">No one matches. Add them under Users first.</p>}
        {term && results.data && results.data.items.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
            {results.data.items.map((user) => (
              <li key={user.id}>
                <button
                  type="button"
                  onClick={() => onChange(user)}
                  className="min-h-11 w-full px-3 py-2 text-left hover:bg-paper"
                >
                  <span className="block font-medium">{user.name}</span>
                  <span className="text-sm text-muted">
                    {formatPhone(user.phone)}
                    {user.city && ` · ${user.city}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
