import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { PAYMENT_METHODS, cancelReceiptSchema, formatReceiptDate, formatRupees, type ReceiptDto } from "@receipt/shared";
import { ApiError, api } from "../api/client";
import { useSignedIn } from "../auth/session";
import { BackLink } from "../components/BackLink";
import { ReceiptFiles, useReceiptFile } from "../components/ReceiptFiles";
import { ReceiptFrame } from "../components/ReceiptFrame";
import { SlipPhotoView } from "../components/SlipPhoto";
import { UserPicker, type PickedUser } from "../components/UserPicker";
import {
  Button,
  Details,
  Dialog,
  EmptyState,
  ErrorState,
  FormError,
  Loading,
  PageHeader,
  StatusBadge,
  TextField,
  buttonClass,
} from "../components/ui";
import { formatDateTime, formatPhone } from "../lib/format";
import { useForm } from "../lib/hooks";

const linkClass = "inline-flex min-h-11 items-center font-medium text-brand underline";

export function ReceiptPage() {
  const { id = "" } = useParams();
  const { user: me } = useSignedIn();
  const client = useQueryClient();
  const [open, setOpen] = useState<"cancel" | "link">();
  const receipt = useQuery({ queryKey: ["receipt", me.id, id], queryFn: () => api.get<ReceiptDto>(`/receipts/${id}`) });
  const html = useQuery({
    queryKey: ["receipt", me.id, id, "html", receipt.data?.status],
    queryFn: () => api.html(`/receipts/${id}/html`),
    enabled: receipt.isSuccess,
  });
  const image = useReceiptFile(receipt.data, "png");
  const updated = (next: ReceiptDto) => {
    client.setQueryData(["receipt", me.id, id], next);
    void client.invalidateQueries({ queryKey: ["receipts"] });
    setOpen(undefined);
  };

  const back = (
    <Link to="/receipts" className={linkClass}>
      {me.role === "ADMIN" ? "All receipts" : "My receipts"}
    </Link>
  );
  if (receipt.isPending) return <Loading label="Loading receipt" />;
  if (receipt.isError) {
    if (receipt.error instanceof ApiError && receipt.error.status === 404) {
      return <EmptyState title="Receipt not found">{back}</EmptyState>;
    }
    return <ErrorState error={receipt.error} onRetry={() => void receipt.refetch()} />;
  }

  const data = receipt.data;
  const { admin } = data;
  const cancelled = data.status === "CANCELLED";
  const rows: [string, ReactNode][] = [
    ["Received from", data.receivedFrom],
    ["Date", formatReceiptDate(data.date)],
    [
      "Payment",
      PAYMENT_METHODS[data.paymentMethod].english + (data.referenceNumber ? `, ${data.referenceNumber}` : ""),
    ],
  ];
  if (!admin && data.cancelledAt) rows.push(["Cancelled", formatDateTime(data.cancelledAt)]);
  if (admin) {
    rows.push(["Payment received by", admin.paymentReceivedBy ?? "Not entered"]);
    rows.push(["Slip photo", admin.slipPhotoId ? <SlipPhotoView id={admin.slipPhotoId} /> : "Not added"]);
    rows.push([
      "Account",
      admin.linkedUser ? `${admin.linkedUser.name}, ${formatPhone(admin.linkedUser.phone)}` : "One-time recipient",
    ]);
    if (admin.recipientPhone) rows.push(["WhatsApp number", formatPhone(admin.recipientPhone)]);
    rows.push(
      admin.pastRecord
        ? ["Old record", `Added to the app ${formatDateTime(data.issuedAt)}`]
        : ["Issued", `${formatDateTime(data.issuedAt)}, by ${admin.issuedBy}`],
    );
    if (cancelled) {
      rows.push(["Cancelled", `${formatDateTime(data.cancelledAt!)}, by ${admin.cancelledBy}`], ["Reason", admin.cancelReason]);
    }
    for (const [label, other] of [
      ["Replaces", admin.replaces],
      ["Replaced by", admin.replacedBy],
    ] as const) {
      if (other) rows.push([label, <Link className={linkClass} to={`/receipts/${other.id}`}>{other.number}</Link>]);
    }
  }

  return (
    <>
      <BackLink />
      <PageHeader title={`Receipt ${data.number}`} badge={<StatusBadge status={data.status} />} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem] print:block">
        <div className="min-w-0">
      {html.isPending ? (
        <Loading label="Drawing the receipt" />
      ) : html.isError ? (
        <ErrorState error={html.error} onRetry={() => void html.refetch()} />
      ) : (
        <ReceiptFrame html={html.data} title={`Receipt ${data.number}`} image={image.data} printable />
      )}
        </div>
        <div className="min-w-0 space-y-5">
      <ReceiptFiles key={data.status} receipt={data} />
      {admin && (
        <div className="flex flex-wrap gap-2 empty:hidden *:flex-1 *:whitespace-nowrap">
          {!admin.linkedUser && (
            <Button variant="secondary" onClick={() => setOpen("link")}>
              Link to an account
            </Button>
          )}
          {!cancelled && (
            <Button variant="danger" onClick={() => setOpen("cancel")}>
              Cancel receipt
            </Button>
          )}
          {cancelled && !admin.replacedBy && (
            <Link to={`/receipts/new?replaces=${data.id}`} className={buttonClass()}>
              Reissue
            </Link>
          )}
        </div>
      )}
          <section aria-label="Details" className="card">
            <div className="border-b border-line px-5 py-4">
              <p className="text-sm text-muted">Amount</p>
              <p className={`text-2xl font-bold tabular-nums ${cancelled ? "text-muted line-through" : ""}`}>
                ₹{formatRupees(data.amountPaise)}
              </p>
            </div>
            <Details rows={rows} stacked />
          </section>
        </div>
      </div>
      {open === "cancel" && <CancelDialog receipt={data} onClose={() => setOpen(undefined)} onDone={updated} />}
      {open === "link" && <LinkDialog receipt={data} onClose={() => setOpen(undefined)} onDone={updated} />}
    </>
  );
}

