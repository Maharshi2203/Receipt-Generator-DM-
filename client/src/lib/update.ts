const EVERY = 60_000;

const appFile = (page: ParentNode) => page.querySelector('script[type="module"][src]')?.getAttribute("src");

/** True while loading the page again would lose something the person typed or is looking at. */
function busy(): boolean {
  if (document.querySelector("dialog[open]") || location.pathname.endsWith("/new")) return true;
  return [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("main input, main textarea, form input, form textarea")].some(
    (field) => field.value !== field.defaultValue,
  );
}

/** Phones keep an app open for days. When the person returns to it, this loads the newest version if there is one. */
export function keepUpToDate(reload = () => location.reload()): void {
  const current = appFile(document);
  let checkedAt = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !current || Date.now() - checkedAt < EVERY) return;
    checkedAt = Date.now();
    void (async () => {
      const response = await fetch("/", { cache: "no-store" });
      if (!response.ok) return;
      const latest = appFile(new DOMParser().parseFromString(await response.text(), "text/html"));
      if (!latest || latest === current) return;
      // Try again on the next return instead of interrupting.
      if (busy()) checkedAt = 0;
      else reload();
    })().catch(() => {});
  });
}
