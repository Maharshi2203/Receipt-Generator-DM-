import { Capacitor } from "@capacitor/core";
import type { QueryClient } from "@tanstack/react-query";

const SHOWN_FOR = 5000;
const LONGEST = 8000;
const FADE = 250;
const AWAY = 60_000;

/** Fades out the opening screen in index.html once the first page has its data. Times are measured from when the page began to load. */
export function hideSplash(client: QueryClient): void {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const fade = () => {
    splash.classList.add("done");
    setTimeout(() => splash.remove(), FADE);
  };
  const check = () => {
    const drawn = document.getElementById("root")?.hasChildNodes();
    const loading = client.isFetching({ predicate: (query) => query.state.status === "pending" }) > 0;
    // On a slow connection the page shows its own loading or error message instead.
    if (!drawn || (loading && performance.now() < LONGEST)) return void setTimeout(check, 50);
    fade();
  };
  setTimeout(check, Math.max(50, SHOWN_FOR - performance.now()));

  // Phones keep an app in memory, so opening it again does not load the page. The splash then covers the page and
  // nothing typed is lost. A short absence, such as sharing a receipt on WhatsApp, does not bring it back.
  const installed = Capacitor.isNativePlatform() || window.matchMedia?.("(display-mode: standalone)").matches;
  if (!installed) return;
  let leftAt = Infinity;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      leftAt = Date.now();
    } else if (Date.now() - leftAt >= AWAY && !splash.isConnected) {
      splash.classList.remove("done");
      document.body.prepend(splash);
      setTimeout(fade, SHOWN_FOR);
    }
  });
}
