import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@/styles/index.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { App } from "@/App";
import { AuthProvider } from "@/auth/AuthProvider";
import { createQueryClient } from "@/services/queries";

async function startMockApiInDevelopment(): Promise<void> {
  const { startMockApi } = await import("@/mocks/browser");
  await startMockApi();
}

const root = createRoot(document.getElementById("root")!);

// This is the UI-only stage: sign-in and every API are placeholders, so production builds must
// not offer them. Connecting the real backend and Keycloak replaces this check.
if (import.meta.env.DEV) {
  void startMockApiInDevelopment().then(() => {
    root.render(
      <StrictMode>
        <QueryClientProvider client={createQueryClient()}>
          <AuthProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </StrictMode>,
    );
  });
} else {
  root.render(<p className="p-8 text-sm text-muted">Sign-in is not set up in this build.</p>);
}
