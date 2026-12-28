import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { onSessionLost } from "./api/client";
import { App } from "./App";
import { replaceSession } from "./auth/session";
import { createQueryClient } from "./lib/queryClient";
import "./index.css";

const client = createQueryClient();
onSessionLost(() => replaceSession(client, null));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
