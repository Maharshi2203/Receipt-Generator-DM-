import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { receiptFileName, type ReceiptDto } from "@receipt/shared";
import { api } from "../api/client";
import { useSignedIn } from "../auth/session";
import { canShareFile, downloadFile, shareFile, whatsAppUrl } from "../lib/share";
import { Button, FormError, Spinner } from "./ui";

const actionClass = "px-2! text-[0.9375rem]";

/** Loads a file before it is needed, because phones only allow sharing straight after a tap. */
export function useReceiptFile(receipt: ReceiptDto | undefined, format: "png" | "pdf") {
  const { user: me } = useSignedIn();
  return useQuery({
    // A cancelled receipt gets a new, stamped file.
    queryKey: ["receipt", me.id, receipt?.id, format, receipt?.status],
    enabled: Boolean(receipt),
    queryFn: async () => {
      if (!receipt) throw new Error("The receipt has not loaded.");
      const blob = await api.blob(`/receipts/${receipt.id}/${format}`);
      return new File([blob], receiptFileName(receipt, format), { type: blob.type });
    },
    staleTime: Infinity,
  });
}

export function ReceiptFiles({ receipt }: { receipt: ReceiptDto }) {
  const { user: me } = useSignedIn();
  const png = useReceiptFile(receipt, "png");
  const pdf = useReceiptFile(receipt, "pdf");
  const [attach, setAttach] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const chat = whatsAppUrl(receipt);

  const save = async (file: File) => {
    setNotice(undefined);
    try {
      const folder = await downloadFile(file);
      if (folder) setNotice(`Saved in ${folder}.`);
      return true;
    } catch {
      setNotice("The file could not be saved. Close the app fully, open it again and retry.");
      return false;
    }
  };

  const share = async (file: File) => {
    setAttach(undefined);
    setNotice(undefined);
    if (canShareFile(file)) {
      if ((await shareFile(file)) !== "failed") return;
      // The tap has been used up by now, so a new window would be blocked. The link below opens the chat.
      if (!(await save(file))) return;
    } else {
      void save(file);
      window.open(chat, "_blank", "noopener,noreferrer");
    }
    setAttach(file.name);
  };

  const failed = [png, pdf].filter((file) => file.isError);
  const files = [
    { label: "PDF", shareLabel: "Share PDF", file: pdf, variant: "primary" },
    { label: "PNG", shareLabel: "Share image", file: png, variant: "secondary" },
  ] as const;
  return (
    <section aria-label="Download and share" className="card space-y-3 p-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] xl:grid-cols-2">
        {files.map(({ label, file, variant }) => (
          <Button key={label} variant={variant} className={actionClass} disabled={!file.data} onClick={() => file.data && void save(file.data)}>
            Download {label}
          </Button>
        ))}
        {me.role === "ADMIN" &&
          files.map(({ shareLabel, file }) => (
            <Button
              key={shareLabel}
              variant="secondary"
              className={actionClass}
              disabled={!file.data}
              onClick={() => file.data && void share(file.data)}
            >
              {shareLabel}
            </Button>
          ))}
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
      {notice && <p role="status">{notice}</p>}
      {attach && (
        <div role="status" className="rounded-lg bg-sky-100 px-3 py-2 text-sky-900">
          <p>
            <strong className="break-words">{attach}</strong> was downloaded. In the WhatsApp chat, attach that file and send it.
          </p>
          {/* Needed when the browser has blocked the chat from opening by itself. */}
          <a href={chat} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline">
            Open WhatsApp chat
          </a>
        </div>
      )}
    </section>
  );
}
