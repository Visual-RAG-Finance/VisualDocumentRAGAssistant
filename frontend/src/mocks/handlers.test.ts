import { describe, expect, it } from "vitest";

import { setupMockApi } from "@/test/utils";

const { useHandlers } = setupMockApi();

describe("placeholder API", () => {
  it("answers an API without a placeholder, so it never reaches a backend", async () => {
    useHandlers();

    const response = await fetch("/api/not-built-yet", { method: "POST" });

    expect(response.status).toBe(501);
    expect(await response.json()).toMatchObject({ code: "not_implemented" });
  });
});
