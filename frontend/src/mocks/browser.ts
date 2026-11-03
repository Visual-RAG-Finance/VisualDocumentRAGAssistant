import { setupWorker } from "msw/browser";

import { createHandlers } from "@/mocks/handlers";

export async function startMockApi(): Promise<void> {
  await setupWorker(...createHandlers()).start({ onUnhandledFrame: "bypass" });
}
