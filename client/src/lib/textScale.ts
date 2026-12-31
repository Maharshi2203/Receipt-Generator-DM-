const SAMPLE = "0123456789";

/** How much this device enlarges text. Android does it inside apps when the phone's font size setting is raised. */
export function textScale(): { font: number; line: number } {
  const probe = document.createElement("div");
  probe.textContent = SAMPLE;
  probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:400 100px/100px sans-serif";
  document.body.append(probe);
  const stated = parseFloat(getComputedStyle(probe).fontSize) / 100 || 1;
  // Some browsers do not state the enlarged size, so the drawn width is compared with a canvas, which is never enlarged.
  const drawn = drawnScale(probe);
  const font = Math.abs(stated - 1) >= Math.abs(drawn - 1) ? stated : drawn;
  const line = probe.offsetHeight / 100 || 1;
  probe.remove();
  return { font, line };
}

function drawnScale(probe: HTMLElement): number {
  const pen = typeof CanvasRenderingContext2D === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!pen) return 1;
  pen.font = "400 100px sans-serif";
  const scale = probe.getBoundingClientRect().width / pen.measureText(SAMPLE).width;
  return scale > 0.5 && scale < 4 && Math.abs(scale - 1) > 0.03 ? scale : 1;
}

/** Sizes the receipt's text so that, once enlarged by the device, it is exactly as printed. */
export function undoTextScale(html: string, { font, line }: ReturnType<typeof textScale>): string {
  if (Math.abs(font - 1) < 0.01 && Math.abs(line - 1) < 0.01) return html;
  return html.replace(/(font-size|line-height):([\d.]+)px/g, (_, name: string, size: string) => {
    return `${name}:${Number(size) / (name === "font-size" ? font : line)}px`;
  });
}
