import { Link } from "react-router";
import { PAYMENT_METHODS, formatReceiptDate, formatRupees, type Page, type ReceiptListItem } from "@receipt/shared";
import { Pager, StatusBadge } from "./ui";

export function ReceiptList({ data, onPage }: { data: Page<ReceiptListItem>; onPage: (page: number) => void }) {
  return (
    <>
      <ul className="overflow-hidden divide-y divide-line rounded-xl border border-line bg-white shadow-xs">
        {data.items.map((receipt) => (
          <li key={receipt.id}>
            <Link to={`/receipts/${receipt.id}`} className="block touch-manipulation p-4 transition-colors hover:bg-paper active:bg-brand-soft">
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
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        onChange={onPage}
      />
    </>
  );
}
