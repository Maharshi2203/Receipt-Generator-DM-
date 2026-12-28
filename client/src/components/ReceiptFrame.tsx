import { useEffect, useRef, useState } from "react";
import { RECEIPT_HEIGHT, RECEIPT_WIDTH } from "@receipt/shared";

/** Shows the server's receipt page scaled to fit. The sandbox stops it running anything. */
export function ReceiptFrame({ html, title }: { html: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setScale(element.clientWidth / RECEIPT_WIDTH));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={box}
      className="w-full overflow-hidden rounded-lg shadow-md ring-1 ring-line"
      style={{ aspectRatio: `${RECEIPT_WIDTH} / ${RECEIPT_HEIGHT}` }}
    >
      <iframe
        title={title}
        sandbox=""
        srcDoc={html}
        width={RECEIPT_WIDTH}
        height={RECEIPT_HEIGHT}
        className="block max-w-none origin-top-left border-0"
        style={{ transform: `scale(${scale})` }}
      />
    </div>
  );
}
