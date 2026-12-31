import { useState } from "react";
import { Link } from "react-router";
import { NO_CITY, PAYMENT_METHODS, formatReceiptDate, formatRupees, type ReceiptListPage } from "@receipt/shared";
import { api } from "../api/client";
import { downloadFile } from "../lib/share";
import { Button, FormError, Pager, Spinner, StatusBadge } from "./ui";

const cell = "px-3 py-2.5 text-left align-top whitespace-nowrap";

/** One city's receipts as a table, which scrolls sideways by itself on phones, and the same table as a PDF. */
export function CityTable({
  city,
  params,
  data,
  onPage,
}: {
  city: string;
  params: string;
  data: ReceiptListPage;
  onPage: (page: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const name = city === NO_CITY ? "No city / शहर नहीं" : city;

  const download = async () => {
    setBusy(true);
    setProblem(undefined);
    setNotice("");
    try {
      const blob = await api.blob(`/receipts/city-report/pdf?${params}`);
      const fileCity = city === NO_CITY ? "no-city" : city.replace(/[\\/:*?"<>|\s]+/g, "-");
      const folder = await downloadFile(new File([blob], `receipts-${fileCity}.pdf`, { type: "application/pdf" }));
      if (folder) setNotice(`Saved in ${folder}.`);
    } catch (error) {
      setProblem(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={`Receipts from ${name}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg leading-relaxed font-semibold break-words">{name}</h2>
          <p role="status" className="text-sm text-muted">
            {data.total} {data.total === 1 ? "receipt" : "receipts"} · Total ₹{formatRupees(data.issuedPaise)}
          </p>
        </div>
        <Button onClick={() => void download()} disabled={busy}>
          {busy && <Spinner />}
          {busy ? "Preparing PDF" : "Download PDF"}
        </Button>
      </div>
      {problem !== undefined && (
        <div className="mb-3">
          <FormError error={problem} />
        </div>
      )}
      {notice && (
        <p role="status" className="mb-3">
          {notice}
        </p>
      )}
      <div className="card overflow-x-auto" tabIndex={0} role="group" aria-label="Receipts table">
        <table className="w-full border-collapse">
          <thead className="border-b border-line bg-paper/60 text-sm text-muted">
            <tr>
              <th className={cell}>Number</th>
              <th className={cell}>Received from</th>
              <th className={cell}>Date</th>
              <th className={cell}>Payment</th>
              <th className={cell}>Status</th>
              <th className={`${cell} text-right!`}>Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data.items.map((receipt) => (
              <tr key={receipt.id} className="hover:bg-paper">
                <td className="px-3 whitespace-nowrap">
                  <Link to={`/receipts/${receipt.id}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline">
                    {receipt.number}
                  </Link>
                </td>
                <td className={`${cell} min-w-44 font-semibold whitespace-normal!`}>{receipt.receivedFrom}</td>
                <td className={`${cell} tabular-nums`}>{formatReceiptDate(receipt.date)}</td>
                <td className={cell}>{PAYMENT_METHODS[receipt.paymentMethod].english}</td>
                <td className={cell}>
                  <StatusBadge status={receipt.status} />
                </td>
                <td
                  className={`${cell} text-right! font-semibold tabular-nums ${receipt.status === "CANCELLED" ? "text-muted line-through" : ""}`}
                >
                  ₹{formatRupees(receipt.amountPaise)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-line bg-paper/60 font-semibold">
            <tr>
              <th scope="row" colSpan={5} className={cell}>
                Total / कुल <span className="font-normal text-muted">(without cancelled)</span>
              </th>
              <td className={`${cell} text-right! tabular-nums`}>₹{formatRupees(data.issuedPaise)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={onPage} />
    </section>
  );
}
