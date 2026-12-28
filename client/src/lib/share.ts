import { formatRupees, type ReceiptDto } from "@receipt/shared";

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers read the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const canShareFile = (file: File): boolean =>
  typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

/** Must be called directly from a tap, with the file already loaded, or phones refuse to share. */
export async function shareFile(file: File): Promise<"shared" | "closed" | "failed"> {
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    return error instanceof DOMException && error.name === "AbortError" ? "closed" : "failed";
  }
}

/** Opens the recipient's chat, or lets the admin choose one when no number is known. */
export function whatsAppUrl(receipt: ReceiptDto): string {
  const phone = receipt.admin?.linkedUser?.phone ?? receipt.admin?.recipientPhone ?? "";
  const state = receipt.status === "CANCELLED" ? "Cancelled receipt" : "Receipt";
  const text = `${state} ${receipt.number} for ₹${formatRupees(receipt.amountPaise)} from ${receipt.organisationName}`;
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
