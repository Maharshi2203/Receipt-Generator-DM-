import { Link } from "react-router";
import { PAYMENT_METHODS, formatReceiptDate, formatRupees, type Page, type ReceiptListItem } from "@receipt/shared";
import { Icon } from "./Icon";
import { Pager, StatusBadge } from "./ui";

const columns = "md:grid md:grid-cols-[4.5rem_minmax(0,1fr)_6rem_7.5rem_6.5rem_8.5rem_1.25rem] md:items-center md:gap-3";

const adminColumns = columns + " xl:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,0.7fr)_6rem_7.5rem_6.5rem_8.5rem_1.25rem]";

/** Columns on wide screens, and two lines per receipt on phones. */
export function ReceiptList({ data, onPage, admin = false }: { data: Page<ReceiptListItem>; onPage: (page: number) => void; admin?: boolean }) {
  const layout = admin ? adminColumns : columns;
  return (
    <>
      <div className="card overflow-hidden">
        <div aria-hidden="true" className={`hidden border-b border-line bg-paper/60 px-4 py-2.5 text-sm font-semibold text-muted ${layout}`}>
          <span>Number</span>
          <span>Received from</span>
          {admin && <span className="max-xl:hidden">Payment received by</span>}
          <span>Date</span>
          <span>Payment</span>
          <span>Status</span>
          <span className="text-right">Amount</span>
        </div>
        <ul className="divide-y divide-line">
          {data.items.map((receipt) => {
            const cancelled = receipt.status === "CANCELLED";
            return (
              <li key={receipt.id}>
                <Link
                  to={`/receipts/${receipt.id}`}
                  className={`flex touch-manipulation flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3.5 transition-colors hover:bg-paper active:bg-brand-soft ${layout}`}
                >
                  <span className="font-semibold text-brand max-md:order-3">{receipt.number}</span>
                  <span className="min-w-0 max-md:order-1 max-md:flex-1">
                    <span className="block font-semibold break-words">{receipt.receivedFrom}</span>
                    {!receipt.linked && <span className="block text-sm text-muted max-md:hidden">One-time</span>}
                    {receipt.paymentReceivedBy && (
                      <span className="block text-sm break-words text-muted xl:hidden">Payment received by {receipt.paymentReceivedBy}</span>
                    )}
                  </span>
                  {admin && <span className="min-w-0 break-words text-muted max-xl:hidden">{receipt.paymentReceivedBy}</span>}
                  <span className="text-muted tabular-nums max-md:order-3">{formatReceiptDate(receipt.date)}</span>
                  <span className="text-muted max-md:order-3">{PAYMENT_METHODS[receipt.paymentMethod].english}</span>
                  {!receipt.linked && <span className="order-3 text-muted md:hidden">One-time</span>}
                  <span className={cancelled ? "max-md:order-4" : "max-md:hidden"}>
                    <StatusBadge status={receipt.status} />
                  </span>
                  <span
                    className={`font-semibold tabular-nums max-md:order-1 md:text-right ${cancelled ? "text-muted line-through" : ""}`}
                  >
                    ₹{formatRupees(receipt.amountPaise)}
                  </span>
                  <span aria-hidden="true" className="order-2 h-0 w-full md:hidden" />
                  <Icon name="next" className="size-5 text-muted max-md:hidden" />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={onPage} />
    </>
  );
}
