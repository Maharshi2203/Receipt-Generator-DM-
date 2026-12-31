import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { formatRupees, type ReceiptDto } from "@receipt/shared";

// The Android app's built-in browser can neither save generated files nor share them, so the phone does it there.
const inApp = () => Capacitor.isNativePlatform();

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Resolves to where the file went, when the person would not otherwise see it. */
export async function downloadFile(file: File): Promise<string | undefined> {
  if (inApp()) {
    const data = await toBase64(file);
    const save = (name: string) => Filesystem.writeFile({ path: name, data, directory: Directory.Documents });
    // Android refuses to replace a file saved before the app was reinstalled.
    await save(file.name)
      .catch(() => save(file.name.replace(/(\.\w+)$/, `-${Date.now()}$1`)))
      // Some phones refuse Hindi letters in a file name.
      .catch(() => save(`receipts-${Date.now()}${/\.\w+$/.exec(file.name)?.[0] ?? ""}`));
    return "Documents";
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers read the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return undefined;
}

export const canShareFile = (file: File): boolean =>
  inApp() || (typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }));

/** Must be called directly from a tap, with the file already loaded, or phones refuse to share. */
export async function shareFile(file: File): Promise<"shared" | "closed" | "failed"> {
  try {
    if (inApp()) await shareInApp(file);
    else await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    const closed = error instanceof DOMException ? error.name === "AbortError" : /cancell?ed/i.test(String(error));
    return closed ? "closed" : "failed";
  }
}

async function shareInApp(file: File): Promise<void> {
  const folder = { path: "shared", directory: Directory.Cache };
  // WhatsApp may still be reading the last file when sharing ends, so it is removed before the next one instead.
  await Filesystem.rmdir({ ...folder, recursive: true }).catch(() => {});
  const { uri } = await Filesystem.writeFile({ ...folder, path: `shared/${file.name}`, data: await toBase64(file), recursive: true });
  await Share.share({ files: [uri] });
}

/** Opens the recipient's chat, or lets the admin choose one when no number is known. */
export function whatsAppUrl(receipt: ReceiptDto): string {
  const phone = receipt.admin?.linkedUser?.phone ?? receipt.admin?.recipientPhone ?? "";
  const state = receipt.status === "CANCELLED" ? "Cancelled receipt" : "Receipt";
  const text = `${state} ${receipt.number} for ₹${formatRupees(receipt.amountPaise)} from ${receipt.organisationName}`;
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
