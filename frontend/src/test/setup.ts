import "@testing-library/jest-dom/vitest";

import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(cleanup);

// The default 1 second is too short for the first render of a test file on a busy machine.
configure({ asyncUtilTimeout: 5000 });

// Browser features that Radix menus and dialogs need but jsdom doesn't have.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.scrollIntoView = () => {};
URL.createObjectURL ??= () => "blob:test-page";
URL.revokeObjectURL ??= () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
