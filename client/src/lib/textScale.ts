/** How much this device enlarges text. Android does it inside apps when the phone's font size setting is raised. */
export function textScale(): { font: number; line: number } {
  const probe = document.createElement("div");
  probe.textContent = "x";
  probe.style.cssText = "position:absolute;visibility:hidden;font-size:100px;line-height:100px";
  document.body.append(probe);
  const font = parseFloat(getComputedStyle(probe).fontSize) / 100 || 1;
  const line = probe.offsetHeight / 100 || 1;
  probe.remove();
  return { font, line };
}

/** Sizes the receipt's text so that, once enlarged by the device, it is exactly as printed. */
export function undoTextScale(html: string, { font, line }: ReturnType<typeof textScale>): string {
  if (Math.abs(font - 1) < 0.01 && Math.abs(line - 1) < 0.01) return html;
  return html.replace(/(font-size|line-height):([\d.]+)px/g, (_, name: string, size: string) => {
    return `${name}:${Number(size) / (name === "font-size" ? font : line)}px`;
  });
}
