import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RECEIPT_HEIGHT, RECEIPT_WIDTH } from "@receipt/shared";
import { textScale, undoTextScale } from "../lib/textScale";
import { Icon } from "./Icon";
import { Button } from "./ui";

interface Props {
  html: string;
  title: string;
}

/** The server's receipt page scaled to the width it is given. The sandbox stops it running anything. */
function Drawing({ html, title }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const [enlarged] = useState(textScale);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => element.clientWidth && setScale(element.clientWidth / RECEIPT_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className="receipt-page w-full overflow-hidden" style={{ aspectRatio: `${RECEIPT_WIDTH} / ${RECEIPT_HEIGHT}` }}>
      <iframe
        title={title}
        sandbox=""
        srcDoc={undoTextScale(html, enlarged)}
        width={RECEIPT_WIDTH}
        height={RECEIPT_HEIGHT}
        // Lets a finger that starts on the receipt scroll the page.
        className="pointer-events-none block max-w-none origin-top-left border-0"
        style={{ transform: `scale(${scale})` }}
      />
    </div>
  );
}

function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

const Picture = ({ url, title }: { url: string; title: string }) => (
  <img src={url} alt={title} width={RECEIPT_WIDTH} height={RECEIPT_HEIGHT} className="receipt-page block h-auto w-full" />
);

/** Shows the receipt's image, which is the same on every device, or its drawing while there is no image. */
export function ReceiptFrame({ image, printable = false, ...receipt }: Props & { image?: Blob | undefined; printable?: boolean }) {
  const [open, setOpen] = useState(false);
  const url = useBlobUrl(image);
  return (
    <>
      <div
        data-print={printable || undefined}
        className="overflow-hidden rounded-xl shadow-md ring-1 ring-line print:rounded-none print:shadow-none print:ring-0"
      >
        {url ? <Picture url={url} title={receipt.title} /> : <Drawing {...receipt} />}
      </div>
      <Button variant="secondary" className="mt-3 w-full sm:w-auto" onClick={() => setOpen(true)}>
        <Icon name="view" />
        Preview
      </Button>
      {open && <Viewer {...receipt} url={url} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Fills the screen with the receipt's image, or with its drawing while there is no image. */
function Viewer({ html, title, url, onClose }: Props & { url: string | undefined; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const barButton =
    "inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center gap-2 rounded-lg px-3 font-semibold hover:bg-white/10 active:bg-white/20";
  return (
    <dialog
      ref={dialog}
      aria-label={`${title}, preview`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="on-dark m-0 h-dvh max-h-none w-full max-w-none flex-col bg-neutral-900 text-white open:flex"
    >
      <div className="page-x flex shrink-0 items-center gap-1 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <p className="min-w-0 flex-1 font-semibold break-words">{title}</p>
        <button type="button" className={barButton} onClick={() => setZoomed(!zoomed)}>
          <Icon name={zoomed ? "zoomOut" : "zoomIn"} />
          {zoomed ? "Zoom out" : "Zoom in"}
        </button>
        <button type="button" aria-label="Close preview" className={barButton} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div
        data-scroll
        role="group"
        aria-label={title}
        tabIndex={0}
        className="flex min-h-0 flex-1 overflow-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div
          className="m-auto shrink-0 bg-white"
          style={{
            width: zoomed
              ? `max(${RECEIPT_WIDTH}px, 150%)`
              : `min(100%, calc((100dvh - 6rem) * ${RECEIPT_WIDTH / RECEIPT_HEIGHT}))`,
          }}
        >
          {url ? (
            <Picture url={url} title={title} />
          ) : (
            <Drawing html={html} title={`${title}, preview`} />
          )}
        </div>
      </div>
    </dialog>
  );
}
