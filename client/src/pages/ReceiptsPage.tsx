import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_KEYS,
  type Page,
  type ReceiptListItem,
} from "@receipt/shared";
import { api, query } from "../api/client";
import { useSignedIn } from "../auth/session";
import { Icon } from "../components/Icon";
import { ReceiptList } from "../components/ReceiptList";
import {
  Button,
  EmptyState,
  ErrorState,
  Hindi,
  Loading,
  PageHeader,
  SelectField,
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
      <PageHeader title="Receipts">
        <Link to="/receipts/new" className={buttonClass()}>
          <Icon name="plus" />
          New receipt
        </Link>
      </PageHeader>
      <div className="card mb-5 space-y-3 p-4">
        <TextField
          label="Search"
          hindi="खोजें"
          placeholder="Number, name, place or reference"
          type="search"
          maxLength={100}
          value={filters.search}
          onChange={set("search")}
        />
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer touch-manipulation list-none items-center gap-2 rounded-lg border border-line px-3 font-semibold shadow-xs transition-colors hover:border-muted/40 hover:bg-paper active:bg-brand-soft sm:w-fit [&::-webkit-details-marker]:hidden">
            <Icon name="filter" className="size-5 text-brand" />
            <span>
              Filters <Hindi className="text-muted">फ़िल्टर</Hindi>
              {active ? ` (${active} on)` : ""}
            </span>
            <Icon name="down" className="ml-auto size-5 text-brand transition-transform group-open:rotate-180 motion-reduce:transition-none sm:ml-1" />
          </summary>
          <div className="grid gap-4 pt-4 sm:grid-cols-2 md:grid-cols-3">
            <SelectField label="Status" hindi="स्थिति" value={filters.status} onChange={set("status")}>
              <option value="">All / सभी</option>
              <option value="ISSUED">Issued / जारी</option>
              <option value="CANCELLED">Cancelled / रद्द</option>
            </SelectField>
            <SelectField label="Payment method" hindi="भुगतान विधि" value={filters.paymentMethod} onChange={set("paymentMethod")}>
              <option value="">All / सभी</option>
              {PAYMENT_METHOD_KEYS.map((key) => (
                <option key={key} value={key}>
                  {PAYMENT_METHODS[key].english} / {PAYMENT_METHODS[key].hindi}
                </option>
              ))}
            </SelectField>
            <SelectField label="Account" hindi="खाता" value={filters.linked} onChange={set("linked")}>
              <option value="">All / सभी</option>
              <option value="yes">Linked to an account / खाते से जुड़ी</option>
              <option value="no">One-time recipient / एक बार के लिए</option>
            </SelectField>
            <TextField label="From date" hindi="इस तारीख से" type="date" value={filters.from} onChange={set("from")} />
            <TextField label="To date" hindi="इस तारीख तक" type="date" value={filters.to} onChange={set("to")} />
            <Button
              variant="secondary"
              className="self-end"
              disabled={!filtered}
              onClick={() => {
                setFilters(NO_FILTERS);
                setPage(1);
              }}
            >
              Clear all <Hindi>सब हटाएँ</Hindi>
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
          <EmptyState title="No receipt matches" icon="search">Try a different search or clear the filters.</EmptyState>
        ) : (
          <EmptyState title="No receipts yet">
            Check your <Link className="font-medium text-brand underline" to="/settings">Settings</Link>, then issue the first one.
          </EmptyState>
        )
      ) : (
        <>
          <p role="status" className="mb-2 text-sm text-muted">
            {receipts.data.total} {receipts.data.total === 1 ? "receipt" : "receipts"}
            {filtered && " found"}
          </p>
          <ReceiptList data={receipts.data} onPage={setPage} admin />
        </>
      )}
    </>
  );
}
