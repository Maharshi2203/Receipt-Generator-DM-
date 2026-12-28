import { useState } from "react";
import type { ActivationLink, UserDto } from "@receipt/shared";
import { formatDateTime } from "../lib/format";
import { Button, buttonClass } from "./ui";

export function activationMessage(user: UserDto, link: ActivationLink): string {
  return [
    `Hello ${user.name}, open this link to set your password for the receipt app:`,
    link.url,
    `It works once and expires on ${formatDateTime(link.expiresAt)}.`,
    `After that, sign in with the username: ${user.username}`,
  ].join("\n");
}

/** The only time a link can be seen, because the server keeps just its hash. */
export function LinkPanel({
  user,
  link,
  onDone,
}: {
  user: UserDto;
  link: ActivationLink;
  onDone: () => void;
}) {
  const [copied, setCopied] = useState<"yes" | "failed">();
  const message = activationMessage(user, link);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };
  return (
    <div className="space-y-4">
      <p>
        Send this link to <strong>{user.name}</strong>. It works once, expires on {formatDateTime(link.expiresAt)}, and will
        not be shown again.
      </p>
      <input
        readOnly
        aria-label="Activation link"
        value={link.url}
        onFocus={(event) => event.target.select()}
        className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 text-sm"
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <a
          href={`https://wa.me/${user.phone.slice(1)}?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass()}
        >
          Send on WhatsApp
        </a>
        <Button variant="secondary" onClick={() => void copy()}>
          {copied === "yes" ? "Copied" : "Copy link"}
        </Button>
      </div>
      {copied === "failed" && <p className="text-sm text-muted">Copying is blocked here. Select the link above instead.</p>}
      <Button variant="secondary" className="w-full" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
