import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_KEYS,
  formatReceiptDate,
  formatRupees,
  type Page,
  type ReceiptListItem,
} from "@receipt/shared";
import { api, query } from "../api/client";
import { useSignedIn } from "../auth/session";
import {
  Button,
  EmptyState,
  ErrorState,
  Loading,
  Pager,
  SelectField,
  StatusBadge,
  TextField,
  buttonClass,
} from "../components/ui";
import { useDebounced } from "../lib/hooks";

const NO_FILTERS = { search: "", status: "", paymentMethod: "", linked: "", from: "", to: "" };

export function ReceiptsPage() {
  const { user: me } = useSignedIn();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const search = useDebounced(filters.search.trim());
  const params = query({ ...filters, search, page });
  const receipts = useQuery({
    queryKey: ["receipts", me.id, params],
    queryFn: () => api.get<Page<ReceiptListItem>>(`/receipts?${params}`),
    placeholderData: keepPreviousData,
  });
  const set = (key: keyof typeof NO_FILTERS) => (event: { target: { value: string } }) => {
    setFilters({ ...filters, [key]: event.target.value });
    setPage(1);
  };
  const { search: _search, ...others } = filters;
  const active = Object.values(others).filter(Boolean).length;
  const filtered = active > 0 || Boolean(search);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Receipts</h1>
        <Link to="/receipts/new" className={buttonClass()}>
          New receipt
        </Link>
      </div>
      <div className="mb-4 space-y-3">
        <TextField
          label="Search by number, name, place or reference"
          type="search"
          maxLength={100}
          value={filters.search}
          onChange={set("search")}
        />
        <details className="rounded-lg border border-line bg-white px-3">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">
            Filters{active ? ` (${active} on)` : ""}
          </summary>
          <div className="grid gap-3 pb-3 sm:grid-cols-3">
            <SelectField label="Status" value={filters.status} onChange={set("status")}>
              <option value="">All</option>
              <option value="ISSUED">Issued</option>
              <option value="CANCELLED">Cancelled</option>
            </SelectField>
            <SelectField label="Payment method" value={filters.paymentMethod} onChange={set("paymentMethod")}>
              <option value="">All</option>
              {PAYMENT_METHOD_KEYS.map((key) => (
                <option key={key} value={key}>
                  {PAYMENT_METHODS[key].english}
                </option>
              ))}
            </SelectField>
            <SelectField label="Account" value={filters.linked} onChange={set("linked")}>
              <option value="">All</option>
              <option value="yes">Linked to an account</option>
              <option value="no">One-time recipient</option>
            </SelectField>
            <TextField label="From date" type="date" value={filters.from} onChange={set("from")} />
            <TextField label="To date" type="date" value={filters.to} onChange={set("to")} />
            <Button
              variant="secondary"
              className="self-end"
              disabled={!filtered}
              onClick={() => {
                setFilters(NO_FILTERS);
                setPage(1);
              }}
            >
              Clear all
            </Button>
          </div>
        </details>
      </div>

      {receipts.isPending ? (
        <Loading label="Loading receipts" />
      ) : receipts.isError ? (
        <ErrorState error={receipts.error} onRetry={() => void receipts.refetch()} />
      ) : receipts.data.items.length === 0 ? (
        filtered ? (
          <EmptyState title="No receipt matches">Try a different search or clear the filters.</EmptyState>
        ) : (
          <EmptyState title="No receipts yet">
            Check your <Link className="font-medium text-brand underline" to="/settings">Settings</Link>, then issue the first one.
          </EmptyState>
        )
      ) : (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {receipts.data.items.map((receipt) => (
              <li key={receipt.id}>
                <Link to={`/receipts/${receipt.id}`} className="block p-4 hover:bg-paper">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold break-words">{receipt.receivedFrom}</span>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${receipt.status === "CANCELLED" ? "text-muted line-through" : ""}`}
                    >
                      ₹{formatRupees(receipt.amountPaise)}
                    </span>
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                    <span className="font-medium text-brand">{receipt.number}</span>
                    <span>{formatReceiptDate(receipt.date)}</span>
                    <span>{PAYMENT_METHODS[receipt.paymentMethod].english}</span>
                    {!receipt.linked && <span>One-time</span>}
                    {receipt.status === "CANCELLED" && <StatusBadge status="CANCELLED" />}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Pager
            page={receipts.data.page}
            pageSize={receipts.data.pageSize}
            total={receipts.data.total}
            onChange={setPage}
          />
        </>
      )}
    </>
  );
}
