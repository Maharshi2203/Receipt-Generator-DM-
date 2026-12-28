import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Page, ReceiptListItem } from "@receipt/shared";
import { api, query } from "../api/client";
import { useSignedIn } from "../auth/session";
import { ReceiptList } from "../components/ReceiptList";
import { EmptyState, ErrorState, Loading } from "../components/ui";

/** What a user sees first: only receipts linked to their own account. */
export function MyReceiptsPage() {
  const { user: me } = useSignedIn();
  const [page, setPage] = useState(1);
  const receipts = useQuery({
    queryKey: ["receipts", me.id, "mine", page],
    queryFn: () => api.get<Page<ReceiptListItem>>(`/receipts/mine?${query({ page })}`),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">My receipts</h1>
      {receipts.isPending ? (
        <Loading label="Loading your receipts" />
      ) : receipts.isError ? (
        <ErrorState error={receipts.error} onRetry={() => void receipts.refetch()} />
      ) : receipts.data.items.length === 0 ? (
        <EmptyState title="No receipts yet">
          Your receipts appear here once your admin links them to your account.
        </EmptyState>
      ) : (
        <ReceiptList data={receipts.data} onPage={setPage} />
      )}
    </>
  );
}
