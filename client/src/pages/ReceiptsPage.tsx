import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { NO_CITY, RECEIVERS, type ReceiptListPage } from "@receipt/shared";
import { api, query } from "../api/client";
import { useSignedIn } from "../auth/session";
import { CityTable } from "../components/CityTable";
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

const NO_FILTERS = { search: "", status: "", city: "", receivedBy: "" };

export function ReceiptsPage() {
  const { user: me } = useSignedIn();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const search = useDebounced(filters.search.trim());
  const params = query({ ...filters, search, page });
  const receipts = useQuery({
    queryKey: ["receipts", me.id, params],
    queryFn: () => api.get<ReceiptListPage>(`/receipts?${params}`),
    placeholderData: keepPreviousData,
  });
  const cities = useQuery({ queryKey: ["receipts", me.id, "cities"], queryFn: () => api.get<string[]>("/receipts/cities") });
  const set = (key: keyof typeof NO_FILTERS) => (event: { target: { value: string } }) => {
    setFilters({ ...filters, [key]: event.target.value });
    setPage(1);
  };
  const { search: _search, ...others } = filters;
  const active = Object.values(others).filter(Boolean).length;
  const asTable = Boolean(filters.city || filters.receivedBy);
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
          <div className="grid items-end gap-4 pt-4 sm:grid-cols-2 xl:grid-cols-4">
            <SelectField label="Status" hindi="स्थिति" value={filters.status} onChange={set("status")}>
              <option value="">All / सभी</option>
              <option value="ISSUED">Issued / जारी</option>
              <option value="CANCELLED">Cancelled / रद्द</option>
            </SelectField>
            <SelectField label="City" hindi="शहर" value={filters.city} onChange={set("city")}>
              <option value="">All / सभी</option>
              {cities.data?.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
              <option value={NO_CITY}>No city / शहर नहीं</option>
            </SelectField>
            <SelectField label="Payment received by" hindi="भुगतान प्राप्तकर्ता" value={filters.receivedBy} onChange={set("receivedBy")}>
              <option value="">All / सभी</option>
              {RECEIVERS.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </SelectField>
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

      {/* The last choice's rows and total must never show under the next one's name. */}
      {receipts.isPending || (asTable && receipts.isPlaceholderData) ? (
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
      ) : asTable ? (
        <CityTable
          key={`${filters.city}|${filters.receivedBy}`}
          city={filters.city}
          receivedBy={filters.receivedBy}
          params={query({ ...filters, search })}
          data={receipts.data}
          onPage={setPage}
        />
      ) : (
        <>
          <p role="status" className="mb-2 text-sm text-muted">
            {receipts.data.total} {receipts.data.total === 1 ? "receipt" : "receipts"}
            {filtered && " found"}
          </p>
          <ReceiptList data={receipts.data} onPage={setPage} />
        </>
      )}
    </>
  );
}
