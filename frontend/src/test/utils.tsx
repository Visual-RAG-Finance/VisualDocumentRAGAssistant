import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { RequestHandler } from "msw";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterAll, afterEach, beforeAll, vi } from "vitest";

import { AuthProvider } from "@/auth/AuthProvider";
import { DEMO_ACCOUNTS, saveSession } from "@/auth/mockAuth";
import { createHandlers } from "@/mocks/handlers";
import { createQueryClient } from "@/services/queries";
import type { Role } from "@/types/api";

/**
 * Node's fetch can't send jsdom's FormData, so the test body is written out as multipart text.
 * File contents aren't sent, because the placeholder API doesn't read them.
 */
function withNodeFormData(init?: RequestInit): RequestInit | undefined {
  if (!(init?.body instanceof FormData)) return init;
  const boundary = "test-form-boundary";
  let body = "";
  init.body.forEach((value, name) => {
    body += `--${boundary}\r\nContent-Disposition: form-data; name="${name}"`;
    body +=
      value instanceof File
        ? `; filename="${value.name}"\r\nContent-Type: ${value.type}\r\n\r\n\r\n`
        : `\r\n\r\n${value}\r\n`;
  });
  return {
    ...init,
    body: `${body}--${boundary}--\r\n`,
    headers: { ...init.headers, "Content-Type": `multipart/form-data; boundary=${boundary}` },
  };
}

/** Starts the mock API for a test file. */
export function setupMockApi(options: { processingMs?: number } = {}) {
  const server = setupServer();

  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" });
    // Node's fetch needs a full URL, while the app calls relative paths like a browser does.
    const fetchWithMock = globalThis.fetch;
    vi.stubGlobal("fetch", (path: string, init?: RequestInit) =>
      fetchWithMock(new URL(path, window.location.origin), withNodeFormData(init)),
    );
  });
  afterEach(() => {
    server.resetHandlers();
    localStorage.clear();
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    server.close();
  });

  return {
    /** Handlers listed first win, so overrides go before the defaults. */
    useHandlers: (...overrides: RequestHandler[]) => server.use(...overrides, ...createHandlers({ delayMs: 0, ...options })),
  };
}

export function signInAs(role: Role | null): void {
  saveSession(DEMO_ACCOUNTS.find((account) => account.role === role)!);
}

export function renderApp(ui: ReactNode, route = "/") {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <AuthProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}
