import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    // public/ only holds the MSW development worker, which must not ship in production.
    copyPublicDir: false,
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    // Upload tests wait for the 3-second status poll.
    testTimeout: 20_000,
  },
});