interface DialogProps {
  receipt: ReceiptDto;
  onClose: () => void;
  onDone: (receipt: ReceiptDto) => void;
}

function CancelDialog({ receipt, onClose, onDone }: DialogProps) {
  const form = useForm(cancelReceiptSchema, (values) => api.post<ReceiptDto>(`/receipts/${receipt.id}/cancel`, values), onDone);
  return (
    <Dialog title={`Cancel ${receipt.number}?`} onClose={onClose}>
      <form ref={form.ref} onSubmit={form.onSubmit} noValidate className="space-y-4">
        <p>It stays in your records, stamped CANCELLED. This cannot be undone. You can issue a corrected one afterwards.</p>
        <TextField
          label="Reason"
          name="reason"
          autoComplete="off"
          maxLength={200}
          hint="Only admins see this"
          error={form.errors.reason}
        />
        <FormError error={form.error} />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
          <Button type="submit" busy={form.busy}>
            Cancel receipt
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function LinkDialog({ receipt, onClose, onDone }: DialogProps) {
  const [person, setPerson] = useState<PickedUser | null>(null);
  const link = useMutation({
    mutationFn: (userId: string) => api.post<ReceiptDto>(`/receipts/${receipt.id}/link`, { userId }),
    onSuccess: onDone,
  });
  return (
    <Dialog title={`Link ${receipt.number} to an account`} onClose={onClose}>
      <div className="space-y-4">
        <UserPicker value={person} onChange={setPerson} />
        {person && <p>{person.name} will be able to see and download this receipt. The link cannot be changed later.</p>}
        <FormError error={link.error} />
        <Button className="w-full" disabled={!person} busy={link.isPending} onClick={() => person && link.mutate(person.id)}>
          Link receipt
        </Button>
      </div>
    </Dialog>
  );
}
