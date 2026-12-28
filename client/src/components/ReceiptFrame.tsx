import { useLayoutEffect, useRef, useState } from "react";
import { RECEIPT_HEIGHT, RECEIPT_WIDTH } from "@receipt/shared";
import { Button } from "./ui";

/** Shows the server's receipt page scaled to fit. The sandbox stops it running anything. */
export function ReceiptFrame({ html, title, printable = false }: { html: string; title: string; printable?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0.4);
  const [zoomed, setZoomed] = useState(false);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => element.clientWidth && setFit(element.clientWidth / RECEIPT_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // On a phone the whole receipt fits, but its text is tiny. Full size can be read by scrolling sideways.
  const small = fit < 0.8;
  const full = zoomed && small;
  return (
    <div data-print={printable || undefined}>
      <div
        ref={box}
        data-scroll
        {...(full && { tabIndex: 0, role: "group", "aria-label": `${title}, full size` })}
        className={`w-full rounded-lg shadow-md ring-1 ring-line print:rounded-none print:shadow-none print:ring-0 ${full ? "overflow-x-auto overscroll-x-contain" : "overflow-hidden"}`}
      >
        <div
          className="receipt-page overflow-hidden"
          style={{ width: full ? RECEIPT_WIDTH : "100%", aspectRatio: `${RECEIPT_WIDTH} / ${RECEIPT_HEIGHT}` }}
        >
          <iframe
            title={title}
            sandbox=""
            srcDoc={html}
            width={RECEIPT_WIDTH}
            height={RECEIPT_HEIGHT}
            // Lets a finger that starts on the receipt scroll the page.
            className="pointer-events-none block max-w-none origin-top-left border-0"
            style={{ transform: `scale(${full ? 1 : fit})` }}
          />
        </div>
      </div>
      {small && (
        <Button variant="secondary" className="mt-2 w-full sm:w-auto print:hidden" onClick={() => setZoomed(!zoomed)}>
          {full ? "Fit to screen" : "View full size"}
        </Button>
      )}
    </div>
  );
}
