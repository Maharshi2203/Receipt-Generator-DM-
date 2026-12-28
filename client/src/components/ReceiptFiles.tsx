import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { receiptFileName, type ReceiptDto } from "@receipt/shared";
import { api } from "../api/client";
import { useSignedIn } from "../auth/session";
import { canShareFile, downloadFile, shareFile, whatsAppUrl } from "../lib/share";
import { Button, FormError, Spinner } from "./ui";

/** Loads a file before it is needed, because phones only allow sharing straight after a tap. */
function useReceiptFile(receipt: ReceiptDto, format: "png" | "pdf") {
  const { user: me } = useSignedIn();
  return useQuery({
    // A cancelled receipt gets a new, stamped file.
    queryKey: ["receipt", me.id, receipt.id, format, receipt.status],
    queryFn: async () => {
      const blob = await api.blob(`/receipts/${receipt.id}/${format}`);
      return new File([blob], receiptFileName(receipt, format), { type: blob.type });
    },
    staleTime: Infinity,
  });
}

export function ReceiptFiles({ receipt, canPrint }: { receipt: ReceiptDto; canPrint: boolean }) {
  const { user: me } = useSignedIn();
  const png = useReceiptFile(receipt, "png");
  const pdf = useReceiptFile(receipt, "pdf");
  const [attach, setAttach] = useState<string>();
  const chat = whatsAppUrl(receipt);

  const share = async (file: File) => {
    setAttach(undefined);
    if (canShareFile(file)) {
      if ((await shareFile(file)) !== "failed") return;
      // The tap has been used up by now, so a new window would be blocked. The link below opens the chat.
      downloadFile(file);
    } else {
      downloadFile(file);
      window.open(chat, "_blank", "noopener,noreferrer");
    }
    setAttach(file.name);
  };

  const failed = [png, pdf].filter((file) => file.isError);
  const files = [
    { label: "PNG", shareLabel: "Share image", file: png },
    { label: "PDF", shareLabel: "Share PDF", file: pdf },
  ];
  return (
    <section aria-label="Download, print and share" className="my-4 space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {files.map(({ label, file }) => (
          <Button key={label} disabled={!file.data} onClick={() => file.data && downloadFile(file.data)}>
            Download {label}
          </Button>
        ))}
        {me.role === "ADMIN" &&
          files.map(({ shareLabel, file }) => (
            <Button
              key={shareLabel}
              variant="secondary"
              disabled={!file.data}
              onClick={() => file.data && void share(file.data)}
            >
              {shareLabel}
            </Button>
          ))}
        <Button variant="secondary" className="max-sm:col-span-2" disabled={!canPrint} onClick={() => window.print()}>
          Print
        </Button>
      </div>
      {(png.isFetching || pdf.isFetching) && (
        <p role="status" className="flex items-center gap-2 text-muted">
          <Spinner /> Preparing the files
        </p>
      )}
      {failed.length > 0 && !failed.some((file) => file.isFetching) && (
        <div className="space-y-2">
          <FormError error={failed[0]!.error} />
          <Button variant="secondary" onClick={() => failed.forEach((file) => void file.refetch())}>
            Prepare the files again
          </Button>
        </div>
      )}
      {attach && (
        <p role="status" className="rounded-lg bg-sky-100 px-3 py-2 text-sky-900">
          <strong className="break-words">{attach}</strong> was downloaded. In the WhatsApp chat, attach that file and send it.
        </p>
      )}
      {me.role === "ADMIN" && (
        <a
          href={chat}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center font-medium text-brand underline"
        >
          Open WhatsApp chat
        </a>
      )}
    </section>
  );
}
