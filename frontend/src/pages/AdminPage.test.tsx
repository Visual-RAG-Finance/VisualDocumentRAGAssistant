import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, type RequestHandler } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { App } from "@/App";
import { formatDay } from "@/lib/dates";
import { renderApp, setupMockApi, signInAs } from "@/test/utils";

const { useHandlers } = setupMockApi();

beforeEach(() => signInAs("admin"));

function renderAdmin(...overrides: RequestHandler[]) {
  useHandlers(...overrides);
  renderApp(<App />, "/admin");
}

describe("admin users list", () => {
  it("lists name, email, role and last active", async () => {
    renderAdmin();

    const row = (await screen.findByRole("cell", { name: "Vannak Heng" })).closest("tr")!;

    expect(within(row).getByText("vannak.heng@company.com")).toBeInTheDocument();
    expect(within(row).getByText("Editor")).toBeInTheDocument();
    expect(within(row).getByText("Yesterday")).toBeInTheDocument();
  });

  it("is read-only and says where roles are managed", async () => {
    renderAdmin();
    await screen.findByRole("cell", { name: "Vannak Heng" });

    expect(screen.getByText(/Users and roles are managed in Keycloak/)).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Open Keycloak/ })).toHaveAttribute(
      "href",
      "http://localhost:8080/admin/company/console/",
    );
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows a user with no role or sign-in time", async () => {
    renderAdmin(
      http.get("/api/admin/users", () =>
        HttpResponse.json({
          items: [
            {
              id: "u9",
              display_name: "New Person",
              email: "new@company.com",
              role: null,
              last_login_at: null,
            },
          ],
          total: 1,
        }),
      ),
    );

    const row = (await screen.findByRole("cell", { name: "New Person" })).closest("tr")!;

    expect(within(row).getByText("No role")).toBeInTheDocument();
    expect(within(row).getByText("—")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    renderAdmin(http.get("/api/admin/users", () => HttpResponse.json({ items: [], total: 0 })));

    expect(await screen.findByText("No users have signed in yet.")).toBeInTheDocument();
  });

  it("shows an error with Try again", async () => {
    let attempts = 0;
    renderAdmin(
      http.get("/api/admin/users", () => {
        attempts += 1;
        return attempts === 1
          ? HttpResponse.json({ code: "forbidden", message: "No." }, { status: 403 })
          : undefined;
      }),
    );

    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("cell", { name: "Vannak Heng" })).toBeInTheDocument();
  });

  it("keeps the note when the Keycloak link can't load", async () => {
    renderAdmin(
      http.get("/api/config", () =>
        HttpResponse.json({ code: "forbidden", message: "No." }, { status: 403 }),
      ),
    );

    await screen.findByRole("cell", { name: "Vannak Heng" });

    expect(screen.getByText(/This list is read-only/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open Keycloak/ })).not.toBeInTheDocument();
  });

  it.each(["employee", "editor"] as const)("is blocked for %s", async (role) => {
    signInAs(role);
    renderAdmin();

    expect(
      await screen.findByRole("heading", { name: "Admin access required" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

describe("formatDay", () => {
  it("names today and yesterday, and writes other dates in full", () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    expect(formatDay(new Date().toISOString())).toBe("Today");
    expect(formatDay(yesterday.toISOString())).toBe("Yesterday");
    expect(formatDay("2026-09-15T03:00:00Z")).toBe("15 Sep 2026");
  });
});
