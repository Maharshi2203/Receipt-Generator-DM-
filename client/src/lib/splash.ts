import type { QueryClient } from "@tanstack/react-query";

const FIRST_OPENING = 5000;
const RELOAD = 600;
const LONGEST = 8000;
const FADE = 250;

/** Fades out the opening screen in index.html once the first page has its data. Times are measured from when the page began to load. */
export function hideSplash(client: QueryClient): void {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const check = () => {
    const drawn = document.getElementById("root")?.hasChildNodes();
    const loading = client.isFetching({ predicate: (query) => query.state.status === "pending" }) > 0;
    // On a slow connection the page shows its own loading or error message instead.
    if (!drawn || (loading && performance.now() < LONGEST)) return void setTimeout(check, 50);
    splash.classList.add("done");
    setTimeout(() => splash.remove(), FADE);
  };
  // The full effect plays once in each tab or app opening, so refreshing a page stays quick.
  let shownFor = FIRST_OPENING;
  try {
    if (sessionStorage.getItem("splash")) shownFor = RELOAD;
    sessionStorage.setItem("splash", "seen");
  } catch {
    // Storage can be switched off in the browser.
  }
  setTimeout(check, Math.max(50, shownFor - performance.now()));
}
