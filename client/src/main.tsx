import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { onSessionLost } from "./api/client";
import { App } from "./App";
import { replaceSession } from "./auth/session";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { createQueryClient } from "./lib/queryClient";
import { hideSplash } from "./lib/splash";
import { keepUpToDate } from "./lib/update";
import "./index.css";

const client = createQueryClient();
onSessionLost(() => replaceSession(client, null));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
hideSplash(client);
if (import.meta.env.PROD) keepUpToDate();

// Makes the app installable. It stores only a "no connection" page: see public/sw.js.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
