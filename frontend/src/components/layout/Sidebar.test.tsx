import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { Sidebar } from "@/components/layout/Sidebar";
import { renderApp, setupMockApi, signInAs } from "@/test/utils";
import type { Role } from "@/types/api";

const { useHandlers } = setupMockApi();

describe("Sidebar", () => {
  it.each<[Role]>([["employee"], ["editor"]])("hides the Admin link from %s", async (role) => {
    signInAs(role);
    useHandlers();
    renderApp(<Sidebar />);

    expect(await screen.findByText(/^(Employee|Editor)\s+·/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });

  it("shows the Admin link to an admin", async () => {
    signInAs("admin");
    useHandlers();
    renderApp(<Sidebar />);

    expect(await screen.findByRole("link", { name: "Admin" })).toHaveAttribute("href", "/admin");
  });

  it("lists recent conversations", async () => {
    signInAs("employee");
    useHandlers();
    renderApp(<Sidebar />);

    expect(await screen.findByRole("link", { name: "Leave policy questions" })).toHaveAttribute(
      "href",
      "/chat/c1",
    );
  });

  it("shows an empty state when there are no conversations", async () => {
    signInAs("employee");
    useHandlers(http.get("/api/conversations", () => HttpResponse.json({ items: [], total: 0 })));
    renderApp(<Sidebar />);

    expect(await screen.findByText("No conversations yet.")).toBeInTheDocument();
  });

  it("shows an error when conversations can't load", async () => {
    signInAs("employee");
    useHandlers(
      http.get("/api/conversations", () =>
        HttpResponse.json({ code: "forbidden", message: "Not allowed." }, { status: 403 }),
      ),
    );
    renderApp(<Sidebar />);

    expect(await screen.findByText("Couldn't load conversations.")).toBeInTheDocument();
  });
});
